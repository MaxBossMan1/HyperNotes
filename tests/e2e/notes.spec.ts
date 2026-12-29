import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signInAsOwner } from "./session";

async function ownerSupabaseClient() {
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email: process.env.E2E_OWNER_EMAIL!,
    password: process.env.E2E_PASSWORD!,
  });
  expect(error).toBeNull();
  return { client, ownerId: data.user!.id };
}

test.afterEach(async () => {
  // The runner provisions one disposable owner for both viewports.
  const { client, ownerId } = await ownerSupabaseClient();
  const { error: notesError } = await client.from("notes").delete().eq("owner_id", ownerId);
  expect(notesError).toBeNull();
  const { error: projectsError } = await client.from("projects").delete().eq("owner_id", ownerId);
  expect(projectsError).toBeNull();
});

test("captures, retrieves, archives, restores and recovers a stale edit", async ({ page, browser, baseURL }, info) => {
  test.setTimeout(60_000);
  const capture = async (target: Page, name: string) => {
    expect(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await target.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled", fullPage: true });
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

test("supports mixed blocks, Markdown shortcuts, undo, touch controls, paste safety and legacy version-1 notes", async ({ page, browser, baseURL }, info) => {
  test.setTimeout(90_000);
  const viewport = page.viewportSize()!;
  const captureFull = async (target: Page, name: string) => {
    expect(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await target.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled", fullPage: true });
  };
  const captureViewport = async (target: Page, name: string) => {
    expect(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await target.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled", fullPage: false });
  };

  const { client } = await ownerSupabaseClient();

  // 1. Seed a legacy version-1 paragraph note and an unsupported future-version note directly in Postgres.
  const legacyNoteId = randomUUID();
  const legacyBlock1 = randomUUID();
  const legacyBlock2 = randomUUID();
  const { error: legacyInsertError } = await client.from("notes").insert({
    id: legacyNoteId,
    title: "Legacy pond capture",
    document: {
      version: 1,
      blocks: [
        {
          id: legacyBlock1,
          type: "paragraph",
          text: "First pond run showed minor weeping along the forward hatch corner.",
        },
        {
          id: legacyBlock2,
          type: "paragraph",
          text: "Preserve this original version-1 paragraph when adding structured blocks.",
        },
      ],
    },
    search_text:
      "First pond run showed minor weeping along the forward hatch corner.\n\nPreserve this original version-1 paragraph when adding structured blocks.",
  });
  expect(legacyInsertError).toBeNull();

  const futureNoteId = randomUUID();
  const { error: futureInsertError } = await client.from("notes").insert({
    id: futureNoteId,
    title: "Future format fixture",
    document: {
      version: 99,
      blocks: [{ id: randomUUID(), type: "telemetry_stream", channel: 1 }],
    },
    search_text: "",
  });
  expect(futureInsertError).toBeNull();

  const touchContext = await browser.newContext({
    baseURL,
    viewport,
    hasTouch: true,
  });

  try {
    const editorPage = await touchContext.newPage();
    await signInAsOwner(editorPage);

    // Unsupported future format fails closed without discarding stored data.
    await editorPage.goto(`/notes/${futureNoteId}`);
    await expect(
      editorPage.getByText("This note uses a document format this editor cannot open.", { exact: true }),
    ).toBeVisible();
    const { data: untouchedFuture } = await client.from("notes").select("document").eq("id", futureNoteId).single();
    expect(untouchedFuture?.document).toMatchObject({ version: 99 });

    // Legacy version-1 note opens cleanly, preserves manual paragraph IDs and saves extended blocks.
    await editorPage.goto(`/notes/${legacyNoteId}`);
    await expect(editorPage.getByLabel("Paragraph 1")).toHaveValue(
      "First pond run showed minor weeping along the forward hatch corner.",
    );
    await expect(editorPage.getByLabel("Paragraph 2")).toHaveValue(
      "Preserve this original version-1 paragraph when adding structured blocks.",
    );
    await editorPage.getByRole("button", { name: "Add checkbox" }).tap();
    await editorPage.getByLabel("Checkbox item 3").fill("Order 42 mm EPDM replacement seal cord");
    await editorPage.getByLabel("Checkbox 3 completed").tap();
    await expect(editorPage.getByLabel("Checkbox 3 completed")).toBeChecked();
    await editorPage.getByRole("button", { name: "Save changes" }).click();
    await expect(editorPage.getByRole("status")).toHaveText("Note saved.");
    await editorPage.reload();
    await expect(editorPage.getByLabel("Paragraph 1")).toHaveValue(
      "First pond run showed minor weeping along the forward hatch corner.",
    );
    await expect(editorPage.getByLabel("Paragraph 2")).toHaveValue(
      "Preserve this original version-1 paragraph when adding structured blocks.",
    );
    await expect(editorPage.getByLabel("Checkbox item 3")).toHaveValue("Order 42 mm EPDM replacement seal cord");
    await expect(editorPage.getByLabel("Checkbox 3 completed")).toBeChecked();

    const { data: upgradedLegacy } = await client.from("notes").select("document").eq("id", legacyNoteId).single();
    expect(upgradedLegacy?.document).toMatchObject({
      version: 2,
      blocks: [
        { id: legacyBlock1, type: "paragraph" },
        { id: legacyBlock2, type: "paragraph" },
        { type: "checkbox", checked: true, text: "Order 42 mm EPDM replacement seal cord" },
      ],
    });
    await captureFull(editorPage, "13-legacy-paragraph-upgraded");

    // 2. Build a mixed-block note exercising Markdown shortcuts, keyboard undo/redo, touch controls and paste safety.
    await editorPage.goto("/notes/new");
    await editorPage.getByLabel("Title", { exact: true }).fill("RC boat pond trial & seal checklist");

    // Test Markdown shortcut + keyboard undo/redo on Block 1.
    const firstBlock = editorPage.getByLabel("Note text");
    await firstBlock.click();
    await firstBlock.pressSequentially("### ");
    await expect(editorPage.getByLabel("Heading 1 (H3)")).toHaveValue("");
    await editorPage.keyboard.press("ControlOrMeta+z");
    await expect(editorPage.getByLabel("Note text")).toHaveValue("### ");
    await editorPage.keyboard.press("ControlOrMeta+Shift+z");
    await expect(editorPage.getByLabel("Heading 1 (H3)")).toHaveValue("");
    await editorPage.keyboard.press("ControlOrMeta+z");
    await editorPage.keyboard.press("ControlOrMeta+z");
    await expect(editorPage.getByLabel("Note text")).toHaveValue("");

    // Block 1: H1 via `# ` shortcut + Enter to create Paragraph 2.
    await editorPage.getByLabel("Note text").pressSequentially(
      "# Pre-launch hull inspection and gasket fit check across choppy water",
    );
    await expect(editorPage.getByLabel("Heading 1 (H1)")).toHaveValue(
      "Pre-launch hull inspection and gasket fit check across choppy water",
    );
    await editorPage.keyboard.press("Enter");
    await editorPage.getByLabel("Paragraph 2").fill(
      "Confirm canopy latch tension, continuous silicone bead contact, and dry bilge sponge placement before launching from the downwind dock.",
    );

    // Block 3: H2 via `## ` shortcut + Enter, then Bullet list items 4 & 5 via `- ` shortcut.
    await editorPage.getByRole("button", { name: "Add paragraph" }).click();
    await editorPage.getByLabel("Paragraph 3").click();
    await editorPage.getByLabel("Paragraph 3").pressSequentially("## Tools and dockside spares");
    await expect(editorPage.getByLabel("Heading 3 (H2)")).toHaveValue("Tools and dockside spares");
    await editorPage.keyboard.press("Enter");
    await editorPage.getByLabel("Paragraph 4").pressSequentially(
      "- 2.5 mm hex driver and spare M3 stainless cap screws",
    );
    await expect(editorPage.getByLabel("Bullet item 4")).toHaveValue(
      "2.5 mm hex driver and spare M3 stainless cap screws",
    );
    await editorPage.keyboard.press("Enter");
    await editorPage.getByLabel("Bullet item 5").fill("Silicone grease tube and microfiber drying towel");

    // Block 6 & 7: Numbered list items via `1. ` shortcut + Enter.
    await editorPage.getByRole("button", { name: "Add paragraph" }).click();
    await editorPage.getByLabel("Paragraph 6").click();
    await editorPage.getByLabel("Paragraph 6").pressSequentially(
      "1. Power transmitter first and verify neutral failsafe throttle",
    );
    await expect(editorPage.getByLabel("Numbered item 6")).toHaveValue(
      "Power transmitter first and verify neutral failsafe throttle",
    );
    await editorPage.keyboard.press("Enter");
    await editorPage.getByLabel("Numbered item 7").fill(
      "Run two figure-eight passes before testing full-throttle trim",
    );

    // Block 8 & 9: Checkboxes via `- [x] ` (bullet->checkbox upgrade) and Enter.
    await editorPage.getByRole("button", { name: "Add paragraph" }).click();
    await editorPage.getByLabel("Paragraph 8").click();
    await editorPage.getByLabel("Paragraph 8").pressSequentially(
      "- [x] Bench-test bilge sensor and 4S LiPo low-voltage alarm",
    );
    await expect(editorPage.getByLabel("Checkbox item 8")).toHaveValue(
      "Bench-test bilge sensor and 4S LiPo low-voltage alarm",
    );
    await expect(editorPage.getByLabel("Checkbox 8 completed")).toBeChecked();
    await editorPage.keyboard.press("Enter");
    await editorPage.getByLabel("Checkbox item 9").fill(
      "Inspect hatch coaming immediately after 10-minute pond run",
    );
    await expect(editorPage.getByLabel("Checkbox 9 completed")).not.toBeChecked();

    // Block 10: 4-column Table via Markdown pipe row + Enter.
    await editorPage.getByRole("button", { name: "Add paragraph" }).click();
    await editorPage.getByLabel("Paragraph 10").fill(
      "| Component | Target spec | Bench reading | Field status |",
    );
    await editorPage.getByLabel("Paragraph 10").press("Enter");
    await expect(editorPage.getByLabel("Table 10 header 1")).toHaveValue("Component");
    await expect(editorPage.getByLabel("Table 10 header 4")).toHaveValue("Field status");

    await editorPage.getByLabel("Table 10 row 1 column 1").fill("Forward hatch seal");
    await editorPage.getByLabel("Table 10 row 1 column 2").fill("42 mm EPDM cord");
    await editorPage.getByLabel("Table 10 row 1 column 3").fill("0.4 mm crush");
    await editorPage.getByLabel("Table 10 row 1 column 4").fill("Dry on bench");

    // Touch controls: tap + Row, tap + Column then tap Undo, tap block Move up/down and checkbox toggle.
    await editorPage.getByRole("button", { name: "Add row to table 10" }).tap();
    await editorPage.getByLabel("Table 10 row 2 column 1").fill("Brushless motor mount");
    await editorPage.getByLabel("Table 10 row 2 column 2").fill("M3 medium threadlock");
    await editorPage.getByLabel("Table 10 row 2 column 3").fill("38 °C after 5 min");
    await editorPage.getByLabel("Table 10 row 2 column 4").fill("Ready for trial");

    await editorPage.getByRole("button", { name: "Add column to table 10" }).tap();
    await expect(editorPage.getByLabel("Table 10 header 5")).toBeVisible();
    await editorPage.getByRole("button", { name: "Undo" }).tap();
    await expect(editorPage.getByLabel("Table 10 header 5")).toHaveCount(0);

    // Touch reorder: move Checkbox 9 above Checkbox 8, verify swapped positions, then move back.
    await editorPage.getByRole("button", { name: "Move block 9 up" }).tap();
    await expect(editorPage.getByLabel("Checkbox item 8")).toHaveValue(
      "Inspect hatch coaming immediately after 10-minute pond run",
    );
    await expect(editorPage.getByLabel("Checkbox item 9")).toHaveValue(
      "Bench-test bilge sensor and 4S LiPo low-voltage alarm",
    );
    await editorPage.getByRole("button", { name: "Move block 8 down" }).tap();
    await expect(editorPage.getByLabel("Checkbox item 8")).toHaveValue(
      "Bench-test bilge sensor and 4S LiPo low-voltage alarm",
    );

    // Paste safety: dispatch clipboard paste with hostile text/html + NUL byte + structured Markdown text/plain.
    await editorPage.getByRole("button", { name: "Add paragraph" }).tap();
    await editorPage.getByLabel("Paragraph 11").focus();
    await editorPage.getByLabel("Paragraph 11").evaluate((textarea) => {
      const data = new DataTransfer();
      data.setData(
        "text/html",
        '<img src="x" onerror="window.__hnPasteXss = 1"><script>window.__hnPasteXss = 1</script>',
      );
      data.setData(
        "text/plain",
        "### Post-run washdown\n- [ ] Rinse rudder hardware and prop shaft\n- [x] Record cell voltages <img src=x onerror=alert(1)>\u0000",
      );
      textarea.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
    });

    expect(
      await editorPage.evaluate(() => (window as unknown as { __hnPasteXss?: number }).__hnPasteXss),
    ).toBeUndefined();
    await expect(editorPage.locator("form img, form script")).toHaveCount(0);
    await expect(editorPage.getByLabel("Heading 11 (H3)")).toHaveValue("Post-run washdown");
    await expect(editorPage.getByLabel("Checkbox item 12")).toHaveValue("Rinse rudder hardware and prop shaft");
    await expect(editorPage.getByLabel("Checkbox 12 completed")).not.toBeChecked();
    await expect(editorPage.getByLabel("Checkbox item 13")).toHaveValue(
      "Record cell voltages <img src=x onerror=alert(1)>",
    );
    await expect(editorPage.getByLabel("Checkbox 13 completed")).toBeChecked();

    // Verify single Ctrl+Z undoes the multi-block paste and Ctrl+Shift+Z redoes it.
    await editorPage.keyboard.press("ControlOrMeta+z");
    await expect(editorPage.getByLabel("Paragraph 11")).toHaveValue("");
    await expect(editorPage.getByLabel("Checkbox item 13")).toHaveCount(0);
    await editorPage.keyboard.press("ControlOrMeta+Shift+z");
    await expect(editorPage.getByLabel("Heading 11 (H3)")).toHaveValue("Post-run washdown");
    await expect(editorPage.getByLabel("Checkbox item 13")).toHaveValue(
      "Record cell voltages <img src=x onerror=alert(1)>",
    );

    // Save the mixed-block note and capture actual renders at the target viewport (1440x900 and 390x844).
    await editorPage.getByRole("button", { name: "Create note" }).click();
    await expect(editorPage).toHaveURL(/\/notes\/[\da-f-]+$/);

    await editorPage.evaluate(() => window.scrollTo(0, 0));
    await captureViewport(editorPage, "14-mixed-block-viewport-top");
    await editorPage.getByText("Table 10", { exact: true }).scrollIntoViewIfNeeded();
    await captureViewport(editorPage, "15-mixed-block-viewport-table");
    await editorPage.evaluate(() => window.scrollTo(0, 0));
    await captureFull(editorPage, "16-mixed-block-editor-full");

    if (viewport.width <= 390) {
      const tableScrollable = await editorPage.locator("[data-block-type='table'] .overflow-x-auto").evaluate(
        (el) => el.scrollWidth > el.clientWidth,
      );
      expect(tableScrollable).toBe(true);
    }

    // Reload and verify round-trip block order, heading levels, list items, checkbox states and table cells.
    await editorPage.reload();
    await expect(editorPage.getByLabel("Heading 1 (H1)")).toHaveValue(
      "Pre-launch hull inspection and gasket fit check across choppy water",
    );
    await expect(editorPage.getByLabel("Paragraph 2")).toHaveValue(
      "Confirm canopy latch tension, continuous silicone bead contact, and dry bilge sponge placement before launching from the downwind dock.",
    );
    await expect(editorPage.getByLabel("Heading 3 (H2)")).toHaveValue("Tools and dockside spares");
    await expect(editorPage.getByLabel("Bullet item 4")).toHaveValue(
      "2.5 mm hex driver and spare M3 stainless cap screws",
    );
    await expect(editorPage.getByLabel("Bullet item 5")).toHaveValue(
      "Silicone grease tube and microfiber drying towel",
    );
    await expect(editorPage.getByLabel("Numbered item 6")).toHaveValue(
      "Power transmitter first and verify neutral failsafe throttle",
    );
    await expect(editorPage.getByLabel("Numbered item 7")).toHaveValue(
      "Run two figure-eight passes before testing full-throttle trim",
    );
    await expect(editorPage.getByLabel("Checkbox item 8")).toHaveValue(
      "Bench-test bilge sensor and 4S LiPo low-voltage alarm",
    );
    await expect(editorPage.getByLabel("Checkbox 8 completed")).toBeChecked();
    await expect(editorPage.getByLabel("Checkbox item 9")).toHaveValue(
      "Inspect hatch coaming immediately after 10-minute pond run",
    );
    await expect(editorPage.getByLabel("Checkbox 9 completed")).not.toBeChecked();
    await expect(editorPage.getByLabel("Table 10 header 1")).toHaveValue("Component");
    await expect(editorPage.getByLabel("Table 10 row 1 column 2")).toHaveValue("42 mm EPDM cord");
    await expect(editorPage.getByLabel("Table 10 row 2 column 3")).toHaveValue("38 °C after 5 min");
    await expect(editorPage.getByLabel("Heading 11 (H3)")).toHaveValue("Post-run washdown");
    await expect(editorPage.getByLabel("Checkbox item 12")).toHaveValue("Rinse rudder hardware and prop shaft");
    await expect(editorPage.getByLabel("Checkbox 12 completed")).not.toBeChecked();
    await expect(editorPage.getByLabel("Checkbox item 13")).toHaveValue(
      "Record cell voltages <img src=x onerror=alert(1)>",
    );
    await expect(editorPage.getByLabel("Checkbox 13 completed")).toBeChecked();

    // Verify search indexes headings, checkboxes and table cells from the mixed-block note.
    await editorPage.getByRole("link", { name: "Search", exact: true }).click();
    await editorPage.getByRole("searchbox", { name: "Search" }).fill("threadlock");
    await editorPage.getByRole("button", { name: "Search", exact: true }).click();
    await expect(editorPage.getByRole("link", { name: /RC boat pond trial & seal checklist/ })).toBeVisible();
  } finally {
    await touchContext.close();
  }
});

test("preserves existing text when edits exceed document or table limits", async ({ page }, info) => {
  await signInAsOwner(page);
  await page.goto("/notes/new");
  await page.getByLabel("Title", { exact: true }).fill("Boundary checks");
  const pipeRow = "| A | B | C | D | E | F | G | H | Last cell |";
  await page.getByLabel("Note text", { exact: true }).fill(pipeRow);
  await page.getByLabel("Note text", { exact: true }).press("Enter");
  await expect(page.getByText(/Tables allow up to eight columns/)).toBeVisible();
  await expect(page.getByLabel("Note text", { exact: true })).toHaveValue(pipeRow);
  await page.screenshot({ path: info.outputPath("table-column-limit.png") });
  await page.getByRole("button", { name: "Add paragraph" }).click();
  const first = page.getByLabel("Paragraph 1", { exact: true });
  const second = page.getByLabel("Paragraph 2", { exact: true });
  const tail = "x".repeat(20000 - pipeRow.length - 1) + "Z";
  await second.fill(tail);
  await first.press("End");
  await first.press("Y");
  await expect(page.getByText(/Edit could not fit/)).toBeVisible();
  await expect(first).toHaveValue(pipeRow);
  await expect(second).toHaveValue(tail);
  await page.getByRole("button", { name: "Create note" }).click();
  await expect(page).toHaveURL(/\/notes\/[\da-f-]+$/);
  await page.reload();
  await expect(first).toHaveValue(pipeRow);
  await expect(second).toHaveValue(tail);
});
