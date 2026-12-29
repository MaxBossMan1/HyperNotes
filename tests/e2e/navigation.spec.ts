import { expect, test } from "@playwright/test";
import { signInAsOwner } from "./session";

const destinations = [
  { label: "Inbox", href: "/inbox", empty: "No notes in your inbox." },
  { label: "Today", href: "/today", empty: "No tasks due today." },
  { label: "Projects", href: "/projects", empty: "No projects yet." },
];

const mobileNavTargets = [
  { label: "Inbox", href: "/inbox", heading: "Inbox" },
  { label: "Capture", href: "/notes/new", heading: "New note" },
  { label: "Today", href: "/today", heading: "Today" },
  { label: "Projects", href: "/projects", heading: "Projects" },
];

const desktopNavTargets = [
  { label: "Inbox", href: "/inbox", heading: "Inbox" },
  { label: "Today", href: "/today", heading: "Today" },
  { label: "Projects", href: "/projects", heading: "Projects" },
  { label: "Search", href: "/search", heading: "Search notes" },
];

test("navigates from Home by keyboard at the configured width", async ({ page }) => {
  await signInAsOwner(page);
  await page.reload();
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const isMobile = (page.viewportSize()?.width ?? 1440) < 768;
  const targets = isMobile ? mobileNavTargets : desktopNavTargets;
  const noHorizontalScroll = () => page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );

  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  expect(await noHorizontalScroll()).toBe(true);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();

  for (const { label, href, heading } of targets) {
    const home = nav.getByRole("link", { name: "Home", exact: true });
    await home.focus();
    for (const target of targets) {
      await page.keyboard.press("Tab");
      if (target.label === label) break;
    }
    const link = nav.getByRole("link", { name: label, exact: true });
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(href + "$"));
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expect(link).toHaveAttribute("aria-current", "page");
    expect(await noHorizontalScroll()).toBe(true);
    await home.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  }
});

test("shows the expected content for the server mode", async ({ page }, testInfo) => {
  const capture = (name: string) => page.screenshot({
    path: testInfo.outputPath(name + ".png"),
    animations: "disabled",
  });
  const development = process.env.E2E_MODE === "development";
  const examples = ["Shopping list", "Check the boat hatch seal", "RC boat"];

  await signInAsOwner(page);
  for (const [index, destination] of destinations.entries()) {
    await expect(page.getByText(development ? examples[index] : destination.empty, { exact: true })).toBeVisible();
  }
  await expect(page.getByText("Synthetic example", { exact: true })).toHaveCount(development ? 3 : 0);

  await capture("Home");
  for (const [index, destination] of destinations.entries()) {
    await page.goto(destination.href);
    await expect(page.getByText(development ? examples[index] : destination.empty, { exact: true })).toBeVisible();
    await expect(page.getByText("Synthetic example", { exact: true })).toHaveCount(development ? 1 : 0);
    await capture(destination.label);
    if (!development) {
      for (const example of examples) {
        await expect(page.getByText(example, { exact: true })).toHaveCount(0);
      }
    }
  }
});
