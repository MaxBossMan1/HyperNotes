import type { SupabaseClient } from "@supabase/supabase-js";
import { readDocument, type NoteDocument } from "../../../../lib/notes";
import {
  backupFilename,
  backupFormat,
  backupVersion,
  formatWorkspaceMarkdown,
  postgresByteaToBase64,
  type BackupNote,
  type BackupPreferences,
  type BackupProject,
  type BackupTask,
  type WorkspaceBackup,
} from "../../../../lib/portability";
import {
  resolveAccentColor,
  resolveHiddenWidgets,
  resolveWidgetOrder,
} from "../../../../lib/preferences";
import { getWorkspaceAuth } from "../../../../lib/supabase/server";
import { defaultTimeZone, resolveTimeZone } from "../../../../lib/tasks";

const pageSize = 100;

async function fetchAllProjects(client: SupabaseClient): Promise<BackupProject[]> {
  const projects: BackupProject[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client
      .from("projects")
      .select("id,title,created_at,updated_at,revision,archived_at,cover_version,cover_jpeg")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error || !Array.isArray(data)) {
      throw new Error("Could not export projects.");
    }
    for (const row of data) {
      projects.push({
        id: row.id,
        title: row.title,
        created_at: row.created_at,
        updated_at: row.updated_at,
        revision: row.revision,
        archived_at: row.archived_at ?? null,
        cover_version: row.cover_version ?? null,
        cover_jpeg_base64: row.cover_version ? postgresByteaToBase64(row.cover_jpeg) : null,
      });
    }
    if (data.length < pageSize) return projects;
  }
}

async function fetchAllNotes(client: SupabaseClient): Promise<BackupNote[]> {
  const notes: BackupNote[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client
      .from("notes")
      .select("id,project_id,title,document,search_text,created_at,updated_at,revision,archived_at")
      .order("updated_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error || !Array.isArray(data)) {
      throw new Error("Could not export notes.");
    }
    for (const row of data) {
      const parsedDoc: NoteDocument | null = readDocument(row.document);
      if (!parsedDoc) {
        throw new Error(`Note "${row.title}" uses an unsupported document format.`);
      }
      notes.push({
        id: row.id,
        project_id: row.project_id ?? null,
        title: row.title,
        document: parsedDoc,
        search_text: typeof row.search_text === "string" ? row.search_text : "",
        created_at: row.created_at,
        updated_at: row.updated_at,
        revision: row.revision,
        archived_at: row.archived_at ?? null,
      });
    }
    if (data.length < pageSize) return notes;
  }
}

async function fetchAllTasks(client: SupabaseClient): Promise<BackupTask[]> {
  const tasks: BackupTask[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client
      .from("tasks")
      .select("id,project_id,source_note_id,title,due_on,completed_at,created_at,updated_at,revision,archived_at")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error || !Array.isArray(data)) {
      throw new Error("Could not export tasks.");
    }
    for (const row of data) {
      tasks.push({
        id: row.id,
        project_id: row.project_id ?? null,
        source_note_id: row.source_note_id ?? null,
        title: row.title,
        due_on: row.due_on ?? null,
        completed_at: row.completed_at ?? null,
        created_at: row.created_at,
        updated_at: row.updated_at,
        revision: row.revision,
        archived_at: row.archived_at ?? null,
      });
    }
    if (data.length < pageSize) return tasks;
  }
}

async function fetchPreferences(client: SupabaseClient): Promise<BackupPreferences | null> {
  const { data, error } = await client
    .from("workspace_preferences")
    .select("time_zone,accent_color,widget_order,hidden_widgets,created_at,updated_at,revision")
    .maybeSingle();
  if (error) {
    throw new Error("Could not export workspace preferences.");
  }
  if (!data) return null;
  return {
    time_zone: resolveTimeZone(data.time_zone, defaultTimeZone),
    accent_color: resolveAccentColor(data.accent_color),
    widget_order: resolveWidgetOrder(data.widget_order),
    hidden_widgets: resolveHiddenWidgets(data.hidden_widgets),
    created_at: data.created_at,
    updated_at: data.updated_at,
    revision: data.revision,
  };
}

export async function GET(request: Request) {
  const baseHeaders = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };

  const auth = await getWorkspaceAuth();
  if (!auth) {
    return new Response("Unauthorized", { status: 401, headers: baseHeaders });
  }

  const url = new URL(request.url);
  const requestedFormat = (url.searchParams.get("format") ?? "json").toLowerCase();
  if (requestedFormat !== "json" && requestedFormat !== "markdown") {
    return new Response("Unsupported export format.", { status: 400, headers: baseHeaders });
  }

  try {
    const [preferences, projects, notes, tasks] = await Promise.all([
      fetchPreferences(auth.client),
      fetchAllProjects(auth.client),
      fetchAllNotes(auth.client),
      fetchAllTasks(auth.client),
    ]);

    const exportedAt = new Date().toISOString();
    const backup: WorkspaceBackup = {
      format: backupFormat,
      version: backupVersion,
      exported_at: exportedAt,
      preferences,
      projects,
      notes,
      tasks,
    };

    if (requestedFormat === "markdown") {
      const markdown = formatWorkspaceMarkdown(backup);
      return new Response(markdown, {
        status: 200,
        headers: {
          ...baseHeaders,
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${backupFilename(exportedAt, "md")}"`,
        },
      });
    }

    const json = `${JSON.stringify(backup, null, 2)}\n`;
    return new Response(json, {
      status: 200,
      headers: {
        ...baseHeaders,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${backupFilename(exportedAt, "json")}"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not export workspace.";
    return new Response(message, { status: 500, headers: baseHeaders });
  }
}
