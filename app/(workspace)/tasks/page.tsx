import Link from "next/link";
import { randomUUID } from "node:crypto";
import { localDateInTimeZone, sortCompletedTasks, sortOpenTasks } from "../../../lib/tasks";
import { getProjects, getWorkspacePreferences, listNotes, listTasks } from "../../../lib/workspace-data";
import { TaskForm } from "./task-form";
import { TaskList } from "./task-list";

export const metadata = { title: "Tasks" };

export default async function TasksPage() {
  const [tasks, projects, notes, preferences] = await Promise.all([
    listTasks(),
    getProjects(),
    listNotes(),
    getWorkspacePreferences(),
  ]);

  const today = localDateInTimeZone(preferences.timeZone);
  const openTasks = sortOpenTasks(tasks.filter((task) => !task.completed_at));
  const completedTasks = sortCompletedTasks(tasks.filter((task) => Boolean(task.completed_at)));

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="note-heading">Tasks</h1>
          <p className="text-sm text-zinc-400">
            All open and completed tasks, including upcoming and undated items.
          </p>
        </div>
        <Link href="/today" className="note-button">← Today</Link>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="open-tasks" className="space-y-3">
            <h2 id="open-tasks" className="text-xl font-semibold tracking-tight">Open tasks</h2>
            <TaskList
              tasks={openTasks}
              today={today}
              projects={projects}
              notes={notes}
              empty="No open tasks yet."
            />
          </section>

          {completedTasks.length > 0 && (
            <section aria-labelledby="completed-tasks" className="space-y-3">
              <h2 id="completed-tasks" className="text-xl font-semibold tracking-tight">Completed</h2>
              <TaskList
                tasks={completedTasks}
                today={today}
                projects={projects}
                notes={notes}
                empty="No completed tasks."
              />
            </section>
          )}
        </div>

        <TaskForm initialId={randomUUID()} projects={projects} notes={notes} />
      </div>
    </section>
  );
}
