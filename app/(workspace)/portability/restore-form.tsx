"use client";

import { useActionState, useRef } from "react";
import { restoreWorkspace, type RestoreState } from "./actions";

const initialState: RestoreState = {};

export function RestoreForm({ isEmpty }: { isEmpty: boolean }) {
  const [state, action, pending] = useActionState(restoreWorkspace, initialState);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <form action={action} className="space-y-4">
      <label className="note-label">
        <span>JSON backup file</span>
        <input
          ref={inputRef}
          name="backup"
          type="file"
          accept="application/json,.json"
          required
          disabled={pending}
          className="note-input file:mr-3 file:rounded-md file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-zinc-100 hover:file:bg-zinc-700"
        />
      </label>

      {!isEmpty && !state.summary && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          This workspace already contains data. Restoring requires an empty workspace and will reject any import without modifying existing records.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="note-button note-primary">
          {pending ? "Restoring…" : "Restore backup"}
        </button>
        <p className="text-xs text-zinc-400">
          Up to 16 MiB · Format version 1 · Atomic rollback on any error
        </p>
      </div>

      {state.error && (
        <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
          {state.error}
        </p>
      )}

      {state.status && (
        <p role="status" className="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-muted)] px-3 py-2 text-sm text-zinc-100">
          {state.status}
        </p>
      )}
    </form>
  );
}
