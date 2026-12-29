"use client";

import { useActionState, useState } from "react";
import { titleLimit, type NoteSummary, type Project } from "../../../lib/notes";
import { validTimeZone } from "../../../lib/tasks";
import { createTask, type TaskFormState } from "./actions";

const initialState: TaskFormState = {};

export function TaskForm({
  initialId,
  projects,
  notes = [],
  lockedSourceNoteId,
  defaultProjectId = "",
  defaultDueOn = "",
  heading = "New task",
  submitLabel = "Create task",
}: {
  initialId: string;
  projects: Project[];
  notes?: NoteSummary[];
  lockedSourceNoteId?: string;
  defaultProjectId?: string;
  defaultDueOn?: string;
  heading?: string;
  submitLabel?: string;
}) {
  const [taskId, setTaskId] = useState(initialId);
  const [title, setTitle] = useState("");
  const [dueOn, setDueOn] = useState(defaultDueOn);
  const [project, setProject] = useState(defaultProjectId);
  const [sourceNote, setSourceNote] = useState(lockedSourceNoteId ?? "");
  const [browserTimeZone] = useState(() => {
    try {
      return validTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone) ?? "";
    } catch {
      return "";
    }
  });
  const [state, action, pending] = useActionState(
    async (previous: TaskFormState, form: FormData) => {
      const result = await createTask(previous, form);
      if (result.createdId) {
        setTaskId(crypto.randomUUID());
        setTitle("");
        setDueOn(defaultDueOn);
        if (!lockedSourceNoteId) setSourceNote("");
        setProject(defaultProjectId);
      }
      return result;
    },
    initialState,
  );

  const activeProjects = projects.filter((item) => !item.archived_at);
  const activeNotes = notes.filter((item) => !item.archived_at);

  return (
    <form action={action} className="note-panel space-y-4">
      <h2 className="text-lg font-semibold">{heading}</h2>
      <input type="hidden" name="id" value={taskId} />
      <input type="hidden" name="browserTimeZone" value={browserTimeZone} />
      <label className="note-label">
        Task title
        <input
          className="note-input"
          name="title"
          required
          maxLength={titleLimit}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. Replace hatch gasket"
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
      {lockedSourceNoteId ? (
        <input type="hidden" name="sourceNote" value={lockedSourceNoteId} />
      ) : (
        <label className="note-label">
          Linked note
          <select
            className="note-input"
            name="sourceNote"
            value={sourceNote}
            disabled={pending}
            onChange={(event) => setSourceNote(event.target.value)}
          >
            <option value="">No linked note</option>
            {activeNotes.map((item) => (
              <option key={item.id} value={item.id}>{item.title}</option>
            ))}
          </select>
        </label>
      )}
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
          {activeProjects.map((item) => (
            <option key={item.id} value={item.id}>{item.title}</option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button className="note-button note-primary" disabled={pending}>
          {pending ? "Adding…" : submitLabel}
        </button>
        {dueOn && !pending && (
          <button type="button" className="note-button" onClick={() => setDueOn("")}>
            Clear date
          </button>
        )}
      </div>
      {state.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}
      {state.status && !state.error && <p className="text-sm text-teal-200">{state.status}</p>}
    </form>
  );
}
