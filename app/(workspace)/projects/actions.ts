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

export async function saveProjectCover(id: string, expected: string | null, file: File | null) {
  if (!isId(id) || (expected !== null && !isId(expected))) return "Invalid project photo.";
  const auth = await getWorkspaceAuth();
  if (!auth) return "Sign in again to change this photo.";
  let jpeg = null;
  if (file !== null) {
    if (!(file instanceof File) || file.type !== "image/jpeg" || file.size > 327680) {
      return "Choose a smaller project photo.";
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.length < 4 || bytes.readUIntBE(0, 3) !== 0xffd8ff) return "Invalid JPEG image.";
    jpeg = "\\x" + bytes.toString("hex");
  }
  const update = auth.client.from("projects").update({
    cover_jpeg: jpeg, cover_version: jpeg ? crypto.randomUUID() : null,
  }).eq("id", id).is("archived_at", null);
  const { data, error } = await (expected ? update.eq("cover_version", expected) : update.is("cover_version", null))
    .select("id").maybeSingle();
  if (error) return "Could not save the project photo. Try again.";
  if (!data) return "The project changed. Reload before updating its photo.";
  revalidatePath("/");
  revalidatePath(`/projects/${id}`);
  return null;
}
