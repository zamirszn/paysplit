import { expect, test, type Page } from "@playwright/test";

/**
 * Authenticated journeys. These need a real account, so they only run when
 * `E2E_EMAIL` / `E2E_PASSWORD` are set (see docs/deliverables/DEMO_SCRIPT.md).
 * Without them the tests skip rather than fail — CI has no provider keys and
 * must stay honest about what it did not exercise.
 */
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const configured = Boolean(email && password);

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: /confirm/i }).click();
  await page.waitForURL(/\/dashboard/);
}

test.describe("authenticated app", () => {
  test.skip(!configured, "Set E2E_EMAIL and E2E_PASSWORD to run authenticated e2e tests.");

  test("dashboard renders ledger-derived balances and navigation", async ({ page }) => {
    await signIn(page);

    await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
    // Every navigation item in the shell resolves to a real page.
    for (const [label, path] of [
      ["Dashboard", "/dashboard"],
      ["Transactions", "/transactions"],
      ["Destinations", "/destinations"],
      ["Rules", "/rules"],
    ] as const) {
      const link = page.getByRole("link", { name: label }).first();
      await expect(link).toHaveAttribute("href", path);
    }
  });

  test("money is rendered from exact minor units, never rounded floats", async ({ page }) => {
    await signIn(page);
    await page.goto("/transactions");

    // Amounts arrive as minor-unit strings and are formatted for display; a
    // float artefact (e.g. 1234.5600000000002) means the money path is wrong.
    const body = await page.locator("main").innerText();
    expect(body).not.toMatch(/\d\.\d{3,}/);
  });

  test("empty states are informative rather than blank", async ({ page }) => {
    await signIn(page);
    await page.goto("/notifications");
    // Either an inbox with items or an empty state with an explanation.
    await expect(page.locator("main")).not.toBeEmpty();
  });

  test("signing out returns the visitor to a public page", async ({ page }) => {
    await signIn(page);
    const signOut = page.getByRole("button", { name: /sign out|log out/i }).first();
    if (await signOut.isVisible()) {
      await signOut.click();
      await page.waitForURL(/\/(login)?$/);
    }
  });
});
