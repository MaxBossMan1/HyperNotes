import Link from "next/link";
import { taskDueState } from "../../lib/tasks";
import { getProjects, listNotes, listTodayTasks } from "../../lib/workspace-data";
import { NoteList } from "./notes/note-list";
import { SectionContent } from "../section-content";
import { sections, type Section } from "../workspace";

const sectionKeys = Object.keys(sections) as Section[];

export default async function Home() {
  const [recent, inbox, todayResult, projects] = await Promise.all([
    listNotes({ limit: 5 }),
    listNotes({ inbox: true, limit: 1 }),
    listTodayTasks({ limit: 1 }),
    getProjects(),
  ]);
  const activeProjects = projects.filter((project) => !project.archived_at);
  const topTask = todayResult.tasks[0];

  return (
    <>
      <h1 className="note-heading mb-7">Home</h1>
      <div className="grid gap-4 md:grid-cols-3">
        {sectionKeys.map((section) => (
          <section key={section} className="min-w-0 rounded-2xl border border-zinc-700 bg-[#222326] p-5">
            <h2 className="mb-5 border-b border-zinc-700 pb-4 text-lg font-semibold">
              <Link className="rounded-sm hover:text-teal-200" href={sections[section].href}>
                {sections[section].label} <svg
                  aria-hidden="true" viewBox="0 0 16 16"
                  className="inline size-4 text-teal-200"
                  fill="none" stroke="currentColor" strokeWidth="1.6"
                  strokeLinecap="round" strokeLinejoin="round"
                >
                  <path d="M3 13 13 3M4 3h9v9" />
                </svg>
              </Link>
            </h2>
            {section === "inbox" && inbox.length
              ? <p className="break-words text-sm text-zinc-300">{inbox[0].title}</p>
              : section === "today" && topTask
                ? (
                  <div className="space-y-1">
                    <p className="break-words text-sm font-medium text-zinc-200">{topTask.title}</p>
                    <p className="text-xs text-teal-200">
                      {taskDueState(topTask, todayResult.today) === "overdue" ? "Overdue" : "Due today"}
                    </p>
                  </div>
                )
                : section === "projects" && activeProjects.length
                  ? <Link href={`/projects/${activeProjects[0].id}`} className="break-words text-sm text-teal-200">{activeProjects[0].title}</Link>
                  : <SectionContent section={section} />}
          </section>
        ))}
      </div>
      {recent.length > 0 && <section aria-labelledby="recent-notes" className="mt-8 max-w-3xl space-y-4">
        <h2 id="recent-notes" className="text-xl font-semibold tracking-tight">Recent notes</h2>
        <NoteList notes={recent} projects={projects} empty="" />
      </section>}
    </>
  );
}
