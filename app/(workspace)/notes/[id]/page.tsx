import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { isId, readDocument } from "../../../../lib/notes";
import { getNote, getProjects } from "../../../../lib/workspace-data";
import { NoteEditor } from "../editor";

export const metadata = { title: "Note" };

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  const [note, projects] = await Promise.all([getNote(id), getProjects()]);
  if (!note) notFound();
  const document = readDocument(note.document);
  const project = projects.find((item) => item.id === note.project_id && !item.archived_at);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href={note.archived_at ? "/archive" : project ? `/projects/${project.id}` : "/inbox"}
        className="break-words text-sm font-medium text-teal-200">
        ← {note.archived_at ? "Archive" : project?.title ?? "Inbox"}
      </Link>
      <h1 className="note-heading">{note.archived_at ? "Archived note" : "Edit note"}</h1>
      {document
        ? <NoteEditor key={note.id} id={note.id} copyId={randomUUID()} initialTitle={note.title}
          initialBlocks={document.blocks.length ? document.blocks : [{ id: randomUUID(), type: "paragraph", text: "" }]}
          projectId={note.project_id ?? ""} projects={projects} revision={note.revision} archived={!!note.archived_at} />
        : <section className="note-panel space-y-2">
          <h2 className="break-words text-lg font-semibold">{note.title}</h2>
          <p className="text-sm text-zinc-400">This note uses a document format this editor cannot open.</p>
        </section>}
    </div>
  );
}
