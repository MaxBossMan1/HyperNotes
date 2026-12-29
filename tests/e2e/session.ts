import { expect, type Page } from "@playwright/test";

export async function submitSignIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

export async function signInAsOwner(page: Page) {
  await page.goto("/sign-in");
  await submitSignIn(page, process.env.E2E_OWNER_EMAIL!, process.env.E2E_PASSWORD!);
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
}
