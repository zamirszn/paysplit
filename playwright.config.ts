import { defineConfig, devices } from "@playwright/test";

/**
 * Authenticated specs (and the authenticated a11y audit) need a real session.
 * When E2E_EMAIL / E2E_PASSWORD are present, an `auth-setup` project signs in
 * once and saves the cookie jar; the `chromium` project reuses it. This avoids
 * tripping the deliberately strict auth rate limiter with one login per test.
 */
const hasCredentials = Boolean(process.env.E2E_EMAIL && process.env.E2E_PASSWORD);
const storageState = "test-results/.auth-state.json";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    ...(hasCredentials
      ? [{ name: "auth-setup", testMatch: /auth\.setup\.ts$/ }]
      : []),
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(hasCredentials ? { storageState } : {}),
      },
      // Specs that need a session read this file themselves; the setup project
      // guarantees it exists first.
      dependencies: hasCredentials ? ["auth-setup"] : [],
    },
  ],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
