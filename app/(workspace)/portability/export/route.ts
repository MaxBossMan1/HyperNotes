import { backupFilename, backupLimits, formatWorkspaceMarkdown, validateWorkspaceBackup } from "../../../../lib/portability";
import { getWorkspaceAuth } from "../../../../lib/supabase/server";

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
    const { data, error } = await auth.client.rpc("export_workspace_snapshot");
    if (error || !data) throw new Error("Could not read the workspace snapshot.");
    const checked = validateWorkspaceBackup(data, { enforceRecordLimits: requestedFormat === "json" });
    if (!checked.ok) return new Response(checked.error, { status: 422, headers: baseHeaders });
    const backup = checked.backup;
    const exportedAt = backup.exported_at;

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

    const json = `${JSON.stringify(backup)}\n`;
    if (Buffer.byteLength(json, "utf8") > backupLimits.maxBytes) {
      return new Response("This workspace exceeds the 16 MiB JSON backup limit.", { status: 422, headers: baseHeaders });
    }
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
