"use client";

import { useActionState, useState } from "react";
import { supportedTimeZones, validTimeZone } from "../../../lib/tasks";
import { saveTimeZone, type TimeZoneState } from "./actions";

const initialState: TimeZoneState = {};

export function TimeZoneForm({ currentTimeZone }: { currentTimeZone: string }) {
  const [state, action, pending] = useActionState(saveTimeZone, initialState);
  const [browserZone] = useState(() => {
    try {
      return validTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {
      return null;
    }
  });
  const activeZone = state.timeZone ?? currentTimeZone;
  const [selected, setSelected] = useState(activeZone);
  const options = supportedTimeZones([activeZone, selected, browserZone]);

  return (
    <details className="note-panel">
      <summary className="cursor-pointer text-sm font-medium text-zinc-200">
        Time zone: <span className="text-teal-200">{activeZone}</span>
      </summary>
      <form action={action} className="mt-4 space-y-3">
        <label className="note-label">
          Saved time zone
          <select
            className="note-input"
            name="timeZone"
            value={selected}
            disabled={pending}
            onChange={(event) => setSelected(event.target.value)}
          >
            {options.map((zone) => (
              <option key={zone} value={zone}>{zone}</option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button className="note-button note-primary" disabled={pending}>
            {pending ? "Saving…" : "Save time zone"}
          </button>
          {browserZone && browserZone !== selected && (
            <button
              type="button"
              className="note-button"
              disabled={pending}
              onClick={() => setSelected(browserZone)}
            >
              Use browser zone
            </button>
          )}
        </div>
        {state.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}
        {state.status && !state.error && <p className="text-sm text-teal-200">{state.status}</p>}
      </form>
    </details>
  );
}
