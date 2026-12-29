import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { localDateInTimeZone, shiftIsoDate } from "../../lib/tasks";
import { signInAsOwner } from "./session";

async function authenticatedClient(email: string, password: string) {
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  expect(error).toBeNull();
  return { client, userId: data.user!.id };
}

async function clearWorkspace(client: Awaited<ReturnType<typeof authenticatedClient>>["client"], ownerId: string) {
  for (const table of ["tasks", "notes", "projects", "workspace_preferences"] as const) {
    const { error } = await client.from(table).delete().eq("owner_id", ownerId);
    expect(error).toBeNull();
  }
}

test.afterEach(async () => {
  const { client, userId } = await authenticatedClient(
    process.env.E2E_OWNER_EMAIL!,
    process.env.E2E_PASSWORD!,
  );
  await clearWorkspace(client, userId);
});

test("exports JSON and Markdown, rejects invalid and nonempty restores, and restores a full workspace round trip", async ({ page, request }, info) => {
  test.setTimeout(90_000);

  const captureViewport = async (target: Page, name: string) => {
    expect(await target.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await target.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled", fullPage: false });
  };

  // Unauthenticated export must return 401 and never leak workspace data.
  const anonExport = await request.get("/portability/export?format=json");
  expect(anonExport.status()).toBe(401);
  expect(anonExport.headers()["cache-control"]).toContain("no-store");

  const { client: ownerClient, userId: ownerId } = await authenticatedClient(
    process.env.E2E_OWNER_EMAIL!,
    process.env.E2E_PASSWORD!,
  );

  const savedZone = "America/Toronto";
  const today = localDateInTimeZone(savedZone);
  const yesterday = shiftIsoDate(today, -1);
  const tomorrow = shiftIsoDate(today, 1);

  const projectId = "20000000-0000-4000-8000-000000000701";
  const boatNoteId = "30000000-0000-4000-8000-000000000701";
  const shoppingNoteId = "30000000-0000-4000-8000-000000000702";
  const archivedNoteId = "30000000-0000-4000-8000-000000000703";

  // Seed customized dashboard preferences.
  const { error: prefErr } = await ownerClient.from("workspace_preferences").insert({
    owner_id: ownerId,
    time_zone: savedZone,
    accent_color: "amber",
    widget_order: ["projects", "today", "recent_notes"],
    hidden_widgets: ["recent_notes"],
    revision: 2,
  });
  expect(prefErr).toBeNull();

  // Seed project (cover photo will be uploaded through the UI).
  const { error: projErr } = await ownerClient.from("projects").insert({
    id: projectId,
    title: "RC boat build",
  });
  expect(projErr).toBeNull();

  // Seed mixed-block note, project-free shopping note, and an archived note.
  const mixedDocument = {
    version: 2,
    blocks: [
      { id: "31000000-0000-4000-8000-000000000701", type: "heading", level: 2, text: "Pond trial observations" },
      { id: "31000000-0000-4000-8000-000000000702", type: "paragraph", text: "Replaced the hatch seal before run two." },
      { id: "31000000-0000-4000-8000-000000000703", type: "bullet_item", text: "Dry electronics tray" },
      { id: "31000000-0000-4000-8000-000000000704", type: "bullet_item", text: "No water inside hull" },
      { id: "31000000-0000-4000-8000-000000000705", type: "numbered_item", text: "Flush cooling line" },
      { id: "31000000-0000-4000-8000-000000000706", type: "numbered_item", text: "Dry receiver pack" },
      { id: "31000000-0000-4000-8000-000000000707", type: "checkbox", checked: true, text: "Torque hatch clamps" },
      { id: "31000000-0000-4000-8000-000000000708", type: "checkbox", checked: false, text: "Film slow-motion pass" },
      {
        id: "31000000-0000-4000-8000-000000000709",
        type: "table",
        headers: ["Test", "Seal status"],
        rows: [
          ["Run 1", "Small drip"],
          ["Run 2", "Dry"],
        ],
      },
    ],
  };

  const { error: noteErr } = await ownerClient.from("notes").insert([
    {
      id: boatNoteId,
      title: "Hatch seal test",
      project_id: projectId,
      document: mixedDocument,
      search_text: "Pond trial observations Replaced the hatch seal before run two.",
      updated_at: "2026-12-29T16:00:00.000Z",
    },
    {
      id: shoppingNoteId,
      title: "Shopping list",
      project_id: null,
      document: {
        version: 2,
        blocks: [
          { id: "31000000-0000-4000-8000-000000000710", type: "checkbox", checked: false, text: "Oat milk" },
          { id: "31000000-0000-4000-8000-000000000711", type: "checkbox", checked: true, text: "Silicone grease" },
        ],
      },
      search_text: "Oat milk Silicone grease",
      updated_at: "2026-12-29T15:00:00.000Z",
    },
    {
      id: archivedNoteId,
      title: "Old prop notes",
      project_id: projectId,
      document: {
        version: 1,
        blocks: [
          { id: "31000000-0000-4000-8000-000000000712", type: "paragraph", text: "Retired 36 mm prop." },
        ],
      },
      search_text: "Retired 36 mm prop.",
      archived_at: "2026-12-20T12:00:00.000Z",
      updated_at: "2026-12-20T12:00:00.000Z",
    },
  ]);
  expect(noteErr).toBeNull();

  // Seed linked, standalone, overdue, upcoming and completed tasks.
  const { error: taskErr } = await ownerClient.from("tasks").insert([
    {
      id: "40000000-0000-4000-8000-000000000701",
      title: "Inspect hatch gasket",
      project_id: projectId,
      source_note_id: boatNoteId,
      due_on: yesterday,
      completed_at: null,
    },
    {
      id: "40000000-0000-4000-8000-000000000702",
      title: "Buy oat milk",
      project_id: null,
      source_note_id: shoppingNoteId,
      due_on: today,
      completed_at: null,
    },
    {
      id: "40000000-0000-4000-8000-000000000703",
      title: "Sort spare props",
      project_id: null,
      source_note_id: null,
      due_on: tomorrow,
      completed_at: "2026-12-29T14:00:00.000Z",
    },
  ]);
  expect(taskErr).toBeNull();

  // Sign in and upload a synthetic JPEG cover photo to the project through the UI.
  await signInAsOwner(page);
  await page.goto(`/projects/${projectId}`);
  const coverFixture = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 300;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#1a444c";
    ctx.fillRect(0, 0, 640, 300);
    ctx.fillStyle = "#e6dcc4";
    ctx.fillRect(140, 120, 360, 60);
    ctx.fillStyle = "#b85130";
    ctx.fillRect(180, 134, 240, 32);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Photo for RC boat build").setInputFiles({
    name: "boat-cover.png",
    mimeType: "image/png",
    buffer: Buffer.from(coverFixture, "base64"),
  });
  const coverImg = page.getByRole("img", { name: "Cover for RC boat build" });
  await expect(coverImg).toBeVisible();
  const originalCoverSrc = await coverImg.getAttribute("src");

  // Snapshot source database rows before export.
  const snapshot = async () => {
    const [projects, notes, tasks, prefs] = await Promise.all([
      ownerClient.from("projects").select("id,owner_id,title,revision,archived_at,cover_version,cover_jpeg").order("id"),
      ownerClient.from("notes").select("id,owner_id,project_id,title,document,search_text,revision,archived_at").order("id"),
      ownerClient.from("tasks").select("id,owner_id,project_id,source_note_id,title,due_on,completed_at,revision,archived_at").order("id"),
      ownerClient.from("workspace_preferences").select("owner_id,time_zone,accent_color,widget_order,hidden_widgets,revision").single(),
    ]);
    expect(projects.error).toBeNull();
    expect(notes.error).toBeNull();
    expect(tasks.error).toBeNull();
    expect(prefs.error).toBeNull();
    return {
      projects: projects.data,
      notes: notes.data,
      tasks: tasks.data,
      preferences: prefs.data,
    };
  };
  const sourceSnapshot = await snapshot();

  // Navigate to Portability page and capture Export view.
  await page.goto("/portability");
  await expect(page.getByRole("heading", { name: "Portability", exact: true })).toBeVisible();
  await expect(page.getByText("Workspace not empty")).toBeVisible();
  await captureViewport(page, "01-export-view");

  // Export JSON through the UI.
  const [jsonDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download JSON backup" }).click(),
  ]);
  const jsonPath = (await jsonDownload.path())!;
  const jsonText = await readFile(jsonPath, "utf8");
  const exportedBackup = JSON.parse(jsonText);

  expect(exportedBackup.format).toBe("hypernotes.backup");
  expect(exportedBackup.version).toBe(1);
  expect(jsonText).not.toContain("owner_id");
  expect(jsonText).not.toContain("access_token");
  expect(jsonText).not.toContain("refresh_token");
  expect(jsonText).not.toContain(ownerId);
  expect(exportedBackup.projects[0].cover_jpeg_base64).toBeTruthy();

  // Export Markdown through the UI and verify readable formatting.
  const [mdDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download Markdown" }).click(),
  ]);
  const mdText = await readFile((await mdDownload.path())!, "utf8");
  expect(mdText).toContain("## Project: RC boat build");
  expect(mdText).toContain("## Pond trial observations");
  expect(mdText).toContain("- Dry electronics tray\n- No water inside hull");
  expect(mdText).toContain("1. Flush cooling line\n2. Dry receiver pack");
  expect(mdText).toContain("- [x] Torque hatch clamps\n- [ ] Film slow-motion pass");
  expect(mdText).toContain("| Test | Seal status |\n| --- | --- |\n| Run 1 | Small drip |\n| Run 2 | Dry |");
  expect(mdText).toContain("## Inbox (project-free notes)");
  expect(mdText).toContain("### Shopping list");
  expect(mdText).toContain("- [ ] Inspect hatch gasket");
  expect(mdText).toContain("- [x] Sort spare props");

  // Verify non-empty destination rejects restore without overwriting existing data.
  await page.getByLabel("JSON backup file").setInputFiles({
    name: "valid-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(jsonText, "utf8"),
  });
  await page.getByRole("button", { name: "Restore backup" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("not empty");
  expect(await snapshot()).toEqual(sourceSnapshot);

  // Clear destination workspace to simulate an empty registered workspace.
  await clearWorkspace(ownerClient, ownerId);
  await page.reload();
  await expect(page.getByText("Workspace empty — ready")).toBeVisible();

  // Verify malformed backup with a bad record near the end writes ZERO records.
  const malformedBackup = structuredClone(exportedBackup);
  malformedBackup.tasks[malformedBackup.tasks.length - 1].source_note_id = "30000000-0000-4000-8000-999999999999";
  await page.getByLabel("JSON backup file").setInputFiles({
    name: "malformed-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(malformedBackup), "utf8"),
  });
  await page.getByRole("button", { name: "Restore backup" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("missing source note");

  // Confirm DB has zero records after malformed backup.
  for (const table of ["projects", "notes", "tasks", "workspace_preferences"] as const) {
    const { count, error } = await ownerClient.from(table).select("*", { count: "exact", head: true });
    expect(error).toBeNull();
    expect(count).toBe(0);
  }

  // Restore the downloaded valid backup through the UI.
  await page.getByLabel("JSON backup file").setInputFiles({
    name: "hypernotes-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(jsonText, "utf8"),
  });
  await page.getByRole("button", { name: "Restore backup" }).click();
  await expect(page.getByRole("status")).toContainText("Restored 1 project, 3 notes, 3 tasks, and workspace preferences.");
  await captureViewport(page, "02-restore-complete");

  // Compare EVERY restored record against the original source snapshot.
  const restoredSnapshot = await snapshot();
  expect(restoredSnapshot).toEqual(sourceSnapshot);

  // Verify second authenticated user is isolated from restored records and RPC.
  const { client: secondClient } = await authenticatedClient(
    process.env.E2E_SECOND_EMAIL!,
    process.env.E2E_PASSWORD!,
  );
  const { data: otherProjects } = await secondClient.from("projects").select("id");
  expect(otherProjects).toEqual([]);
  const { error: otherRpcError } = await secondClient.rpc("restore_workspace_backup", { payload: exportedBackup });
  expect(otherRpcError).not.toBeNull();

  // Verify restored cover photo & customized Amber dashboard render on Home.
  await page.goto("/");
  await expect(page.locator("#workspace-shell")).toHaveAttribute("data-accent", "amber");
  const restoredCover = page.getByRole("img", { name: "Cover for RC boat build" });
  await expect(restoredCover).toBeVisible();
  expect(await restoredCover.getAttribute("src")).toBe(originalCoverSrc);
  await captureViewport(page, "03-restored-home");
});

test("downloads one consistent revision during edits and restores a large backup through the UI", async ({ page }) => {
  test.setTimeout(120_000);
  const { client, userId } = await authenticatedClient(process.env.E2E_OWNER_EMAIL!, process.env.E2E_PASSWORD!);
  const text = "Pond trial. ".repeat(1000);
  const notes = Array.from({ length: 110 }, () => ({
    id: crypto.randomUUID(),
    title: "Revision A",
    document: { version: 2, blocks: [{ id: crypto.randomUUID(), type: "paragraph", text }] },
    search_text: text,
  }));
  for (let offset = 0; offset < notes.length; offset += 20) {
    expect((await client.from("notes").insert(notes.slice(offset, offset + 20))).error).toBeNull();
  }
  await signInAsOwner(page);
  await page.goto("/portability");
  const editNotes = async () => {
    for (const title of ["Revision B", "Revision A", "Revision B"]) {
      const { error } = await client.from("notes").update({ title, updated_at: new Date().toISOString() }).eq("owner_id", userId);
      expect(error).toBeNull();
    }
  };
  const download = async () => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download JSON backup" }).click(),
    ]);
    return readFile((await file.path())!);
  };
  const [bytes] = await Promise.all([download(), editNotes()]);
  expect(bytes.length).toBeGreaterThan(1024 * 1024);
  const backup = JSON.parse(bytes.toString("utf8"));
  const rows: { id: string; title: string }[] = backup.notes;
  expect(rows.map((note) => note.id).sort()).toEqual(notes.map((note) => note.id).sort());
  expect(new Set(rows.map((note) => note.title)).size).toBe(1);
  await clearWorkspace(client, userId);
  await page.reload();
  // Valid JSON permits trailing whitespace. Exercise the exact advertised file limit.
  const upload = Buffer.alloc(16 * 1024 * 1024, " ");
  bytes.copy(upload);
  await page.getByLabel("JSON backup file").setInputFiles({ name: "large.json", mimeType: "application/json", buffer: upload });
  await page.getByRole("button", { name: "Restore backup" }).click();
  await expect(page.getByRole("status")).toContainText("110 notes", { timeout: 30_000 });
  const restored = await client.from("notes").select("id,title").order("id");
  expect(restored.error).toBeNull();
  expect(restored.data).toEqual(rows.map(({id, title}) => ({id, title})).sort((a,b) => a.id.localeCompare(b.id)));

  // Valid notes can still exceed the aggregate JSON file limit.
  for (let batch = 0; batch < 7; batch++) {
    const moreNotes = notes.map(({ title, document, search_text }) => ({ title, document, search_text }));
    expect((await client.from("notes").insert(moreNotes)).error).toBeNull();
  }
  const tooLarge = await page.request.get("/portability/export?format=json");
  expect(tooLarge.status()).toBe(422);
  expect(tooLarge.headers()["content-disposition"]).toBeUndefined();
  expect(await tooLarge.text()).toContain("16 MiB");
  expect((await client.from("notes").delete().eq("owner_id", userId)).error).toBeNull();

  const overflow = Array.from({length: 501}, (_, index) => ({ title: `Project ${index}` }));
  expect((await client.from("projects").insert(overflow)).error).toBeNull();
  const rejected = await page.request.get("/portability/export?format=json");
  expect(rejected.status()).toBe(422);
  expect(rejected.headers()["content-disposition"]).toBeUndefined();
  expect(await rejected.text()).toContain("500 projects");
});
