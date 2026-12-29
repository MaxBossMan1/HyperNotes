"use client";

import { useActionState, useState } from "react";
import { titleLimit } from "../../../lib/notes";
import { createProject } from "./actions";

export function ProjectForm({ id }: { id: string }) {
  const [create] = useState(() => createProject.bind(null, id));
  const [error, action, pending] = useActionState(create, null);
  const [title, setTitle] = useState("");
  return (
    <form action={action} className="note-panel space-y-4">
      <h2 className="text-lg font-semibold">New project</h2>
      <label className="note-label">
        Project name
        <input className="note-input" name="title" required maxLength={titleLimit}
          value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. RC boat" readOnly={pending} />
      </label>
      <button className="note-button note-primary" disabled={pending}>{pending ? "Creating…" : "Create project"}</button>
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </form>
  );
}
