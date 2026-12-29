import { listNotes } from "../../../lib/workspace-data";
import { SectionContent } from "../../section-content";
import { NoteList } from "../notes/note-list";

export const metadata = { title: "Inbox" };

export default async function InboxPage() {
  const notes = await listNotes({ inbox: true });
  return (
    <section className="max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="note-heading">Inbox</h1>
        <p className="text-sm text-zinc-400">Active notes without a project.</p>
      </div>
      {notes.length
        ? <NoteList notes={notes} empty="No notes in your inbox." />
        : <div className="note-panel"><SectionContent section="inbox" /></div>}
    </section>
  );
}
