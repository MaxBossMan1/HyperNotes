import { expect, test } from "@playwright/test";
import { signInAsOwner, submitSignIn } from "./session";

const privateRoutes = ["/", "/inbox", "/today", "/tasks", "/projects", "/archive", "/search", "/notes/new",
  "/notes/20000000-0000-4000-8000-000000000001", "/projects/20000000-0000-4000-8000-000000000001"];

test("serves installable PWA manifest and icons to a signed-out browser without a service worker", async ({ page, request }) => {
  const manifestRes = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
  expect(manifestRes.status()).toBe(200);
  expect(manifestRes.headers()["content-type"]).toContain("application/manifest+json");
  const manifest = await manifestRes.json();
  expect(manifest).toMatchObject({
    name: "HyperNotes",
    short_name: "HyperNotes",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#16171a",
    theme_color: "#16171a",
  });
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" }),
      expect.objectContaining({ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }),
      expect.objectContaining({ src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" }),
    ]),
  );

  for (const iconPath of [
    ...manifest.icons.map((icon: { src: string }) => icon.src),
    "/icons/apple-touch-icon.png",
  ]) {
    const iconRes = await request.get(iconPath, { maxRedirects: 0 });
    expect(iconRes.status()).toBe(200);
    expect(iconRes.headers()["content-type"]).toContain("image/png");
    const bytes = await iconRes.body();
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  }

  const startRes = await page.goto(manifest.start_url);
  expect(startRes?.headers()["cache-control"]).toContain("no-store");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#16171a");

  const swCount = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return 0;
    return (await navigator.serviceWorker.getRegistrations()).length;
  });
  expect(swCount).toBe(0);
});

test("protects every workspace route and renders sign-in", async ({ page }, testInfo) => {
  for (const route of privateRoutes) {
    const response = await page.goto(route);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
  }

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByRole("link", { name: /sign up/i })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("Sign-in.png"), animations: "disabled" });

  await submitSignIn(page, process.env.E2E_OWNER_EMAIL!, "Incorrect-password");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Unable to sign in");
  await page.getByLabel("Email", { exact: true }).clear();
  await page.getByLabel("Password", { exact: true }).clear();
  await page.screenshot({ path: testInfo.outputPath("Sign-in-error.png"), animations: "disabled" });
});

test("rejects valid credentials for a non-owner Auth user", async ({ page, context }) => {
  await page.goto("/sign-in");
  await submitSignIn(page, process.env.E2E_SECOND_EMAIL!, process.env.E2E_PASSWORD!);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Unable to sign in");
  expect((await context.cookies()).some(({ name }) => name.startsWith("sb-"))).toBe(false);
  await page.goto("/inbox");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("owner session survives reload and sign-out clears access", async ({ page, context, browser }) => {
  await signInAsOwner(page);
  const sessionCookies = (await context.cookies()).filter(({ name }) => name.startsWith("sb-"));
  expect(sessionCookies.length).toBeGreaterThan(0);
  expect(sessionCookies.every(({ httpOnly, sameSite }) => httpOnly && sameSite === "Lax")).toBe(true);

  const response = await page.goto("/projects");
  expect(response?.headers()["cache-control"]).toContain("no-store");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();

  const separateContext = await browser.newContext();
  try {
    const separatePage = await separateContext.newPage();
    await separatePage.goto(new URL("/projects", page.url()).href);
    await expect(separatePage).toHaveURL(/\/sign-in$/);
  } finally {
    await separateContext.close();
  }

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect((await context.cookies()).filter(({ name }) => name.startsWith("sb-"))).toHaveLength(0);

  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  for (const route of privateRoutes) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});
