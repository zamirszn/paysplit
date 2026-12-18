import { afterEach, describe, expect, it } from "vitest";

import { passwordPolicyError } from "@/core/auth/password-policy";
import { resolveSignupNames } from "@/core/auth/profile-names";
import { createAuth } from "@/server/auth/config";
import { isDirectSignUpRequest } from "@/server/auth/direct-signup";
import { authPasswordPolicyViolation } from "@/server/auth/password-hook";
import { hashAuthRateLimitKey } from "@/server/auth/rate-limit-storage";
import { resetEnvCache } from "@/server/config/env";
import type { AppDb } from "@/server/db/types";
import { uuidSchema } from "@/server/http/params";
import { decodeCursor, encodeCursor } from "@/server/http/cursor";

describe("password policy", () => {
  it("requires 10-128 chars with at least one letter and one number", () => {
    expect(passwordPolicyError("Passw0rd!!")).toBeNull();
    expect(passwordPolicyError("short1")).toBe("Use at least 10 characters.");
    expect(passwordPolicyError("abcdefghij")).toBe("Use at least one letter and one number.");
    expect(passwordPolicyError("1234567890")).toBe("Use at least one letter and one number.");
    expect(passwordPolicyError(`a1${"x".repeat(127)}`)).toBe("Use at most 128 characters.");
  });

  it("applies to sign-up, reset-password and change-password hook paths only", () => {
    expect(authPasswordPolicyViolation("/sign-up/email", { password: "abcdefghij" })).toBe(
      "Use at least one letter and one number.",
    );
    expect(authPasswordPolicyViolation("/reset-password", { newPassword: "short" })).toBe(
      "Use at least 10 characters.",
    );
    expect(authPasswordPolicyViolation("/change-password", { newPassword: "abcdefghij" })).toBe(
      "Use at least one letter and one number.",
    );
    expect(authPasswordPolicyViolation("/sign-in/email", { password: "short" })).toBeNull();
    expect(authPasswordPolicyViolation("/reset-password", {})).toBeNull();
  });
});

describe("sign-up profile names", () => {
  it("keeps validated names from the register wrapper", () => {
    expect(
      resolveSignupNames({ name: "Ada Lovelace", firstName: "Ada", lastName: "Lovelace" }),
    ).toEqual({ firstName: "Ada", lastName: "Lovelace" });
    expect(
      resolveSignupNames({ name: "Mary Jane Watson", firstName: "Mary Jane", lastName: "Watson" }),
    ).toEqual({ firstName: "Mary Jane", lastName: "Watson" });
  });

  it("falls back to splitting the display name for server-side sign-ups", () => {
    expect(resolveSignupNames({ name: "Test User" })).toEqual({
      firstName: "Test",
      lastName: "User",
    });
  });
});

describe("direct sign-up guard", () => {
  it("matches only POST /api/auth/sign-up/email", () => {
    expect(isDirectSignUpRequest("POST", "/api/auth/sign-up/email")).toBe(true);
    expect(isDirectSignUpRequest("POST", "/api/auth/sign-up/email/")).toBe(true);
    expect(isDirectSignUpRequest("GET", "/api/auth/sign-up/email")).toBe(false);
    expect(isDirectSignUpRequest("POST", "/api/auth/register")).toBe(false);
    expect(isDirectSignUpRequest("POST", "/api/auth/sign-in/email")).toBe(false);
  });
});

describe("auth rate-limit key", () => {
  it("hashes keys so no PII is stored and stays within 200 chars", () => {
    const a = hashAuthRateLimitKey("203.0.113.7|/sign-in/email");
    const b = hashAuthRateLimitKey("203.0.113.7|/sign-in/email");
    const c = hashAuthRateLimitKey("198.51.100.4|/sign-in/email");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^auth:[0-9a-f]{64}$/);
    expect(a).not.toContain("203.0.113.7");
    expect(a.length).toBeLessThanOrEqual(200);
  });
});

describe("shared UUID param validation", () => {
  it("accepts UUIDs and rejects malformed ids", () => {
    expect(uuidSchema.safeParse("2f1c4a5e-7b1a-4c2d-9e8f-1234567890ab").success).toBe(true);
    expect(uuidSchema.safeParse("not-a-uuid").success).toBe(false);
    expect(uuidSchema.safeParse("123").success).toBe(false);
  });

  it("rejects a cursor carrying a non-UUID id", () => {
    const cursor = Buffer.from(
      JSON.stringify({ createdAt: "2026-01-01T00:00:00.000000Z", id: "not-a-uuid" }),
      "utf8",
    ).toString("base64url");
    expect(() => decodeCursor(cursor)).toThrow(/Invalid pagination cursor/);
    const valid = encodeCursor("2026-01-01T00:00:00.000000Z", "2f1c4a5e-7b1a-4c2d-9e8f-1234567890ab");
    expect(decodeCursor(valid).id).toBe("2f1c4a5e-7b1a-4c2d-9e8f-1234567890ab");
  });
});

describe("Better Auth config hardening", () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = original;
    resetEnvCache();
  });

  it("keeps profile fields server-managed and wires DB rate-limit storage + password hook", () => {
    process.env = {
      ...original,
      DATABASE_URL: "postgres://paysplit@localhost:5432/paysplit",
      BETTER_AUTH_SECRET: Buffer.from(Array.from({ length: 32 }, (_, i) => i + 7)).toString("base64"),
      HMAC_KEY: Buffer.alloc(32, 1).toString("base64"),
      ENCRYPTION_KEY: Buffer.alloc(32, 2).toString("base64"),
    };
    resetEnvCache();

    const auth = createAuth({
      db: {} as AppDb,
      emailProvider: { send: async () => ({ messageId: "unit-test" }) },
      secret: process.env.BETTER_AUTH_SECRET,
      baseUrl: "http://localhost:3000",
    });
    const options = (
      auth as unknown as {
        options: {
          user?: { additionalFields?: Record<string, { input?: boolean }> };
          rateLimit?: { customStorage?: { consume?: unknown } };
          hooks?: { before?: unknown };
        };
      }
    ).options;
    const fields = options.user?.additionalFields ?? {};

    expect(fields.firstName?.input).toBe(false);
    expect(fields.lastName?.input).toBe(false);
    expect(fields.country?.input).toBe(false);
    expect(fields.phone?.input).toBe(false);
    expect(fields.role?.input).toBe(false);
    expect(fields.status?.input).toBe(false);
    expect(options.rateLimit?.customStorage?.consume).toBeTypeOf("function");
    expect(options.hooks?.before).toBeTypeOf("function");
  });
});
