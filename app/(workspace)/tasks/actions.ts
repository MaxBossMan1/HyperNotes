"use server";

import { revalidatePath } from "next/cache";
import { isId, titleLimit } from "../../../lib/notes";
import { getWorkspaceAuth } from "../../../lib/supabase/server";
import { parseDueDate, validTimeZone, type Task } from "../../../lib/tasks";
import { taskColumns } from "../../../lib/workspace-data";

export type TaskFormState = {
  error?: string;
  status?: string;
  createdId?: string;
};

export type TaskItemState = {
  error?: string;
  status?: string;
  revision?: number;
  conflict?: Task;
  saved?: boolean;
  copied?: boolean;
};

export type TimeZoneState = {
  error?: string;
  status?: string;
  timeZone?: string;
};

function readTaskFields(form: FormData) {
  const rawTitle = form.get("title");
  const dueOn = parseDueDate(form.get("dueOn"));
  const project = form.get("project") ?? "";
  const sourceNote = form.get("sourceNote") ?? "";

  if (typeof rawTitle !== "string" || !rawTitle.trim() || rawTitle.trim().length > titleLimit) {
    return { error: "Enter a task title of up to 160 characters." } as const;
  }
  if (dueOn === undefined) {
    return { error: "Enter a valid due date in YYYY-MM-DD format or leave it blank." } as const;
  }
  if ((project !== "" && !isId(project)) || (sourceNote !== "" && !isId(sourceNote))) {
    return { error: "Choose a valid project or linked note." } as const;
  }

  return {
    fields: {
      title: rawTitle.trim(),
      due_on: dueOn,
      project_id: project || null,
      source_note_id: sourceNote || null,
    },
  } as const;
}

export async function createTask(_previous: TaskFormState, form: FormData): Promise<TaskFormState> {
  try {
    const auth = await getWorkspaceAuth();
    if (!auth) return { error: "Your session has expired. Sign in in another tab and try again here." };
    const { client, user } = auth;

    const id = form.get("id");
    if (!isId(id)) return { error: "This task submission is invalid. Reload and try again." };

    const parsed = readTaskFields(form);
    if ("error" in parsed) return { error: parsed.error };

    const { error } = await client.from("tasks").insert({ id, ...parsed.fields });
    if (error) {
      if (error.code === "23503") return { error: "The selected project or note is no longer available." };
      if (error.code !== "23505") return { error: "Could not create the task. Try again." };
      const { data } = await client.from("tasks")
        .select("title,due_on,project_id,source_note_id,archived_at")
        .eq("id", id)
        .maybeSingle();
      if (!data || data.archived_at
        || data.title !== parsed.fields.title
        || data.due_on !== parsed.fields.due_on
        || data.project_id !== parsed.fields.project_id
        || data.source_note_id !== parsed.fields.source_note_id) {
        return { error: "Could not create the task. Reload and try again." };
      }
    }

    const browserZone = validTimeZone(form.get("browserTimeZone"));
    if (browserZone) {
      await client.from("workspace_preferences")
        .upsert({ owner_id: user.id, time_zone: browserZone }, { onConflict: "owner_id", ignoreDuplicates: true });
    }

    revalidatePath("/", "layout");
    return { createdId: id, status: "Task created." };
  } catch (error) {
    if (error instanceof TypeError) return { error: "The workspace could not be reached. Try again." };
    throw error;
  }
}

export async function mutateTask(
  id: string,
  copyId: string,
  previous: TaskItemState,
  form: FormData,
): Promise<TaskItemState> {
  try {
    const auth = await getWorkspaceAuth();
    if (!auth) return { ...previous, error: "Your session has expired. Sign in in another tab and try again here." };
    const { client } = auth;

    const operation = form.get("operation");
    if (!isId(id) || !isId(copyId)
      || (operation !== "complete" && operation !== "reopen" && operation !== "save" && operation !== "clear-due" && operation !== "copy")) {
      return { ...previous, error: "This task action is invalid." };
    }

    if (operation === "copy") {
      const parsed = readTaskFields(form);
      if ("error" in parsed) return { ...previous, error: parsed.error };
      const title = `${parsed.fields.title.slice(0, titleLimit - 7).trimEnd()} (copy)`;
      const { error } = await client.from("tasks").insert({ id: copyId, ...parsed.fields, title });
      if (error && error.code !== "23505") {
        return { ...previous, error: "Could not save a copy of this task. Try again." };
      }
      revalidatePath("/", "layout");
      return { copied: true, status: "Saved your edit as a new task." };
    }

    const revision = Number(form.get("revision"));
    if (!Number.isSafeInteger(revision) || revision < 1 || revision >= 2_147_483_647) {
      return { ...previous, error: "The task revision is invalid. Reload and try again." };
    }

    const { data: current, error: readError } = await client.from("tasks")
      .select(taskColumns)
      .eq("id", id)
      .is("archived_at", null)
      .maybeSingle();
    if (readError || !current) return { ...previous, error: "This task is no longer available." };

    const now = new Date().toISOString();

    if (operation === "complete" || operation === "reopen") {
      const wantCompleted = operation === "complete";
      if (Boolean(current.completed_at) === wantCompleted) {
        revalidatePath("/", "layout");
        return { revision: current.revision, status: wantCompleted ? "Task completed." : "Task reopened." };
      }
      const { data: updated, error } = await client.from("tasks")
        .update({
          completed_at: wantCompleted ? now : null,
          revision: current.revision + 1,
          updated_at: now,
        })
        .eq("id", id)
        .eq("revision", current.revision)
        .is("archived_at", null)
        .select("revision")
        .maybeSingle();
      if (error || !updated) return { ...previous, error: "Could not update task completion. Try again." };
      revalidatePath("/", "layout");
      return { revision: updated.revision, status: wantCompleted ? "Task completed." : "Task reopened." };
    }

    if (current.revision !== revision) {
      return { revision: previous.revision, conflict: current };
    }

    let updatePayload: Record<string, unknown>;
    if (operation === "clear-due") {
      updatePayload = { due_on: null };
    } else {
      const parsed = readTaskFields(form);
      if ("error" in parsed) return { ...previous, error: parsed.error };
      updatePayload = parsed.fields;
    }

    const { data: updated, error } = await client.from("tasks")
      .update({
        ...updatePayload,
        revision: revision + 1,
        updated_at: now,
      })
      .eq("id", id)
      .eq("revision", revision)
      .is("archived_at", null)
      .select("revision")
      .maybeSingle();

    if (error) {
      if (error.code === "23503") return { ...previous, error: "The selected project or note is no longer available." };
      return { ...previous, error: "Could not save the task. Try again." };
    }
    if (!updated) {
      const { data: latest } = await client.from("tasks")
        .select(taskColumns)
        .eq("id", id)
        .is("archived_at", null)
        .maybeSingle();
      return latest ? { revision: previous.revision, conflict: latest } : { error: "This task is no longer available." };
    }

    revalidatePath("/", "layout");
    return {
      revision: updated.revision,
      saved: true,
      status: operation === "clear-due" ? "Due date cleared." : "Task saved.",
    };
  } catch (error) {
    if (error instanceof TypeError) return { ...previous, error: "The workspace could not be reached. Try again." };
    throw error;
  }
}

export async function saveTimeZone(_previous: TimeZoneState, form: FormData): Promise<TimeZoneState> {
  try {
    const auth = await getWorkspaceAuth();
    if (!auth) return { error: "Your session has expired. Sign in in another tab and try again here." };
    const { client, user } = auth;

    const timeZone = validTimeZone(form.get("timeZone"));
    if (!timeZone) return { error: "Choose a valid IANA time zone." };

    const { data: existing, error: readError } = await client.from("workspace_preferences")
      .select("revision")
      .maybeSingle();
    if (readError) return { error: "Could not load workspace preferences. Try again." };

    const now = new Date().toISOString();
    const { error } = existing
      ? await client.from("workspace_preferences")
          .update({ time_zone: timeZone, revision: existing.revision + 1, updated_at: now })
          .eq("owner_id", user.id)
      : await client.from("workspace_preferences")
          .insert({ owner_id: user.id, time_zone: timeZone, updated_at: now });

    if (error) return { error: "Could not save the time zone. Try again." };
    revalidatePath("/", "layout");
    return { timeZone, status: `Time zone saved (${timeZone}).` };
  } catch (error) {
    if (error instanceof TypeError) return { error: "The workspace could not be reached. Try again." };
    throw error;
  }
}
