import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { writeAuditLog } from "@/server/audit/log";
import { closeDb, getDb } from "@/server/db/client";
import { auditLogs, kycEvents } from "@/server/db/schema";

import { rejectsWith } from "./helpers/assert";
import { createTestUser, resetAuthTables } from "./helpers/auth";

const db = getDb();

beforeEach(async () => {
  await resetAuthTables();
});

afterAll(async () => {
  await closeDb();
});

describe("audit log", () => {
  it("redacts sensitive metadata before writing", async () => {
    const user = await createTestUser();

    await writeAuditLog(db, {
      action: "kyc.identity.submitted",
      actorUserId: user.id,
      actorRole: "user",
      entityType: "kyc_verification",
      entityId: user.id,
      metadata: {
        country: "NG",
        bvn: "22222222222",
        nin: "70123456789",
        password: "hunter2",
        nested: { idNumber: "70123456789", note: "kept" },
      },
    });

    const [row] = await db.select().from(auditLogs);
    expect(row).toBeDefined();
    expect(row?.metadata).toEqual({
      country: "NG",
      bvn: "[REDACTED]",
      nin: "[REDACTED]",
      password: "[REDACTED]",
      nested: { idNumber: "[REDACTED]", note: "kept" },
    });
    expect(JSON.stringify(row)).not.toContain("22222222222");
    expect(JSON.stringify(row)).not.toContain("70123456789");
  });

  it("is append-only even for direct SQL", async () => {
    const user = await createTestUser();
    await writeAuditLog(db, {
      action: "test.action",
      actorUserId: user.id,
      actorRole: "user",
    });

    // Row-level triggers only fire when a row matches, so seed one first.
    await db.insert(kycEvents).values({
      userId: user.id,
      eventType: "test.event",
      status: "PENDING",
      payload: {},
    });

    await rejectsWith(
      db.execute(sql`UPDATE audit_logs SET action = 'tampered'`),
      /append-only/,
    );
    await rejectsWith(db.execute(sql`DELETE FROM audit_logs`), /append-only/);
    await rejectsWith(
      db.execute(sql`UPDATE kyc_events SET status = 'tampered'`),
      /append-only/,
    );
  });
});
