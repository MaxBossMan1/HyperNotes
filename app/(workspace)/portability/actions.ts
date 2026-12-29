"use server";

import { revalidatePath } from "next/cache";
import {
  backupLimits,
  parseBackupJson,
  type RestoreSummary,
} from "../../../lib/portability";
import { getWorkspaceAuth } from "../../../lib/supabase/server";

export type RestoreState = {
  error?: string;
  status?: string;
  summary?: RestoreSummary;
};

function formatRestoreError(error: { code?: string; message?: string }): string {
  switch (error.code) {
    case "P0001":
      return "Destination workspace is not empty. Restore only works into an empty workspace.";
    case "42501":
      return "Your workspace owner session is not authorized to restore data.";
    case "23505":
      return "The backup contains duplicate record IDs. Nothing was restored.";
    case "23503":
      return "The backup contains broken project or note references. Nothing was restored.";
    case "23514":
    case "22023":
    case "22P02":
      return error.message
        ? `Invalid backup data: ${error.message} Nothing was restored.`
        : "The backup contains invalid data. Nothing was restored.";
    default:
      return "Could not restore the backup. No changes were written.";
  }
}

export async function restoreWorkspace(
  _previous: RestoreState,
  form: FormData,
): Promise<RestoreState> {
  try {
    const auth = await getWorkspaceAuth();
    if (!auth) {
      return { error: "Your session has expired. Sign in again and retry the restore." };
    }

    const file = form.get("backup");
    if (!(file instanceof File) || file.size === 0) {
      return { error: "Choose a HyperNotes JSON backup file to restore." };
    }

    if (file.size > backupLimits.maxBytes) {
      return { error: "Backup file exceeds the 16 MiB size limit." };
    }

    const rawText = await file.text();
    const parsed = parseBackupJson(rawText);
    if (!parsed.ok) {
      return { error: `${parsed.error} Nothing was restored.` };
    }

    const { data, error } = await auth.client.rpc("restore_workspace_backup", {
      payload: parsed.backup,
    });

    if (error) {
      return { error: formatRestoreError(error) };
    }

    const summary: RestoreSummary = {
      projects: typeof data?.projects === "number" ? data.projects : parsed.backup.projects.length,
      notes: typeof data?.notes === "number" ? data.notes : parsed.backup.notes.length,
      tasks: typeof data?.tasks === "number" ? data.tasks : parsed.backup.tasks.length,
      preferences_restored: Boolean(data?.preferences_restored),
    };

    revalidatePath("/", "layout");

    return {
      summary,
      status: `Restored ${summary.projects} project${summary.projects === 1 ? "" : "s"}, ${summary.notes} note${summary.notes === 1 ? "" : "s"}, ${summary.tasks} task${summary.tasks === 1 ? "" : "s"}${summary.preferences_restored ? ", and workspace preferences" : ""}.`,
    };
  } catch (error) {
    if (error instanceof TypeError) {
      return { error: "The workspace could not be reached. Nothing was restored." };
    }
    throw error;
  }
}
