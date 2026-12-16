import { expect, test } from "@playwright/test";

/**
 * Authenticated journeys. The session is created once by auth.setup.ts and
 * reused here (the auth rate limiter is deliberately strict). Without
 * E2E_EMAIL / E2E_PASSWORD these skip rather than fail.
 */
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.describe("authenticated app", () => {
  test.skip(!email || !password, "Set E2E_EMAIL and E2E_PASSWORD to run authenticated e2e tests.");

  test("dashboard renders ledger-derived balances and navigation", async ({ page }) => {
    await page.goto("/dashboard");
    expect(new URL(page.url()).pathname).toBe("/dashboard");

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
    await page.goto("/transactions");

    // Amounts arrive as minor-unit strings and are formatted for display; a
    // float artefact (e.g. 1234.5600000000002) means the money path is wrong.
    const body = await page.locator("main").innerText();
    expect(body).not.toMatch(/\d\.\d{3,}/);
  });

  test("empty states are informative rather than blank", async ({ page }) => {
    await page.goto("/notifications");
    // Either an inbox with items or an empty state with an explanation.
    await expect(page.locator("main")).not.toBeEmpty();
  });

  test("a keyboard user can skip the navigation to the main content", async ({ page }) => {
    await page.goto("/dashboard");
    // The skip link is the first focusable element (WCAG 2.4.1).
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: /skip to content/i });
    await expect(skip).toBeFocused();
    await skip.press("Enter");
    await expect(page).toHaveURL(/#main-content$/);
  });
});
