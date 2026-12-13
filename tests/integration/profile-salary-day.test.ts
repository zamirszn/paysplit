import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { closeDb, getDb } from "@/server/db/client";
import { auditLogs, users } from "@/server/db/schema";
import { createProfileService } from "@/server/services/profile";
import { ValidationError } from "@/server/services/errors";

import { createTestUser } from "./helpers/auth";
import { resetAllTables } from "./helpers/db";

const db = getDb();
const service = createProfileService(db);

beforeEach(async () => {
  await resetAllTables();
});

afterAll(async () => {
  await closeDb();
});

describe("profile salary day", () => {
  it("stores the expected salary day and audits it", async () => {
    const user = await createTestUser();

    const profile = await service.updateSalaryDay(user.id, 25);
    expect(profile.expectedSalaryDay).toBe(25);

    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row?.expectedSalaryDay).toBe(25);

    const audit = await db.select().from(auditLogs);
    expect(audit.some((entry) => entry.action === "profile.salary_day.updated")).toBe(true);
  });

  it("rejects values outside 1-31", async () => {
    const user = await createTestUser();
    for (const day of [0, 32, 1.5]) {
      await expect(service.updateSalaryDay(user.id, day)).rejects.toBeInstanceOf(
        ValidationError,
      );
    }
  });
});
