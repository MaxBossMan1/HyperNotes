import { requireWorkspaceAuth } from "../../../lib/supabase/server";
import { RestoreForm } from "./restore-form";

async function countRows(client: Awaited<ReturnType<typeof requireWorkspaceAuth>>["client"], table: string) {
  const { count, error } = await client.from(table).select("*", { count: "exact", head: true });
  if (error) throw new Error(`Could not count ${table}.`);
  return count ?? 0;
}

export default async function PortabilityPage() {
  const { client } = await requireWorkspaceAuth();
  const [projectsCount, notesCount, tasksCount, prefsCount] = await Promise.all([
    countRows(client, "projects"),
    countRows(client, "notes"),
    countRows(client, "tasks"),
    countRows(client, "workspace_preferences"),
  ]);

  const isEmpty = projectsCount === 0 && notesCount === 0 && tasksCount === 0 && prefsCount === 0;

  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold tracking-wider text-[var(--accent-text)] uppercase">
          Data portability
        </p>
        <h1 className="note-heading">Portability</h1>
        <p className="max-w-2xl text-sm text-zinc-400 sm:text-base">
          Download a complete versioned JSON backup or a readable Markdown copy of your workspace. Restore a JSON backup into an empty, registered workspace with atomic validation.
        </p>
      </header>

      <div className="note-panel space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-zinc-100">Export workspace</h2>
            <p className="text-sm text-zinc-400">
              JSON backups preserve IDs, project cover photos, note blocks, task links, archive and completion states, due dates, and dashboard preferences. Credentials and session tokens are never included.
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-800 bg-[#16171a] px-3 py-2.5">
            <dt className="text-xs text-zinc-400">Projects</dt>
            <dd className="mt-0.5 text-lg font-semibold text-zinc-100">{projectsCount}</dd>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-[#16171a] px-3 py-2.5">
            <dt className="text-xs text-zinc-400">Notes</dt>
            <dd className="mt-0.5 text-lg font-semibold text-zinc-100">{notesCount}</dd>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-[#16171a] px-3 py-2.5">
            <dt className="text-xs text-zinc-400">Tasks</dt>
            <dd className="mt-0.5 text-lg font-semibold text-zinc-100">{tasksCount}</dd>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-[#16171a] px-3 py-2.5">
            <dt className="text-xs text-zinc-400">Preferences</dt>
            <dd className="mt-0.5 text-lg font-semibold text-zinc-100">{prefsCount > 0 ? "Saved" : "Default"}</dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-3 pt-1">
          <a
            href="/portability/export?format=json"
            download
            className="note-button note-primary"
          >
            Download JSON backup
          </a>
          <a
            href="/portability/export?format=markdown"
            download
            className="note-button"
          >
            Download Markdown
          </a>
        </div>
      </div>

      <div className="note-panel space-y-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-zinc-100">Restore from JSON backup</h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                isEmpty
                  ? "bg-[var(--accent-badge-bg)] text-[var(--accent-text)]"
                  : "bg-zinc-800 text-zinc-300"
              }`}
            >
              {isEmpty ? "Workspace empty — ready" : "Workspace not empty"}
            </span>
          </div>
          <p className="text-sm text-zinc-400">
            Restores record IDs and relationships under the currently signed-in owner. If any record, reference, or limit check fails, the entire restore rolls back with zero partial writes.
          </p>
        </div>

        <RestoreForm isEmpty={isEmpty} />
      </div>
    </section>
  );
}
