import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Automated accessibility audit (WCAG 2.2 A/AA tags) on the pages that do not
 * require a session. This is a floor, not a substitute for a manual audit with
 * a screen reader, but it catches the mechanical failures (missing labels,
 * colour contrast, landmark structure, heading order).
 */
const publicPages = ["/", "/login", "/register", "/forgot-password"];

for (const path of publicPages) {
  test(`${path} has no automatically detectable WCAG 2.2 A/AA violations`, async ({ page }) => {
    await page.goto(path);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    expect(
      results.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.map((node) => node.target),
      })),
    ).toEqual([]);
  });
}

/**
 * Authenticated screens need a real account. Set E2E_EMAIL / E2E_PASSWORD to
 * run them; without credentials they skip rather than giving false confidence.
 */
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const authenticatedPages = [
  "/dashboard",
  "/transactions",
  "/destinations",
  "/rules",
  "/splits",
  "/notifications",
  "/settings",
  "/onboarding",
];

test.describe("authenticated pages", () => {
  // The chromium project reuses the session saved by auth.setup.ts.
  test.skip(!email || !password, "Set E2E_EMAIL and E2E_PASSWORD to audit authenticated pages.");

  for (const path of authenticatedPages) {
    test(`${path} has no automatically detectable WCAG 2.2 A/AA violations`, async ({ page }) => {
      await page.goto(path);
      // A redirect to /login means the session was not restored; fail loudly
      // rather than auditing a login page and reporting false confidence.
      expect(new URL(page.url()).pathname).toBe(path);

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();

      expect(
        results.violations.map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          nodes: violation.nodes.map((node) => node.target),
        })),
      ).toEqual([]);
    });
  }
});
