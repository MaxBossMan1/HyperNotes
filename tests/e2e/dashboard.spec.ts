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

test.afterEach(async () => {
  const { client, userId } = await authenticatedClient(
    process.env.E2E_OWNER_EMAIL!,
    process.env.E2E_PASSWORD!,
  );
  for (const table of ["tasks", "notes", "projects", "workspace_preferences"] as const) {
    const { error } = await client.from(table).delete().eq("owner_id", userId);
    expect(error).toBeNull();
  }
});

test("renders Today-first Home, persists keyboard widget reordering, accent and visibility while preserving time zone, and keeps Capture working when all widgets are hidden", async ({ page }, info) => {
  test.setTimeout(90_000);
  const viewport = page.viewportSize()!;
  const isMobile = viewport.width < 768;

  const captureViewport = async (target: Page, name: string) => {
    expect(await target.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await target.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled", fullPage: false });
  };

  // 1. Seed synthetic RC boat and shopping data + saved non-UTC IANA time zone.
  const { client: ownerClient, userId: ownerId } = await authenticatedClient(
    process.env.E2E_OWNER_EMAIL!,
    process.env.E2E_PASSWORD!,
  );

  const savedZone = "America/Toronto";
  const today = localDateInTimeZone(savedZone);
  const yesterday = shiftIsoDate(today, -1);
  const tomorrow = shiftIsoDate(today, 1);

  const projectId = "20000000-0000-4000-8000-000000000601";
  const boatNoteId = "30000000-0000-4000-8000-000000000601";
  const shoppingNoteId = "30000000-0000-4000-8000-000000000602";

  const { error: prefSeedErr } = await ownerClient.from("workspace_preferences").upsert({
    owner_id: ownerId,
    time_zone: savedZone,
  });
  expect(prefSeedErr).toBeNull();

  const { error: projErr } = await ownerClient.from("projects").insert({
    id: projectId,
    title: "RC boat build",
  });
  expect(projErr).toBeNull();

  const { error: notesErr } = await ownerClient.from("notes").insert([
    {
      id: shoppingNoteId,
      title: "Shopping list",
      project_id: null,
      document: {
        version: 2,
        blocks: [
          {
            id: "31000000-0000-4000-8000-000000000602",
            type: "paragraph",
            text: "Oat milk, silicone grease, and microfiber drying towels.",
          },
        ],
      },
      search_text: "Oat milk, silicone grease, and microfiber drying towels.",
      updated_at: "2026-12-29T15:00:00.000Z",
    },
    {
      id: boatNoteId,
      title: "Hatch seal test",
      project_id: projectId,
      document: {
        version: 2,
        blocks: [
          {
            id: "31000000-0000-4000-8000-000000000601",
            type: "paragraph",
            text: "42 mm EPDM gasket stayed dry across a 10-minute pond run.",
          },
        ],
      },
      search_text: "42 mm EPDM gasket stayed dry across a 10-minute pond run.",
      updated_at: "2026-12-29T16:00:00.000Z",
    },
  ]);
  expect(notesErr).toBeNull();

  const { error: tasksErr } = await ownerClient.from("tasks").insert([
    {
      id: "40000000-0000-4000-8000-000000000601",
      title: "Inspect hatch gasket",
      project_id: projectId,
      source_note_id: boatNoteId,
      due_on: yesterday,
      created_at: "2026-12-28T14:00:00.000Z",
    },
    {
      id: "40000000-0000-4000-8000-000000000602",
      title: "Charge receiver pack",
      project_id: projectId,
      source_note_id: null,
      due_on: today,
      created_at: "2026-12-29T09:00:00.000Z",
    },
    {
      id: "40000000-0000-4000-8000-000000000603",
      title: "Buy oat milk",
      project_id: null,
      source_note_id: null,
      due_on: today,
      created_at: "2026-12-29T10:00:00.000Z",
    },
    {
      id: "40000000-0000-4000-8000-000000000604",
      title: "Film pond retest",
      project_id: projectId,
      source_note_id: null,
      due_on: tomorrow,
      created_at: "2026-12-29T11:00:00.000Z",
    },
    {
      id: "40000000-0000-4000-8000-000000000605",
      title: "Label spare propellers",
      project_id: null,
      source_note_id: null,
      due_on: null,
      created_at: "2026-12-29T11:30:00.000Z",
    },
  ]);
  expect(tasksErr).toBeNull();

  await signInAsOwner(page);
  await expect(page.locator("#workspace-shell")).toHaveAttribute("data-accent", "teal");

  // 2. Verify Today-first widget order, responsive geometry, standalone tasks and project-free notes.
  const widgetOrderOnPage = () =>
    page.locator("[data-widget-id]").evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-widget-id")),
    );

  expect(await widgetOrderOnPage()).toEqual(["today", "recent_notes", "projects"]);

  const todayWidget = page.locator("[data-widget-id='today']");
  const recentWidget = page.locator("[data-widget-id='recent_notes']");
  const projectsWidget = page.locator("[data-widget-id='projects']");

  await expect(todayWidget.getByRole("heading", { name: "Overdue", exact: true })).toBeVisible();
  await expect(todayWidget.getByRole("heading", { name: "Due today", exact: true })).toBeVisible();

  const homeTaskItems = todayWidget.locator("li");
  await expect(homeTaskItems).toHaveCount(3);
  await expect(homeTaskItems.nth(0)).toContainText("Inspect hatch gasket");
  await expect(homeTaskItems.nth(0)).toContainText("Overdue");
  await expect(homeTaskItems.nth(1)).toContainText("Charge receiver pack");
  await expect(homeTaskItems.nth(1)).toContainText("RC boat build");
  await expect(homeTaskItems.nth(1)).toContainText("Today");
  await expect(homeTaskItems.nth(2)).toContainText("Buy oat milk");
  await expect(homeTaskItems.nth(2)).toContainText("Today");
  await expect(todayWidget).not.toContainText("Film pond retest");
  await expect(todayWidget).not.toContainText("Label spare propellers");

  // Recent notes includes both project-linked and project-free Inbox notes.
  const recentItems = recentWidget.locator("li");
  await expect(recentItems).toHaveCount(2);
  await expect(recentItems.nth(0)).toContainText("Hatch seal test");
  await expect(recentItems.nth(0)).toContainText("RC boat build");
  await expect(recentItems.nth(1)).toContainText("Shopping list");
  await expect(recentItems.nth(1)).toContainText("Inbox");

  await expect(projectsWidget).toContainText("RC boat build");

  const todayBox = (await todayWidget.boundingBox())!;
  const recentBox = (await recentWidget.boundingBox())!;
  const projectsBox = (await projectsWidget.boundingBox())!;

  if (isMobile) {
    // Mobile: Today is stacked first and Capture sits within thumb reach in bottom navigation.
    expect(todayBox.y).toBeLessThan(recentBox.y);
    expect(recentBox.y).toBeLessThan(projectsBox.y);

    const mobileNav = page.getByRole("navigation", { name: "Main navigation" });
    const captureNav = mobileNav.getByRole("link", { name: "Capture", exact: true });
    await expect(captureNav).toBeVisible();
    const captureBox = (await captureNav.boundingBox())!;
    expect(captureBox.y).toBeGreaterThanOrEqual(viewport.height - 96);
  } else {
    // Desktop: Today has the largest panel on the left, with Recent notes and Projects beside it.
    expect(todayBox.width).toBeGreaterThan(recentBox.width);
    expect(todayBox.width * todayBox.height).toBeGreaterThan(recentBox.width * recentBox.height);
    expect(todayBox.width * todayBox.height).toBeGreaterThan(projectsBox.width * projectsBox.height);
    expect(recentBox.x).toBeGreaterThan(todayBox.x);
    expect(projectsBox.x).toBeGreaterThan(todayBox.x);
    expect(projectsBox.y).toBeGreaterThan(recentBox.y);

    // Collapsible desktop sidebar toggles cleanly without horizontal overflow.
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Expand sidebar" }).click();
  }

  await captureViewport(page, "01-today-first-home");

  // 3. Verify Home agrees identically with /today in the saved time zone.
  await page.goto("/today");
  const todayRouteItems = page.locator("main ul > li");
  await expect(todayRouteItems).toHaveCount(3);
  await expect(todayRouteItems.nth(0)).toContainText("Inspect hatch gasket");
  await expect(todayRouteItems.nth(1)).toContainText("Charge receiver pack");
  await expect(todayRouteItems.nth(2)).toContainText("Buy oat milk");
  await expect(page.locator("summary", { hasText: "Time zone:" })).toContainText(savedZone);

  // 4. Customize: change accent, reorder widgets by keyboard, hide a widget, save & reload.
  await page.goto("/");
  await page.getByRole("button", { name: "Customize" }).click();
  await expect(page.getByRole("region", { name: "Customize dashboard" })).toBeVisible();

  // Select Amber accent.
  await page.getByRole("radio", { name: "Amber" }).check({ force: true });
  await expect(page.locator("#workspace-shell")).toHaveAttribute("data-accent", "amber");

  // Reorder Projects from #3 -> #1 using ArrowUp on its keyboard reorder handle.
  const reorderProjects = page.getByRole("button", { name: /^Reorder Projects/ });
  await reorderProjects.focus();
  await page.keyboard.press("ArrowUp");
  await expect(reorderProjects).toBeFocused();
  await expect.poll(widgetOrderOnPage).toEqual(["today", "projects", "recent_notes"]);

  await page.keyboard.press("ArrowUp");
  await expect(reorderProjects).toBeFocused();
  await expect.poll(widgetOrderOnPage).toEqual(["projects", "today", "recent_notes"]);

  // Also test keyboard activation on Move Recent notes up button (#3 -> #2).
  const moveRecentUp = page.getByRole("button", { name: "Move Recent notes up" });
  await moveRecentUp.focus();
  await expect(moveRecentUp).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(widgetOrderOnPage).toEqual(["projects", "recent_notes", "today"]);

  // Hide Recent notes and save preferences.
  await page.getByRole("checkbox", { name: "Show Recent notes" }).uncheck();
  await expect.poll(widgetOrderOnPage).toEqual(["projects", "today"]);

  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toHaveText("Dashboard preferences saved.");
  await expect(page.getByRole("checkbox", { name: "Show Recent notes" })).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "Amber" })).toBeChecked();
  await captureViewport(page, "02-customized-amber-reordered");

  // Reload and confirm accent, widget order, hidden state AND saved time zone all persisted.
  await page.reload();
  await expect(page.locator("#workspace-shell")).toHaveAttribute("data-accent", "amber");
  expect(await widgetOrderOnPage()).toEqual(["projects", "today"]);
  await expect(page.locator("[data-widget-id='recent_notes']")).toHaveCount(0);

  // Verify saved time zone was preserved in Postgres and on /today.
  const { data: savedRow, error: savedRowErr } = await ownerClient
    .from("workspace_preferences")
    .select("time_zone,accent_color,widget_order,hidden_widgets")
    .single();
  expect(savedRowErr).toBeNull();
  expect(savedRow).toEqual({
    time_zone: savedZone,
    accent_color: "amber",
    widget_order: ["projects", "recent_notes", "today"],
    hidden_widgets: ["recent_notes"],
  });

  // Verify second authenticated user is isolated from reading or modifying the owner's preferences.
  const { client: secondClient } = await authenticatedClient(
    process.env.E2E_SECOND_EMAIL!,
    process.env.E2E_PASSWORD!,
  );
  const { data: secondRead, error: secondReadErr } = await secondClient
    .from("workspace_preferences")
    .select("owner_id,accent_color,widget_order,hidden_widgets");
  expect(secondReadErr).toBeNull();
  expect(secondRead).toEqual([]);

  const { data: secondUpdate } = await secondClient
    .from("workspace_preferences")
    .update({ accent_color: "violet" })
    .eq("owner_id", ownerId)
    .select("owner_id");
  expect(secondUpdate ?? []).toEqual([]);

  const { error: secondInsertErr } = await secondClient
    .from("workspace_preferences")
    .insert({ accent_color: "cyan", widget_order: ["today", "recent_notes", "projects"], hidden_widgets: [] });
  expect(secondInsertErr).not.toBeNull();

  // 5. Hide EVERY widget, reload, and verify Capture still creates a note cleanly.
  await page.getByRole("button", { name: "Customize" }).click();
  await page.getByRole("checkbox", { name: "Show Projects" }).uncheck();
  await page.getByRole("checkbox", { name: "Show Today" }).uncheck();
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toHaveText("Dashboard preferences saved.");

  await page.reload();
  await expect(page.locator("[data-widget-id]")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "All dashboard widgets are hidden." })).toBeVisible();
  await captureViewport(page, "03-all-widgets-hidden");

  await page.getByRole("link", { name: "Capture", exact: true }).click();
  await expect(page).toHaveURL(/\/notes\/new$/);
  await expect(page.getByRole("heading", { name: "New note", exact: true })).toBeVisible();
  await page.getByLabel("Title", { exact: true }).fill("Dockside hardware check");
  await page.getByLabel("Note text", { exact: true }).fill("Confirm M3 rudder screws before pond launch.");
  await page.getByRole("button", { name: "Create note" }).click();
  await expect(page).toHaveURL(/\/notes\/[\da-f-]+$/);

  await page.goto("/inbox");
  await expect(page.getByRole("link", { name: /Dockside hardware check/ })).toBeVisible();
});

test("uploads, replaces and removes a private project photo", async ({ page, request }, info) => {
  const { client } = await authenticatedClient(process.env.E2E_OWNER_EMAIL!, process.env.E2E_PASSWORD!);
  const { data: project, error } = await client.from("projects").insert({ title: "Pond trial" }).select("id").single();
  expect(error).toBeNull();
  const path = `/projects/${project!.id}`;
  await signInAsOwner(page);
  const widget = page.locator("[data-widget-id=projects]");
  await widget.scrollIntoViewIfNeeded();
  await widget.screenshot({ path: info.outputPath("project-before.png") });
  const upload = page.getByLabel("Photo for Pond trial");
  const photo = page.getByRole("img", { name: "Cover for Pond trial" });
  const fixture = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 320;
    const ctx = canvas.getContext("2d")!;
    const water = ctx.createLinearGradient(0, 0, 720, 320);
    water.addColorStop(0, "#527c85");
    water.addColorStop(1, "#1a444c");
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, 720, 320);
    ctx.translate(350, 166);
    ctx.rotate(-0.24);
    ctx.fillStyle = "#e6dcc4";
    ctx.beginPath();
    ctx.moveTo(-112, -28);
    ctx.quadraticCurveTo(22, -46, 145, 0);
    ctx.quadraticCurveTo(22, 46, -112, 28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#b85130";
    ctx.fillRect(-90, -17, 154, 34);
    ctx.fillStyle = "#263941";
    ctx.fillRect(-26, -13, 52, 26);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const file = { name: "pond.png", mimeType: "image/png", buffer: Buffer.from(fixture, "base64") };
  await upload.setInputFiles(file);
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(720);
  const firstUrl = await photo.getAttribute("src");
  await page.reload();
  await expect(photo).toHaveAttribute("src", firstUrl!);
  await photo.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("project-photo.png") });
  expect((await request.get(path + "/cover")).status()).toBe(404);
  await page.goto(path);
  await expect(photo).toHaveAttribute("src", firstUrl!);
  await upload.setInputFiles({ name: "invalid.png", mimeType: "image/png", buffer: Buffer.from("invalid") });
  await expect(page.getByText(/Try another image/)).toBeVisible();
  await expect(photo).toHaveAttribute("src", firstUrl!);
  await upload.setInputFiles(file);
  await expect(photo).not.toHaveAttribute("src", firstUrl!);
  const { client: other } = await authenticatedClient(process.env.E2E_SECOND_EMAIL!, process.env.E2E_PASSWORD!);
  const { data, error: readError } = await other.from("projects").select("cover_jpeg").eq("id", project!.id);
  expect(readError).toBeNull();
  expect(data).toEqual([]);
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(photo).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Add photo" })).toBeVisible();
  expect((await page.request.get(path + "/cover")).status()).toBe(404);
});
