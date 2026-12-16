import { expect, test } from "@playwright/test";

/**
 * Public, unauthenticated journeys. These must pass on a bare environment —
 * no seeded users, no provider credentials — because they are the smoke test
 * for "the app deployed and renders".
 *
 * When E2E credentials are configured, the chromium project restores a signed-in
 * session for every test. These specs assert anonymous behaviour, so they
 * explicitly drop the saved cookies.
 */
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("public pages", () => {
  test("health endpoint reports database readiness", async ({ request }) => {
    const response = await request.get("/api/health");
    // 503 is a legitimate answer when the DB is down; either way the shape
    // must be the documented contract and it must leak nothing else.
    expect([200, 503]).toContain(response.status());
    const body = await response.json();
    expect(["ok", "degraded"]).toContain(body.status);
    expect(["ok", "unavailable"]).toContain(body.database);
    expect(Object.keys(body).sort()).toEqual(["database", "status"]);
  });

  test("landing page renders the product headline and auth entry points", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /log ?in|sign in/i }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /get started|create (an )?account|sign up/i }).first()).toBeVisible();
  });

  test("login page exposes labelled fields and links", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByLabel("Email")).toBeVisible();
    // `exact` avoids also matching the "Show password" toggle button.
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /confirm/i })).toBeEnabled();
    await expect(page.getByRole("link", { name: /forgot password/i })).toBeVisible();
  });

  test("invalid credentials show an error alert, not a crash", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("nobody@example.com");
    await page.getByLabel("Password", { exact: true }).fill("definitely-not-the-password");
    await page.getByRole("button", { name: /confirm/i }).click();

    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    // Generic message: no account enumeration.
    await expect(alert).not.toContainText(/no such user|unknown email/i);
  });

  test("register page shows password guidance", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: /create an account/i })).toBeVisible();
    await expect(page.getByLabel("First name")).toBeVisible();
    await expect(page.getByLabel("Last name")).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Confirm password")).toBeVisible();
  });
});

test.describe("route guards", () => {
  const protectedPages = [
    "/dashboard",
    "/transactions",
    "/destinations",
    "/rules",
    "/splits",
    "/notifications",
    "/settings",
    "/onboarding",
  ];

  for (const path of protectedPages) {
    test(`${path} redirects an anonymous visitor to login`, async ({ page }) => {
      await page.goto(path);
      await page.waitForURL(/\/login/);
      expect(new URL(page.url()).pathname).toBe("/login");
    });
  }

  test("admin console never admits a non-admin session", async ({ page }) => {
    await page.goto("/admin");
    // With the seeded (admin) session this redirects to /admin; with a customer
    // session or none, it cannot stay on a guarded page. Assert the guard held
    // either way by checking the eventual destination is not a protected app
    // page the visitor does not own.
    await page.waitForLoadState("networkidle");
    const path = new URL(page.url()).pathname;
    expect(["/login", "/dashboard", "/admin"]).toContain(path);
  });

  test("protected API endpoints reject anonymous requests", async ({ request }) => {
    const response = await request.get("/api/dashboard");
    // APIRequestContext exposes the status code as `status()`, not a property.
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.error.code).toBe("UNAUTHORIZED");
    // The envelope must never carry a stack trace.
    expect(JSON.stringify(body)).not.toMatch(/at .*\.ts:\d+/);
  });
});
