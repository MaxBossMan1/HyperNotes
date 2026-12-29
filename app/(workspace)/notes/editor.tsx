"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { draftSignature, paragraphLimit, readDocument, textLimit, titleLimit, type Paragraph, type Project } from "../../../lib/notes";
import { saveNote } from "./actions";

export function NoteEditor({ id, copyId, initialTitle, initialBlocks, projectId, projects, revision, archived = false }: {
  id: string;
  copyId: string;
  initialTitle: string;
  initialBlocks: Paragraph[];
  projectId: string;
  projects: Project[];
  revision?: number;
  archived?: boolean;
}) {
  const [save] = useState(() => saveNote.bind(null, id, copyId));
  const [state, action, pending] = useActionState(save, {});
  const [title, setTitle] = useState(initialTitle);
  const [blocks, setBlocks] = useState(initialBlocks);
  const [project, setProject] = useState(projectId);
  const [initialDraft] = useState(() => draftSignature(initialTitle, projectId, initialBlocks));
  const [base] = useState({ revision, archived });
  const currentRevision = state.revision ?? base.revision;
  const isArchived = state.archived ?? base.archived;
  const dirty = draftSignature(title, project, blocks) !== (state.saved ?? initialDraft);
  const serverNote = state.conflict;
  const serverDocument = readDocument(serverNote?.document);
  const selectableProjects = projects.filter((item) => !item.archived_at || item.id === project);
  const canAdd = blocks.length < paragraphLimit && !isArchived;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const form = new FormData(event.currentTarget, submitter);
    startTransition(() => action(form));
  }

  return (
    <form action={action} onSubmit={submit} className="space-y-5">
      <input name="revision" type="hidden" value={currentRevision ?? ""} />
      <fieldset disabled={pending} className="space-y-5">
        <div className="note-panel space-y-5">
          <label className="note-label">
            Title
            <input className="note-input" name="title" required maxLength={titleLimit}
              placeholder="Give your note a title" value={title} readOnly={isArchived}
              onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="note-label max-w-xs">
            Project
            <select className="note-input" name="project" value={project} disabled={isArchived}
              onChange={(event) => setProject(event.target.value)}>
              <option value="">No project</option>
              {selectableProjects.map((item) => (
                <option key={item.id} value={item.id}>{item.title}{item.archived_at ? " (archived)" : ""}</option>
              ))}
            </select>
            {isArchived && <input type="hidden" name="project" value={project} />}
          </label>
          <div className="space-y-4 border-t border-zinc-700/80 pt-5">
            {blocks.map((block, index) => (
              <label key={block.id} className="note-label">
                {blocks.length === 1 ? "Note text" : `Paragraph ${index + 1}`}
                <input type="hidden" name="block" value={block.id} />
                <textarea className="note-input min-h-28 resize-y leading-relaxed" name="text" maxLength={textLimit}
                  placeholder="Write a thought, a list, or something to remember…" value={block.text} readOnly={isArchived}
                  onChange={(event) => {
                    const text = event.target.value;
                    setBlocks(blocks.map((item) => item.id === block.id ? { ...item, text } : item));
                  }} />
              </label>
            ))}
            {canAdd && <button type="button" className="note-button"
              onClick={() => setBlocks([...blocks, { id: crypto.randomUUID(), type: "paragraph", text: "" }])}>
              Add paragraph
            </button>}
          </div>
        </div>

        {serverNote && (
          <section role="alert" className="note-panel space-y-3 border-amber-400/40">
            <h2 className="font-semibold text-amber-200">A newer version was saved</h2>
            <p className="text-sm text-zinc-300">Your draft is still in the editor. Save it as a copy to keep both edits.</p>
            <details className="text-sm">
              <summary className="cursor-pointer text-amber-200">Inspect saved version</summary>
              <div className="mt-3 space-y-2 break-words">
                <p className="font-semibold">{serverNote.title}</p>
                {serverDocument
                  ? serverDocument.blocks.map((block) => <p key={block.id} className="whitespace-pre-wrap">{block.text}</p>)
                  : <p>This version uses an unsupported document format.</p>}
              </div>
            </details>
          </section>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {serverNote
            ? <button className="note-button note-primary" name="operation" value="copy">Save draft as copy</button>
            : isArchived
              ? <button className="note-button note-primary" name="operation" value="restore" formNoValidate>Restore note</button>
              : <button className="note-button note-primary" name="operation" value={currentRevision ? "save" : "create"}>
                {currentRevision ? "Save changes" : "Create note"}
              </button>}
          {currentRevision && !isArchived && !serverNote && (
            <button className="note-button" name="operation" value="archive" formNoValidate disabled={dirty}>Archive note</button>
          )}
          {pending ? <p role="status" className="text-sm text-zinc-400">Saving…</p> : state.status && !dirty
            ? <p role="status" className="text-sm text-teal-200">{state.status}</p>
            : dirty && <p className="text-sm text-zinc-400">Unsaved changes</p>}
        </div>
        {state.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}
      </fieldset>
    </form>
  );
}
