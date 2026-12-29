import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signInAsOwner } from "./session";

test.afterEach(async () => {
  // The runner provisions one disposable owner for both viewports.
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email: process.env.E2E_OWNER_EMAIL!, password: process.env.E2E_PASSWORD!,
  });
  expect(error).toBeNull();
  const { error: notesError } = await client.from("notes").delete().eq("owner_id", data.user!.id);
  expect(notesError).toBeNull();
  const { error: projectsError } = await client.from("projects").delete().eq("owner_id", data.user!.id);
  expect(projectsError).toBeNull();
});

test("captures, retrieves, archives, restores and recovers a stale edit", async ({ page, browser, baseURL }, info) => {
  test.setTimeout(60_000);
  const capture = async (page: Page, name: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled", fullPage: true });
  };
  const another = await browser.newContext({ baseURL, viewport: page.viewportSize()! });
  try {
    const other = await another.newPage();
    await signInAsOwner(page);
    await signInAsOwner(other);

    await page.getByRole("link", { name: "New note", exact: true }).click();
    await expect(page.getByRole("heading", { name: "New note" })).toBeVisible();
    await capture(page, "01-new-note");
    await page.getByLabel("Title", { exact: true }).fill("Shopping list");
    await page.getByLabel("Note text", { exact: true }).fill("Oat milk, tomatoes, and a lemon.");
    await expect(page.getByRole("combobox", { name: "Project", exact: true })).toHaveValue("");
    await page.getByRole("button", { name: "Create note" }).click();
    await expect(page).toHaveURL(/\/notes\/[\da-f-]+$/);
    const shoppingUrl = page.url();

    await other.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Projects" }).click();
    await other.getByLabel("Project name").fill("RC boat");
    await other.getByRole("button", { name: "Create project" }).click();
    await expect(other).toHaveURL(/\/projects\/[\da-f-]+$/);
    const projectUrl = other.url();

    await other.getByRole("link", { name: "New note", exact: true }).click();
    await other.getByLabel("Title", { exact: true }).fill("Boat hatch test");
    await other.getByLabel("Note text").fill("Retest the hatch seal at the pond.");
    await other.getByRole("button", { name: "Add paragraph" }).click();
    await other.getByLabel("Paragraph 2").fill("Bring the spare gasket and a towel.");
    await other.getByRole("button", { name: "Create note" }).click();
    await expect(other).toHaveURL(/\/notes\/[\da-f-]+$/);
    const boatUrl = other.url();
    await other.getByRole("combobox", { name: "Project", exact: true }).selectOption({ label: "RC boat" });
    await other.getByRole("button", { name: "Save changes" }).click();
    await expect(other.getByRole("status")).toHaveText("Note saved.");
    await other.reload();
    await expect(other.getByRole("combobox", { name: "Project", exact: true })).toHaveValue(projectUrl.split("/").at(-1)!);
    await expect(other.getByLabel("Paragraph 2")).toHaveValue("Bring the spare gasket and a towel.");
    await capture(other, "02-edit-note");

    await page.reload();
    await expect(page.getByRole("combobox", { name: "Project", exact: true })).toHaveValue("");
    await page.getByRole("link", { name: "Inbox", exact: true }).first().click();
    await expect(page.getByRole("link", { name: /Shopping list/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Boat hatch test/ })).toHaveCount(0);
    await capture(page, "03-inbox");

    await page.goto("/projects");
    await capture(page, "04-projects");
    await page.getByRole("link", { name: /RC boat/ }).click();
    await expect(page).toHaveURL(projectUrl);
    await expect(page.getByRole("link", { name: /Boat hatch test/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Shopping list/ })).toHaveCount(0);
    await capture(page, "05-project-detail");

    await page.getByRole("link", { name: "Search", exact: true }).click();
    const search = page.getByRole("button", { name: "Search", exact: true });
    const terms = page.getByRole("searchbox", { name: "Search" });
    await terms.fill("GASKET");
    await search.click();
    await expect(page.getByRole("link", { name: /Boat hatch test/ })).toBeVisible();
    await capture(page, "06-search-results");
    await terms.fill("shopping");
    await page.getByRole("combobox", { name: "Project", exact: true }).selectOption({ label: "RC boat" });
    await search.click();
    await expect(page.getByText("No notes match your search.")).toBeVisible();
    await capture(page, "07-search-no-match");
    await page.getByRole("combobox", { name: "Project", exact: true }).selectOption("");
    await search.click();
    await expect(page.getByRole("link", { name: /Shopping list/ })).toBeVisible();

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Recent notes" })).toBeVisible();
    await capture(page, "08-home");

    await page.goto(shoppingUrl);
    await page.getByRole("button", { name: "Archive note" }).click();
    await expect(page.getByRole("status")).toHaveText("Note archived.");
    await capture(page, "09-archived-note");
    await page.goto("/search?q=shopping");
    await expect(page.getByText("No notes match your search.")).toBeVisible();
    await page.getByRole("link", { name: "Archive", exact: true }).click();
    await expect(page.getByRole("link", { name: /Shopping list/ })).toBeVisible();
    await capture(page, "10-archive");
    await page.getByRole("link", { name: /Shopping list/ }).click();
    await page.getByRole("button", { name: "Restore note" }).click();
    await expect(page.getByRole("status")).toHaveText("Note restored.");
    await page.goto("/inbox");
    await expect(page.getByRole("link", { name: /Shopping list/ })).toBeVisible();

    await page.goto(boatUrl);
    await other.goto(boatUrl);
    await page.getByLabel("Paragraph 1").fill("Desktop edit: check the foam seal.");
    await other.getByLabel("Paragraph 1").fill("Second browser edit: measure the hatch opening.");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status")).toHaveText("Note saved.");
    await other.getByRole("button", { name: "Save changes" }).click();
    await expect(other.getByRole("main").getByRole("alert")).toContainText("A newer version was saved");
    await expect(other.getByLabel("Paragraph 1")).toHaveValue("Second browser edit: measure the hatch opening.");
    await other.getByText("Inspect saved version", { exact: true }).click();
    await expect(other.getByText("Desktop edit: check the foam seal.", { exact: true })).toBeVisible();
    await capture(other, "11-stale-save");
    await other.getByRole("button", { name: "Save draft as copy" }).click();
    await expect(other.getByLabel("Title", { exact: true })).toHaveValue("Boat hatch test (copy)");
    expect(other.url()).not.toBe(boatUrl);
    await other.reload();
    await expect(other.getByLabel("Paragraph 1")).toHaveValue("Second browser edit: measure the hatch opening.");
    await page.reload();
    await expect(page.getByLabel("Paragraph 1")).toHaveValue("Desktop edit: check the foam seal.");
    await capture(other, "12-recovered-copy");
  } finally {
    await another.close();
  }
});
