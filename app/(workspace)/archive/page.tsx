import { getProjects, listNotes } from "../../../lib/workspace-data";
import { NoteList } from "../notes/note-list";

export const metadata = { title: "Archive" };

export default async function ArchivePage() {
  const [notes, projects] = await Promise.all([listNotes({ archived: true }), getProjects()]);
  return (
    <section className="max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="note-heading">Archive</h1>
        <p className="text-sm text-zinc-400">Open an archived note to restore it.</p>
      </div>
      <NoteList notes={notes} projects={projects} empty="No archived notes." />
    </section>
  );
}
