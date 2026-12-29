import { isId } from "../../../../../lib/notes";
import { getWorkspaceAuth } from "../../../../../lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const auth = await getWorkspaceAuth();
  if (!auth || !isId(id)) return new Response(null, { status: 404, headers });
  const { data, error } = await auth.client.from("projects").select("cover_jpeg")
    .eq("id", id).is("archived_at", null).maybeSingle();
  if (error) return new Response(null, { status: 500, headers });
  if (!data?.cover_jpeg) return new Response(null, { status: 404, headers });
  return new Response(Buffer.from(data.cover_jpeg.slice(2), "hex"), {
    headers: { ...headers, "Content-Type": "image/jpeg" },
  });
}
