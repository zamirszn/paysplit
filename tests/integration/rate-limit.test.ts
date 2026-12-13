import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { closeDb, getDb } from "@/server/db/client";
import { consumeRateLimit } from "@/server/security/rate-limit";

const db = getDb();

beforeEach(async () => {
  await db.execute("TRUNCATE TABLE rate_limits CASCADE");
});

afterAll(async () => {
  await closeDb();
});

describe("consumeRateLimit", () => {
  it("allows up to the limit, then rejects until the window rolls over", async () => {
    const key = `test:${randomUUID()}`;
    const rule = { limit: 2, windowSeconds: 1 };

    expect((await consumeRateLimit(db, key, rule)).allowed).toBe(true);
    expect((await consumeRateLimit(db, key, rule)).allowed).toBe(true);

    const denied = await consumeRateLimit(db, key, rule);
    expect(denied.allowed).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    await new Promise((resolve) => setTimeout(resolve, 1_100));

    const afterWindow = await consumeRateLimit(db, key, rule);
    expect(afterWindow.allowed).toBe(true);
  });

  it("isolates keys", async () => {
    const rule = { limit: 1, windowSeconds: 60 };
    expect((await consumeRateLimit(db, `a:${randomUUID()}`, rule)).allowed).toBe(true);
    expect((await consumeRateLimit(db, `b:${randomUUID()}`, rule)).allowed).toBe(true);
  });

  it("validates input", async () => {
    await expect(consumeRateLimit(db, "", { limit: 1, windowSeconds: 60 })).rejects.toThrow();
    await expect(
      consumeRateLimit(db, "key", { limit: 0, windowSeconds: 60 }),
    ).rejects.toThrow();
    await expect(
      consumeRateLimit(db, "key", { limit: 1, windowSeconds: 0 }),
    ).rejects.toThrow();
  });
});
