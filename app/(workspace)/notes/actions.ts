"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  blockLimit,
  currentDocumentVersion,
  documentCharacterCount,
  draftSignature,
  isId,
  readDocument,
  searchableText,
  textLimit,
  titleLimit,
  type Note,
  type NoteDocument,
} from "../../../lib/notes";
import { getWorkspaceAuth } from "../../../lib/supabase/server";
import { summaryColumns } from "../../../lib/workspace-data";

export type SaveState = {
  error?: string;
  revision?: number;
  archived?: boolean;
  conflict?: Note;
  saved?: string;
  status?: string;
};

function parseSubmittedDocument(form: FormData): NoteDocument | null {
  const rawDocument = form.get("document");
  if (typeof rawDocument === "string") {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawDocument);
    } catch {
      return null;
    }
    const parsed = readDocument(parsedJson);
    if (!parsed) return null;
    return { version: currentDocumentVersion, blocks: parsed.blocks };
  }

  const ids = form.getAll("block");
  const paragraphs = form.getAll("text");
  if (ids.length !== paragraphs.length || ids.length < 1) return null;
  const legacy = readDocument({
    version: 1,
    blocks: ids.map((id, index) => ({ id, type: "paragraph", text: paragraphs[index] })),
  });
  if (!legacy) return null;
  return { version: currentDocumentVersion, blocks: legacy.blocks };
}

function readDraft(form: FormData) {
  const title = form.get("title");
  const project = form.get("project");
  if (
    typeof title !== "string"
    || !title.trim()
    || title.trim().length > titleLimit
    || (project !== "" && !isId(project))
  ) {
    return null;
  }

  const document = parseSubmittedDocument(form);
  if (
    !document
    || document.blocks.length < 1
    || document.blocks.length > blockLimit
    || documentCharacterCount(document.blocks) > textLimit
  ) {
    return null;
  }
  return { title: title.trim(), project_id: project || null, document };
}

function sameDocument(original: unknown, submitted: NoteDocument) {
  const document = readDocument(original);
  if (!document) return false;
  return draftSignature("", "", document.blocks) === draftSignature("", "", submitted.blocks);
}

export async function saveNote(id: string, copyId: string, previous: SaveState, form: FormData): Promise<SaveState> {
  let result: SaveState;
  try {
    result = await performSave(id, copyId, form);
  } catch (error) {
    // Navigation is implemented as a thrown redirect. Propagate it unchanged.
    if (error instanceof TypeError) result = { error: "The workspace could not be reached. Try again." };
    else throw error;
  }
  return {
    revision: previous.revision,
    archived: previous.archived,
    ...result,
    saved: result.saved ?? previous.saved,
    conflict: result.error ? previous.conflict : result.conflict,
  };
}

async function performSave(id: string, copyId: string, form: FormData): Promise<SaveState> {
  const auth = await getWorkspaceAuth();
  if (!auth) return { error: "Your session has expired. Sign in in another tab and try again here." };
  const { client } = auth;
  const operation = form.get("operation");
  const create = operation === "create" || operation === "copy";
  const archive = operation === "archive";
  const restore = operation === "restore";
  if (!isId(id) || !isId(copyId) || (!create && !archive && !restore && operation !== "save")) {
    return { error: "This note action is invalid." };
  }

  if (create || operation === "save") {
    const draft = readDraft(form);
    if (!draft) return { error: "Enter a title and keep the note valid, under 20,000 characters and 100 blocks." };
    const title = operation === "copy" ? `${draft.title.slice(0, titleLimit - 7).trimEnd()} (copy)` : draft.title;
    const fields = { ...draft, title, search_text: searchableText(draft.document) };
    if (create) {
      const newId = operation === "copy" ? copyId : id;
      const { error } = await client.from("notes").insert({ ...fields, id: newId });
      if (error) {
        if (error.code !== "23505") return { error: "Could not create the note. Try again." };
        const { data } = await client.from("notes").select("title,document,project_id,archived_at")
          .eq("id", newId).maybeSingle();
        if (!data || data.archived_at || data.title !== title || data.project_id !== fields.project_id
          || !sameDocument(data.document, draft.document)) {
          return { error: "Could not create the note. Open a new editor and copy your draft." };
        }
      }
      revalidatePath("/", "layout");
      redirect(`/notes/${newId}`);
    }
    return updateNote(id, form, fields, draft);
  }

  return updateNote(id, form, { archived_at: archive ? new Date().toISOString() : null });
}

async function updateNote(
  id: string,
  form: FormData,
  fields: Record<string, unknown>,
  draft?: NonNullable<ReturnType<typeof readDraft>>,
): Promise<SaveState> {
  const auth = await getWorkspaceAuth();
  if (!auth) return { error: "Your session has expired. Sign in in another tab and try again here." };
  const { client } = auth;
  const revision = Number(form.get("revision"));
  if (!Number.isSafeInteger(revision) || revision < 1 || revision >= 2_147_483_647) {
    return { error: "The revision is invalid. Open a fresh copy of this note." };
  }
  const columns = `${summaryColumns},revision,document`;
  const { data: current, error: readError } = await client.from("notes").select(columns).eq("id", id).maybeSingle();
  if (readError || !current) return { error: "Could not load the saved note. Try again." };
  if (current.revision !== revision) return { conflict: current };
  if (draft && !readDocument(current.document)) return { error: "This note uses an unsupported document format." };

  const query = client.from("notes")
    .update({ ...fields, revision: revision + 1, updated_at: new Date().toISOString() })
    .eq("id", id).eq("revision", revision);
  if (form.get("operation") === "restore") query.not("archived_at", "is", null);
  else query.is("archived_at", null);
  const { data, error } = await query.select("revision,archived_at").maybeSingle();
  if (error) return { error: "Could not save the note. Try again." };
  if (!data) {
    const { data: latest } = await client.from("notes").select(columns).eq("id", id).maybeSingle();
    return latest ? { conflict: latest } : { error: "The note is no longer available." };
  }
  revalidatePath("/", "layout");
  return {
    revision: data.revision,
    archived: !!data.archived_at,
    status: draft ? "Note saved." : data.archived_at ? "Note archived." : "Note restored.",
    saved: draft ? draftSignature(String(form.get("title")), draft.project_id ?? "", draft.document.blocks) : undefined,
  };
}
