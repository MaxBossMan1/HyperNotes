import { cache } from "react";
import type { Note, NoteSummary, Project } from "./notes";
import {
  resolveAccentColor,
  resolveHiddenWidgets,
  resolveWidgetOrder,
  type AccentColor,
  type DashboardWidgetId,
} from "./preferences";
import { requireWorkspaceAuth } from "./supabase/server";
import { defaultTimeZone, localDateInTimeZone, resolveTimeZone, validTimeZone, type Task } from "./tasks";

const pageSize = 100;
export const summaryColumns = "id,title,project_id,search_text,archived_at,updated_at";
export const taskColumns = "id,title,project_id,source_note_id,due_on,completed_at,archived_at,created_at,updated_at,revision";

export type WorkspacePreferences = {
  timeZone: string;
  hasSavedTimeZone: boolean;
  accent: AccentColor;
  widgetOrder: DashboardWidgetId[];
  hiddenWidgets: DashboardWidgetId[];
};

export const getWorkspacePreferences = cache(async (): Promise<WorkspacePreferences> => {
  const { client } = await requireWorkspaceAuth();
  const { data, error } = await client.from("workspace_preferences")
    .select("time_zone,accent_color,widget_order,hidden_widgets")
    .maybeSingle();
  if (error) throw new Error("Could not load workspace preferences.");
  return {
    timeZone: resolveTimeZone(data?.time_zone, defaultTimeZone),
    hasSavedTimeZone: Boolean(data && validTimeZone(data.time_zone)),
    accent: resolveAccentColor(data?.accent_color),
    widgetOrder: resolveWidgetOrder(data?.widget_order),
    hiddenWidgets: resolveHiddenWidgets(data?.hidden_widgets),
  };
});

export const getProjects = cache(async () => {
  const { client } = await requireWorkspaceAuth();
  const projects: Project[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("projects").select("id,title,archived_at,cover_version")
      .order("title").order("id").range(offset, offset + pageSize - 1);
    if (error) throw new Error("Could not load projects.");
    projects.push(...data);
    if (data.length < pageSize) return projects;
  }
});

export async function getNote(id: string): Promise<Note | null> {
  const { client } = await requireWorkspaceAuth();
  const { data, error } = await client.from("notes")
    .select(`${summaryColumns},revision,document`).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the note.");
  return data;
}

export async function listNotes(filter: {
  archived?: boolean;
  inbox?: boolean;
  project?: string;
  query?: string;
  limit?: number;
} = {}): Promise<NoteSummary[]> {
  const { client } = await requireWorkspaceAuth();
  const notes: NoteSummary[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const request = filter.query
      ? client.rpc("search_notes", { query_text: filter.query, filter_project: filter.project ?? null }).select(summaryColumns)
      : client.from("notes").select(summaryColumns);

    if (!filter.query) {
      if (filter.archived) request.not("archived_at", "is", null);
      else request.is("archived_at", null);
      if (filter.inbox) request.is("project_id", null);
      if (filter.project) request.eq("project_id", filter.project);
    }

    const size = filter.limit ?? pageSize;
    const { data, error } = await request.order("updated_at", { ascending: false })
      .order("id").range(offset, offset + size - 1);
    if (error || !Array.isArray(data)) throw new Error("Could not load notes.");
    notes.push(...data);
    if (filter.limit || data.length < pageSize) return notes;
  }
}

export async function listTodayTasks(options: { limit?: number } = {}): Promise<{
  tasks: Task[];
  today: string;
  timeZone: string;
  hasSavedTimeZone: boolean;
}> {
  const [{ client }, preferences] = await Promise.all([
    requireWorkspaceAuth(),
    getWorkspacePreferences(),
  ]);
  const today = localDateInTimeZone(preferences.timeZone);
  const tasks: Task[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const size = options.limit ?? pageSize;
    const { data, error } = await client.from("tasks")
      .select(taskColumns)
      .is("archived_at", null)
      .is("completed_at", null)
      .not("due_on", "is", null)
      .lte("due_on", today)
      .order("due_on", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + size - 1);
    if (error || !Array.isArray(data)) throw new Error("Could not load Today tasks.");
    tasks.push(...data);
    if (options.limit || data.length < pageSize) {
      return {
        tasks,
        today,
        timeZone: preferences.timeZone,
        hasSavedTimeZone: preferences.hasSavedTimeZone,
      };
    }
  }
}

export async function listTasks(filter: {
  sourceNote?: string;
  project?: string;
} = {}): Promise<Task[]> {
  const { client } = await requireWorkspaceAuth();
  const tasks: Task[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const request = client.from("tasks")
      .select(taskColumns)
      .is("archived_at", null);
    if (filter.sourceNote) request.eq("source_note_id", filter.sourceNote);
    if (filter.project) request.eq("project_id", filter.project);

    const { data, error } = await request
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error || !Array.isArray(data)) throw new Error("Could not load tasks.");
    tasks.push(...data);
    if (data.length < pageSize) return tasks;
  }
}
