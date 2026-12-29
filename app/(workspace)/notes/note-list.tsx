import Link from "next/link";
import type { NoteSummary, Project } from "../../../lib/notes";

const date = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export function NoteList({ notes, projects = [], empty }: { notes: NoteSummary[]; projects?: Project[]; empty: string }) {
  if (!notes.length) return <p className="note-panel text-sm text-zinc-400">{empty}</p>;
  const titles = new Map(projects.map((project) => [project.id, project.title]));
  return (
    <ul className="overflow-hidden rounded-2xl border border-zinc-700 bg-[#222326]">
      {notes.map((note) => {
        const timestamp = note.archived_at ?? note.updated_at;
        return (
          <li key={note.id} className="border-b border-zinc-700/80 last:border-b-0">
            <Link href={`/notes/${note.id}`} className="block px-4 py-4 outline-offset-[-3px]! hover:bg-zinc-700/35 sm:px-6">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0 break-words font-semibold text-zinc-100">{note.title}</span>
                <time dateTime={timestamp} className="shrink-0 pt-0.5 text-xs text-zinc-400">{date.format(new Date(timestamp))}</time>
              </div>
              {note.search_text && <p className="mt-1 line-clamp-2 break-words text-sm leading-relaxed text-zinc-400">{note.search_text}</p>}
              {note.project_id && titles.has(note.project_id) && (
                <span className="mt-2 inline-block max-w-full break-words text-xs font-medium text-teal-200">{titles.get(note.project_id)}</span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
