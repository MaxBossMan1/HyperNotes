import { cache } from "react";
import type { Note, NoteSummary, Project } from "./notes";
import { requireWorkspaceAuth } from "./supabase/server";

const pageSize = 100;
export const summaryColumns = "id,title,project_id,search_text,archived_at,updated_at";

export const getProjects = cache(async () => {
  const { client } = await requireWorkspaceAuth();
  const projects: Project[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("projects").select("id,title,archived_at")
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
