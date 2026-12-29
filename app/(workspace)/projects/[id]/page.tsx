import Link from "next/link";
import { notFound } from "next/navigation";
import { isId } from "../../../../lib/notes";
import { getProjects, listNotes } from "../../../../lib/workspace-data";
import { NoteList } from "../../notes/note-list";

export const metadata = { title: "Project notes" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  const project = (await getProjects()).find((item) => item.id === id && !item.archived_at);
  if (!project) notFound();
  const notes = await listNotes({ project: id });
  return (
    <section className="max-w-3xl space-y-6">
      <Link href="/projects" className="text-sm font-medium text-teal-200">← Projects</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="note-heading min-w-0">{project.title}</h1>
        <Link href={`/notes/new?project=${id}`} className="note-button">New project note</Link>
      </div>
      <NoteList notes={notes} empty="No notes in this project." />
    </section>
  );
}
