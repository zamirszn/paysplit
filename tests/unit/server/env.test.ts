import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { env, resetEnvCache } from "@/server/config/env";

/**
 * `.env.example` ships unconfigured providers as blank values, and the README
 * tells you to copy it verbatim. An empty string must therefore mean "not
 * configured", exactly like an unset variable — otherwise a fresh clone with no
 * provider credentials refuses to boot.
 */
describe("environment configuration", () => {
  const original = { ...process.env };

  beforeEach(() => {
    process.env = {
      ...original,
      DATABASE_URL: "postgres://paysplit@localhost:5432/paysplit",
      BETTER_AUTH_SECRET: "x".repeat(40),
      HMAC_KEY: Buffer.alloc(32, 1).toString("base64"),
      ENCRYPTION_KEY: Buffer.alloc(32, 2).toString("base64"),
    };
    resetEnvCache();
  });

  afterEach(() => {
    process.env = original;
    resetEnvCache();
  });

  it("treats blank optional credentials as unset", () => {
    Object.assign(process.env, {
      DOJAH_APP_ID: "",
      DOJAH_SECRET_KEY: "",
      DOJAH_WEBHOOK_SECRET: "",
      HEPAID_SECRET_KEY: "",
      HEPAID_WEBHOOK_SECRET: "",
      SMTP_PASSWORD: "",
      CRON_SECRET: "",
      ADMIN_EMAIL: "",
      ADMIN_INITIAL_PASSWORD: "",
    });

    const config = env();
    expect(config.DOJAH_APP_ID).toBeUndefined();
    expect(config.DOJAH_SECRET_KEY).toBeUndefined();
    expect(config.HEPAID_SECRET_KEY).toBeUndefined();
    expect(config.SMTP_PASSWORD).toBeUndefined();
    expect(config.CRON_SECRET).toBeUndefined();
  });

  it("treats whitespace-only credentials as unset", () => {
    process.env.HEPAID_SECRET_KEY = "   ";
    expect(env().HEPAID_SECRET_KEY).toBeUndefined();
  });

  it("keeps real credentials", () => {
    process.env.HEPAID_SECRET_KEY = "sk_test_real";
    expect(env().HEPAID_SECRET_KEY).toBe("sk_test_real");
  });

  it("still requires the mandatory secrets", () => {
    process.env.BETTER_AUTH_SECRET = "";
    resetEnvCache();
    expect(() => env()).toThrow(/BETTER_AUTH_SECRET/);
  });
});
