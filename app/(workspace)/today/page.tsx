import Link from "next/link";
import { randomUUID } from "node:crypto";
import { formatIsoDate } from "../../../lib/tasks";
import { getProjects, listNotes, listTasks, listTodayTasks } from "../../../lib/workspace-data";
import { SectionContent } from "../../section-content";
import { sections } from "../../workspace";
import { TaskForm } from "../tasks/task-form";
import { TaskList } from "../tasks/task-list";
import { TimeZoneForm } from "../tasks/time-zone-form";

export const metadata = { title: sections.today.label };

export default async function TodayPage() {
  const [todayResult, allTasks, projects, notes] = await Promise.all([
    listTodayTasks(),
    listTasks(),
    getProjects(),
    listNotes(),
  ]);

  const { tasks, today, timeZone } = todayResult;
  const openCount = allTasks.filter((task) => !task.completed_at).length;
  const undatedCount = allTasks.filter((task) => !task.completed_at && !task.due_on).length;
  const completedCount = allTasks.filter((task) => Boolean(task.completed_at)).length;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="note-heading">{sections.today.label}</h1>
          <p className="text-sm text-zinc-400">
            Incomplete tasks due on or before <time dateTime={today}>{formatIsoDate(today)}</time>, overdue first.
          </p>
        </div>
        <Link href="/tasks" className="note-button">
          All tasks{allTasks.length ? ` (${openCount} open${completedCount ? `, ${completedCount} done` : ""})` : ""}
        </Link>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <div className="min-w-0 space-y-4">
          {tasks.length ? (
            <TaskList
              tasks={tasks}
              today={today}
              projects={projects}
              notes={notes}
              empty={sections.today.empty}
            />
          ) : (
            <div className="note-panel">
              <SectionContent section="today" />
            </div>
          )}

          {(undatedCount > 0 || completedCount > 0 || openCount > tasks.length) && (
            <p className="text-sm text-zinc-400">
              {undatedCount > 0 && `${undatedCount} undated${openCount - tasks.length - undatedCount > 0 || completedCount > 0 ? " · " : " "}`}
              {openCount - tasks.length - undatedCount > 0 && `${openCount - tasks.length - undatedCount} upcoming${completedCount > 0 ? " · " : " "}`}
              {completedCount > 0 && `${completedCount} completed `}
              <Link href="/tasks" className="font-medium text-teal-200 hover:underline">
                View in full task list →
              </Link>
            </p>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <TaskForm initialId={randomUUID()} projects={projects} notes={notes} />
          <TimeZoneForm currentTimeZone={timeZone} />
        </div>
      </div>
    </section>
  );
}
