export type Paragraph = { id: string; type: "paragraph"; text: string };
export type NoteDocument = { version: 1; blocks: Paragraph[] };
export type NoteSummary = {
  id: string;
  title: string;
  search_text: string;
  project_id: string | null;
  archived_at: string | null;
  updated_at: string;
};
export type Note = NoteSummary & { document: unknown; revision: number };
export type Project = { id: string; title: string; archived_at: string | null };

export const titleLimit = 160;
export const textLimit = 20_000;
export const paragraphLimit = 100;

export function isId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
}

export function readDocument(value: unknown): NoteDocument | null {
  if (typeof value !== "object" || value === null || !("version" in value) || value.version !== 1
    || !("blocks" in value) || !Array.isArray(value.blocks)) return null;

  const ids = new Set<string>();
  for (const block of value.blocks) {
    if (block?.type !== "paragraph" || !isId(block.id) || typeof block.text !== "string") return null;
    const id = block.id.toLowerCase();
    if (ids.has(id)) return null;
    ids.add(id);
  }
  return { version: 1, blocks: value.blocks };
}

export function searchableText(document: NoteDocument) {
  return document.blocks.map((block) => block.text).join("\n\n");
}

export function draftSignature(title: string, project: string, blocks: Paragraph[]) {
  return JSON.stringify([title, project, blocks.map(({ id, text }) => [id, text])]);
}
