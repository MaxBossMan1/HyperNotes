"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isId, titleLimit } from "../../../lib/notes";
import { getWorkspaceAuth } from "../../../lib/supabase/server";

export async function createProject(id: string, _error: string | null, form: FormData) {
  const value = form.get("title");
  if (!isId(id) || typeof value !== "string" || !value.trim() || value.trim().length > titleLimit) {
    return "Enter a project name of up to 160 characters.";
  }

  const auth = await getWorkspaceAuth();
  if (!auth) return "Your session has expired. Sign in in another tab and try again here.";
  const title = value.trim();
  const { error } = await auth.client.from("projects").insert({ id, title });
  if (error) {
    if (error.code !== "23505") return "Could not create the project. Try again.";
    const { data } = await auth.client.from("projects").select("title").eq("id", id).maybeSingle();
    if (data?.title !== title) return "Could not create the project. Reload and try again.";
  }
  revalidatePath("/", "layout");
  redirect(`/projects/${id}`);
}
