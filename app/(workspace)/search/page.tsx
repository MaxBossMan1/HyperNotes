import { isId } from "../../../lib/notes";
import { getProjects, listNotes } from "../../../lib/workspace-data";
import { NoteList } from "../notes/note-list";

export const metadata = { title: "Search notes" };

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; project?: string | string[] }>;
}) {
  const [params, projects] = await Promise.all([searchParams, getProjects()]);
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const activeProjects = projects.filter((item) => !item.archived_at);
  const project = isId(params.project) && activeProjects.some((item) => item.id === params.project) ? params.project : undefined;
  const notes = await listNotes({ query, project });

  return (
    <section className="max-w-3xl space-y-6">
      <h1 className="note-heading">Search notes</h1>
      <form className="note-panel flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
        <label className="note-label flex-1">
          Search
          <input type="search" name="q" className="note-input" placeholder="Title or note text" maxLength={160} defaultValue={query} />
        </label>
        <label className="note-label sm:w-44">
          Project
          <select name="project" className="note-input" defaultValue={project ?? ""}>
            <option value="">All projects</option>
            {activeProjects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
        <button className="note-button note-primary">Search</button>
      </form>
      <NoteList notes={notes} projects={projects} empty={query || project ? "No notes match your search." : "No active notes yet."} />
    </section>
  );
}
