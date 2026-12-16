import { expect, test as setup } from "@playwright/test";

/**
 * Runs once before the authenticated projects. Signs in with the credentials in
 * E2E_EMAIL / E2E_PASSWORD and saves the session for every later spec, so the
 * auth rate limiter sees a single login for the whole run.
 */
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const storageState = "test-results/.auth-state.json";

setup("authenticate", async ({ page }) => {
  if (!email || !password) {
    setup.skip(true, "Set E2E_EMAIL and E2E_PASSWORD to run authenticated specs.");
    return;
  }

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /confirm/i }).click();
  await page.waitForURL(/\/dashboard/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.context().storageState({ path: storageState });
});
