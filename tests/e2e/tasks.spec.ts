import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { localDateInTimeZone, shiftIsoDate } from "../../lib/tasks";
import { signInAsOwner } from "./session";

function pickMidnightZonePair(now = new Date()) {
  const utcHour = now.getUTCHours();
  // Fixed-offset IANA zones ensure exact 1-day separation without DST drift or imminent rollover.
  const beforeZone = utcHour <= 9 ? "Pacific/Pago_Pago" : "Atlantic/South_Georgia";
  const afterZone = utcHour <= 9 ? "Africa/Maputo" : "Pacific/Kiritimati";
  const dayBefore = localDateInTimeZone(beforeZone, now);
  const dayAfter = localDateInTimeZone(afterZone, now);
  if (dayAfter !== shiftIsoDate(dayBefore, 1)) {
    throw new Error(`Expected adjacent calendar dates, got ${dayBefore} and ${dayAfter}.`);
  }
  return { beforeZone, afterZone, dayBefore, dayAfter };
}

test.afterEach(async () => {
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email: process.env.E2E_OWNER_EMAIL!,
    password: process.env.E2E_PASSWORD!,
  });
  expect(error).toBeNull();
  const ownerId = data.user!.id;
  for (const table of ["tasks", "notes", "projects", "workspace_preferences"] as const) {
    const { error: deleteError } = await client.from(table).delete().eq("owner_id", ownerId);
    expect(deleteError).toBeNull();
  }
});

test("manages standalone and note-linked tasks, Today across midnight and cross-context completion", async ({ page, browser, baseURL }, info) => {
  test.setTimeout(90_000);
  const capture = async (target: Page, name: string) => {
    expect(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await target.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled", fullPage: true });
  };

  const { beforeZone, afterZone, dayBefore, dayAfter } = pickMidnightZonePair();
  const dayOverdue = shiftIsoDate(dayBefore, -1);

  const secondContext = await browser.newContext({ baseURL, viewport: page.viewportSize()! });
  try {
    const other = await secondContext.newPage();
    await signInAsOwner(page);
    await signInAsOwner(other);

    // 1. Configure the saved time zone before local midnight and verify empty Today.
    await page.goto("/today");
    await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
    await expect(page.getByText("No tasks due today.", { exact: true })).toBeVisible();
    await page.locator("summary", { hasText: "Time zone:" }).click();
    await page.getByLabel("Saved time zone").selectOption(beforeZone);
    await page.getByRole("button", { name: "Save time zone" }).click();
    await expect(page.getByText(`Time zone saved (${beforeZone}).`)).toBeVisible();
    await page.locator("summary", { hasText: "Time zone:" }).click();
    await capture(page, "01-today-empty");

    // 2. Create notes in both contexts (Inbox note + RC boat project note).
    await page.getByRole("link", { name: "New note", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill("Weekend groceries");
    await page.getByLabel("Note text", { exact: true }).fill("Coffee beans, oat milk, and dish soap.");
    await page.getByRole("button", { name: "Create note" }).click();
    await expect(page).toHaveURL(/\/notes\/[\da-f-]+$/);

    await other.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Projects" }).click();
    await other.getByLabel("Project name").fill("RC boat");
    await other.getByRole("button", { name: "Create project" }).click();
    await expect(other).toHaveURL(/\/projects\/[\da-f-]+$/);
    const projectUrl = other.url();

    await other.getByRole("link", { name: "New project note" }).click();
    await other.getByLabel("Title", { exact: true }).fill("Pond hatch trial");
    await other.getByLabel("Note text", { exact: true }).fill("Inspect gasket compression after 10-minute run.");
    await other.getByRole("button", { name: "Create note" }).click();
    await expect(other).toHaveURL(/\/notes\/[\da-f-]+$/);
    const boatNoteUrl = other.url();

    // 3. Add a note-linked task directly from the note detail view.
    await other.getByLabel("Task title").fill("Replace hatch gasket");
    await other.getByLabel("Due date").fill(dayBefore);
    await other.getByRole("button", { name: "Add linked task" }).click();
    await expect(other.getByText("Replace hatch gasket", { exact: true })).toBeVisible();
    await capture(other, "02-note-linked-tasks");

    // 4. Create standalone undated, due-today, overdue, and upcoming tasks (no note, no project).
    await page.goto("/today");
    const newTaskForm = page.locator("form").filter({ has: page.getByRole("heading", { name: "New task" }) });

    await newTaskForm.getByLabel("Task title").fill("Organize spare propellers");
    await newTaskForm.getByRole("button", { name: "Create task" }).click();
    await expect(page.getByText(/1 undated/)).toBeVisible();

    await newTaskForm.getByLabel("Task title").fill("Buy marine grease");
    await newTaskForm.getByLabel("Due date").fill(dayBefore);
    await newTaskForm.getByRole("button", { name: "Create task" }).click();
    await expect(page.getByText("Buy marine grease", { exact: true })).toBeVisible();

    await newTaskForm.getByLabel("Task title").fill("Tighten rudder linkage");
    await newTaskForm.getByLabel("Due date").fill(dayOverdue);
    await newTaskForm.getByRole("button", { name: "Create task" }).click();
    await expect(page.getByText("Tighten rudder linkage", { exact: true })).toBeVisible();

    await newTaskForm.getByLabel("Task title").fill("Charge LiPo packs");
    await newTaskForm.getByLabel("Due date").fill(dayAfter);
    await newTaskForm.getByRole("button", { name: "Create task" }).click();
    await expect(page.getByText(/1 upcoming/)).toBeVisible();

    // 5. Inspect the full task list (/tasks), link an existing task to a note, and clear a due date.
    await page.goto("/tasks");
    await expect(page.getByRole("heading", { name: "Tasks", exact: true })).toBeVisible();
    const openSection = page.getByRole("region", { name: "Open tasks" });
    await expect(openSection.locator("li")).toHaveCount(5);
    await capture(page, "03-all-tasks");

    await page.getByRole("button", { name: "Edit Organize spare propellers" }).click();
    const editPropellers = openSection.locator("li").filter({ hasText: "Organize spare propellers" });
    await editPropellers.getByLabel("Due date").fill(dayBefore);
    await editPropellers.getByLabel("Linked note").selectOption({ label: "Weekend groceries" });
    await editPropellers.getByRole("button", { name: "Save task" }).click();
    await expect(editPropellers.getByRole("link", { name: "Note: Weekend groceries" })).toBeVisible();

    await page.getByRole("button", { name: "Edit Buy marine grease" }).click();
    const editGrease = openSection.locator("li").filter({ hasText: "Buy marine grease" });
    await editGrease.getByRole("button", { name: "Clear due date" }).click();
    await expect(editGrease.getByText("Undated", { exact: true })).toBeVisible();

    // 6. Verify Today before local midnight: overdue first, undated and upcoming excluded.
    await page.goto("/today");
    const todayItems = page.locator("main ul > li");
    await expect(todayItems).toHaveCount(3);
    await expect(todayItems.nth(0)).toContainText("Tighten rudder linkage");
    await expect(todayItems.nth(0)).toContainText("Overdue");
    await expect(todayItems.nth(1)).toContainText("Replace hatch gasket");
    await expect(todayItems.nth(1)).toContainText("Due today");
    await expect(todayItems.nth(1)).toContainText("RC boat");
    await expect(todayItems.nth(1)).toContainText("Note: Pond hatch trial");
    await expect(todayItems.nth(2)).toContainText("Organize spare propellers");
    await expect(todayItems.nth(2)).toContainText("Due today");
    await expect(todayItems.nth(2)).toContainText("Note: Weekend groceries");
    await expect(page.locator("main ul")).not.toContainText("Buy marine grease");
    await expect(page.locator("main ul")).not.toContainText("Charge LiPo packs");
    await capture(page, "04-today-before-midnight");

    // Check Home surfaces the top overdue Today task while preserving recent notes.
    await page.goto("/");
    await expect(page.getByText("Tighten rudder linkage", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Recent notes" })).toBeVisible();
    await capture(page, "05-home-with-today");

    // Check project detail shows project tasks alongside project notes.
    await page.goto(projectUrl);
    await expect(page.getByRole("heading", { name: "Project tasks" })).toBeVisible();
    await expect(page.getByText("Replace hatch gasket", { exact: true })).toBeVisible();
    await capture(page, "06-project-with-tasks");

    // 7. Cross local midnight into the next calendar day and verify overdue ordering & new Today inclusion.
    await page.goto("/today");
    await page.locator("summary", { hasText: "Time zone:" }).click();
    await page.getByLabel("Saved time zone").selectOption(afterZone);
    await page.getByRole("button", { name: "Save time zone" }).click();
    await expect(page.getByText(`Time zone saved (${afterZone}).`)).toBeVisible();
    await page.locator("summary", { hasText: "Time zone:" }).click();

    await expect(todayItems).toHaveCount(4);
    await expect(todayItems.nth(0)).toContainText("Tighten rudder linkage");
    await expect(todayItems.nth(0)).toContainText("Overdue");
    await expect(todayItems.nth(1)).toContainText("Replace hatch gasket");
    await expect(todayItems.nth(1)).toContainText("Overdue");
    await expect(todayItems.nth(2)).toContainText("Organize spare propellers");
    await expect(todayItems.nth(2)).toContainText("Overdue");
    await expect(todayItems.nth(3)).toContainText("Charge LiPo packs");
    await expect(todayItems.nth(3)).toContainText("Due today");
    await expect(page.locator("main ul")).not.toContainText("Buy marine grease");
    await capture(page, "07-today-after-midnight");

    // 8. Complete the note-linked task in the second browser context and verify it appears in the first after refresh.
    await other.goto(boatNoteUrl);
    await other.getByRole("button", { name: "Complete Replace hatch gasket" }).click();
    await expect(other.getByRole("button", { name: "Reopen Replace hatch gasket" })).toBeVisible();

    // Browser 1 still shows 4 items before reload, then updates to 3 items after reload.
    await expect(todayItems).toHaveCount(4);
    await page.reload();
    await expect(todayItems).toHaveCount(3);
    await expect(page.locator("main ul")).not.toContainText("Replace hatch gasket");
    await expect(page.getByText(/1 completed/)).toBeVisible();

    await page.goto("/tasks");
    const completedSection = page.getByRole("region", { name: "Completed" });
    await expect(completedSection.getByText("Replace hatch gasket", { exact: true })).toBeVisible();
    await capture(page, "08-completed-after-refresh");

    // 9. Reopen the completed task and verify it returns to Today.
    await completedSection.getByRole("button", { name: "Reopen Replace hatch gasket" }).click();
    await expect(page.getByRole("region", { name: "Completed" })).toHaveCount(0);
    await page.goto("/today");
    await expect(todayItems).toHaveCount(4);
    await expect(page.locator("main ul")).toContainText("Replace hatch gasket");

    await page.goto("/tasks");
    await other.goto("/tasks");
    const original = "Charge LiPo packs";
    const local = "Charge both packs";
    const remote = "Charge spare pack";
    const row = page.locator("li").filter({ has: page.getByRole("button", { name: /^Edit Charge/ }) });
    await row.getByRole("button", { name: `Edit ${original}` }).click();
    await row.getByLabel("Task title").fill(local);
    const otherRow = other.locator("li").filter({ hasText: original });
    await otherRow.getByRole("button", { name: `Edit ${original}` }).click();
    await otherRow.getByLabel("Task title").fill(remote);
    await otherRow.getByRole("button", { name: "Save task" }).click();
    await expect(other.getByText(remote, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Complete Buy marine grease" }).click();
    await expect(row.getByText(remote, { exact: true })).toBeVisible();
    await expect(row.getByLabel("Task title")).toHaveValue(local);
    await row.getByRole("button", { name: "Save task" }).click();
    await expect(row.getByRole("alert")).toContainText(remote);
    await capture(page, "09-preserved-draft");
    await row.getByRole("button", { name: "Save edit as new task" }).click();
    await expect(page.getByText(local + " (copy)", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText(remote, { exact: true })).toBeVisible();
    await expect(page.getByText(local + " (copy)", { exact: true })).toBeVisible();
  } finally {
    await secondContext.close();
  }
});
