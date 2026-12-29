"use client";

import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { titleLimit, type NoteSummary, type Project } from "../../../lib/notes";
import { formatIsoDate, taskDueState, type Task } from "../../../lib/tasks";
import { mutateTask, type TaskItemState } from "./actions";

const initialItemState: TaskItemState = {};

type TaskRowProps = {
  task: Task;
  today: string;
  projects: Project[];
  notes: NoteSummary[];
  hideNoteLink?: boolean;
};

function TaskRow(props: TaskRowProps) {
  const [editingRevision, setEditingRevision] = useState<number | null>(null);
  const revision = editingRevision ?? props.task.revision;
  return (
    <TaskRowContent
      key={revision}
      {...props}
      revision={revision}
      editing={editingRevision !== null}
      setEditing={(open) => setEditingRevision(open ? props.task.revision : null)}
    />
  );
}

function TaskRowContent({
  task, today, projects, notes, hideNoteLink = false, revision, editing, setEditing,
}: TaskRowProps & {
  revision: number;
  editing: boolean;
  setEditing: (open: boolean) => void;
}) {
  const [copyId] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState(task.title);
  const [dueOn, setDueOn] = useState(task.due_on ?? "");
  const [project, setProject] = useState(task.project_id ?? "");
  const [sourceNote, setSourceNote] = useState(task.source_note_id ?? "");
  const [state, action, pending] = useActionState(
    async (previous: TaskItemState, form: FormData) => {
      const result = await mutateTask(task.id, copyId, previous, form);
      if (result.saved || result.copied) {
        setEditing(false);
      }
      return result;
    },
    initialItemState,
  );

  const dueState = taskDueState(task, today);
  const completed = Boolean(task.completed_at);
  const linkedProject = projects.find((item) => item.id === task.project_id && !item.archived_at);
  const linkedNote = notes.find((item) => item.id === task.source_note_id);
  const selectableProjects = projects.filter((item) => !item.archived_at || item.id === project);
  const selectableNotes = notes.filter((item) => !item.archived_at || item.id === sourceNote);

  function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const form = new FormData(event.currentTarget, submitter);
    startTransition(() => action(form));
  }

  return (
    <li className="border-b border-zinc-700/80 px-4 py-4 last:border-b-0 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`min-w-0 break-words font-semibold ${completed ? "text-zinc-400 line-through" : "text-zinc-100"}`}>
              {task.title}
            </span>
            {dueState === "overdue" && (
              <span className="inline-flex items-center rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-xs font-semibold text-amber-200">
                Overdue
              </span>
            )}
            {dueState === "today" && (
              <span className="inline-flex items-center rounded-md border border-teal-300/35 bg-teal-300/10 px-2 py-0.5 text-xs font-semibold text-teal-200">
                Due today
              </span>
            )}
            {dueState === "undated" && (
              <span className="inline-flex items-center rounded-md border border-zinc-600 bg-zinc-800/80 px-2 py-0.5 text-xs font-medium text-zinc-300">
                Undated
              </span>
            )}
            {dueState === "completed" && (
              <span className="inline-flex items-center rounded-md border border-zinc-600 bg-zinc-800/80 px-2 py-0.5 text-xs font-medium text-zinc-300">
                Completed
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
            {task.due_on && (
              <time dateTime={task.due_on}>
                Due {formatIsoDate(task.due_on)}
              </time>
            )}
            {linkedProject && (
              <Link href={`/projects/${linkedProject.id}`} className="break-words font-medium text-teal-200 hover:underline">
                {linkedProject.title}
              </Link>
            )}
            {!hideNoteLink && linkedNote && (
              <Link href={`/notes/${linkedNote.id}`} className="break-words font-medium text-teal-200 hover:underline">
                Note: {linkedNote.title}
              </Link>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form action={action}>
            <input type="hidden" name="revision" value={revision} />
            <button
              className={`note-button ${completed ? "" : "note-primary"}`}
              name="operation"
              value={completed ? "reopen" : "complete"}
              disabled={pending}
              aria-label={`${completed ? "Reopen" : "Complete"} ${task.title}`}
            >
              {completed ? "Reopen" : "Complete"}
            </button>
          </form>
          <button
            type="button"
            className="note-button"
            aria-expanded={editing}
            aria-label={`Edit ${task.title}`}
            onClick={() => setEditing(!editing)}
          >
            {editing ? "Close" : "Edit"}
          </button>
        </div>
      </div>

      {editing && (
        <form action={action} onSubmit={submitEdit} className="mt-4 space-y-4 border-t border-zinc-700/80 pt-4">
          <input type="hidden" name="revision" value={revision} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="note-label sm:col-span-2">
              Task title
              <input
                className="note-input"
                name="title"
                required
                maxLength={titleLimit}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                readOnly={pending}
              />
            </label>
            <label className="note-label">
              Due date
              <input
                type="date"
                className="note-input"
                name="dueOn"
                value={dueOn}
                onChange={(event) => setDueOn(event.target.value)}
                readOnly={pending}
              />
            </label>
            <label className="note-label">
              Task project
              <select
                className="note-input"
                name="project"
                value={project}
                disabled={pending}
                onChange={(event) => setProject(event.target.value)}
              >
                <option value="">No project</option>
                {selectableProjects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}{item.archived_at ? " (archived)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="note-label sm:col-span-2">
              Linked note
              <select
                className="note-input"
                name="sourceNote"
                value={sourceNote}
                disabled={pending}
                onChange={(event) => setSourceNote(event.target.value)}
              >
                <option value="">No linked note</option>
                {selectableNotes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}{item.archived_at ? " (archived)" : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {state.conflict && (
            <section role="alert" className="space-y-2 rounded-xl border border-amber-400/40 bg-[#191a1c] p-3 text-sm">
              <p className="font-semibold text-amber-200">A newer version of this task was saved</p>
              <p className="text-zinc-300">
                Saved version: <span className="font-medium">{state.conflict.title}</span>
                {state.conflict.due_on ? ` · Due ${formatIsoDate(state.conflict.due_on)}` : " · Undated"}
              </p>
              <button className="note-button note-primary" name="operation" value="copy" disabled={pending}>
                Save edit as new task
              </button>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button className="note-button note-primary" name="operation" value="save" disabled={pending}>
              {pending ? "Saving…" : "Save task"}
            </button>
            {task.due_on && (
              <button
                className="note-button"
                name="operation"
                value="clear-due"
                formNoValidate
                disabled={pending}
              >
                Clear due date
              </button>
            )}
          </div>
        </form>
      )}

      {state.error && <p role="alert" className="mt-2 text-sm text-rose-300">{state.error}</p>}
    </li>
  );
}

export function TaskList({
  tasks,
  today,
  projects = [],
  notes = [],
  empty,
  hideNoteLink = false,
}: {
  tasks: Task[];
  today: string;
  projects?: Project[];
  notes?: NoteSummary[];
  empty: string;
  hideNoteLink?: boolean;
}) {
  if (!tasks.length) return <p className="note-panel text-sm text-zinc-400">{empty}</p>;

  return (
    <ul className="overflow-hidden rounded-2xl border border-zinc-700 bg-[#222326]">
      {tasks.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          today={today}
          projects={projects}
          notes={notes}
          hideNoteLink={hideNoteLink}
        />
      ))}
    </ul>
  );
}
