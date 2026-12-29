import Link from "next/link";
import { notFound } from "next/navigation";
import { isId } from "../../../../lib/notes";
import { localDateInTimeZone, sortCompletedTasks, sortOpenTasks } from "../../../../lib/tasks";
import { getProjects, getWorkspacePreferences, listNotes, listTasks } from "../../../../lib/workspace-data";
import { NoteList } from "../../notes/note-list";
import { ProjectCover } from "../project-cover";
import { TaskList } from "../../tasks/task-list";

export const metadata = { title: "Project notes" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  const projects = await getProjects();
  const project = projects.find((item) => item.id === id && !item.archived_at);
  if (!project) notFound();
  const [notes, tasks, allNotes, preferences] = await Promise.all([
    listNotes({ project: id }),
    listTasks({ project: id }),
    listNotes(),
    getWorkspacePreferences(),
  ]);
  const today = localDateInTimeZone(preferences.timeZone);
  const orderedTasks = [
    ...sortOpenTasks(tasks.filter((task) => !task.completed_at)),
    ...sortCompletedTasks(tasks.filter((task) => Boolean(task.completed_at))),
  ];
  return (
    <section className="max-w-3xl space-y-6">
      <Link href="/projects" className="text-sm font-medium text-teal-200">← Projects</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="note-heading min-w-0">{project.title}</h1>
        <Link href={`/notes/new?project=${id}`} className="note-button">New project note</Link>
      </div>
      <ProjectCover project={project} />
      <NoteList notes={notes} empty="No notes in this project." />
      {orderedTasks.length > 0 && (
        <section aria-labelledby="project-tasks" className="space-y-3 pt-2">
          <h2 id="project-tasks" className="text-xl font-semibold tracking-tight">Project tasks</h2>
          <TaskList
            tasks={orderedTasks}
            today={today}
            projects={projects}
            notes={allNotes}
            empty="No tasks in this project."
          />
        </section>
      )}
    </section>
  );
}
