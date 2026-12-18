import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { POST as tick } from "@/app/api/internal/tick/route";
import { resetEnvCache } from "@/server/config/env";
import { closeDb, getDb } from "@/server/db/client";
import {
  auditLogs,
  kycEvents,
  kycVerifications,
  virtualAccounts,
} from "@/server/db/schema";
import {
  KYC_CIPHERTEXT_RETENTION_DAYS,
  KYC_PURGE_EVENT_TYPE,
  purgeUnprovisionedKycCiphertexts,
} from "@/server/jobs/kyc-purge";
import type { PaymentProvider } from "@/server/ports/payment";
import { encryptSecret, hashIdentifier } from "@/server/security/crypto";
import { KycFlowError } from "@/server/services/errors";
import { createKycService } from "@/server/services/kyc";
import { createSalaryAccountService } from "@/server/services/salary-accounts";
import {
  createTestUser,
  fakeVerificationProvider,
  TEST_ENCRYPTION_KEY,
  TEST_HMAC_KEY,
} from "./helpers/auth";
import { resetAllTables } from "./helpers/db";

const db = getDb();
const RAW_BVN = "22222222222";
const NOW = new Date("2026-12-18T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const CRON_SECRET = "test-cron-secret-0123456789";

function daysBefore(days: number): Date {
  return new Date(NOW.getTime() - days * DAY_MS);
}

async function createApprovedUserWithCiphertext(
  options: { ageDays?: number; withVirtualAccount?: boolean; status?: "APPROVED" | "ACTION_REQUIRED" } = {},
) {
  const user = await createTestUser();
  await db.insert(kycVerifications).values({
    userId: user.id,
    idType: "BVN",
    idHash: hashIdentifier(RAW_BVN, TEST_HMAC_KEY),
    idLast4: "2222",
    idEnc: encryptSecret(RAW_BVN, TEST_ENCRYPTION_KEY),
    status: options.status ?? "APPROVED",
    identityStatus: options.status === "ACTION_REQUIRED" ? "ACTION_REQUIRED" : "PASSED",
    livenessStatus: options.status === "ACTION_REQUIRED" ? "NOT_STARTED" : "PASSED",
    createdAt: daysBefore((options.ageDays ?? 31) + 5),
    updatedAt: daysBefore(options.ageDays ?? 31),
  });

  if (options.withVirtualAccount) {
    await db.insert(virtualAccounts).values({
      userId: user.id,
      provider: "hepaid",
      reference: `user_${user.id}`,
      providerRef: `va_${user.id}`,
      currency: "NGN",
      bankCode: "035",
      bankName: "Wema Bank",
      accountNumber: "8012345678",
      accountName: "PAYSPLIT / ADA LOVELACE",
      status: "active",
    });
  }

  return user;
}

async function loadKyc(userId: string) {
  const [row] = await db
    .select()
    .from(kycVerifications)
    .where(eq(kycVerifications.userId, userId));
  return row;
}

function fakePaymentProvider(): PaymentProvider {
  return {
    async createVirtualAccount(input) {
      return {
        providerRef: "va_1",
        reference: input.reference,
        status: "ACTIVE",
        currency: "NGN",
        bankCode: "035",
        bankName: "Wema Bank",
        accountNumber: "8012345678",
        accountName: "PAYSPLIT / ADA LOVELACE",
      };
    },
    async getVirtualAccount(reference) {
      return {
        providerRef: "va_1",
        reference,
        status: "ACTIVE",
        currency: "NGN",
        bankCode: "035",
        bankName: "Wema Bank",
        accountNumber: "8012345678",
        accountName: "PAYSPLIT / ADA LOVELACE",
      };
    },
    async listBanks() {
      return [];
    },
    async resolveBankAccount() {
      throw new Error("not used");
    },
    async transfer() {
      throw new Error("not used");
    },
    async getTransfer() {
      throw new Error("not used");
    },
  };
}

beforeEach(async () => {
  resetEnvCache();
  process.env.CRON_SECRET = CRON_SECRET;
  await resetAllTables();
});

afterAll(async () => {
  await closeDb();
});

describe("KYC ciphertext purge", () => {
  it("purges stale approved users without a salary account and preserves identity history", async () => {
    const stale = await createApprovedUserWithCiphertext({ ageDays: KYC_CIPHERTEXT_RETENTION_DAYS + 1 });
    const fresh = await createApprovedUserWithCiphertext({ ageDays: KYC_CIPHERTEXT_RETENTION_DAYS - 1 });
    const provisioned = await createApprovedUserWithCiphertext({
      ageDays: KYC_CIPHERTEXT_RETENTION_DAYS + 1,
      withVirtualAccount: true,
    });

    const before = await loadKyc(stale.id);
    expect(before?.idEnc).not.toBeNull();
    const originalHash = before?.idHash;

    const result = await purgeUnprovisionedKycCiphertexts(db, { now: NOW });
    expect(result.purged).toBe(1);

    const afterStale = await loadKyc(stale.id);
    expect(afterStale?.idEnc).toBeNull();
    expect(afterStale?.idHash).toBe(originalHash);
    expect(afterStale?.idHash).toMatch(/^[0-9a-f]{64}$/);
    expect(afterStale?.idLast4).toBe("2222");
    expect(afterStale?.idType).toBe("BVN");
    expect(afterStale?.status).toBe("APPROVED");
    expect(afterStale?.identityStatus).toBe("PASSED");
    expect(afterStale?.livenessStatus).toBe("PASSED");
    expect(afterStale?.updatedAt.getTime()).toBe(NOW.getTime());

    // Fresh and provisioned users keep their ciphertext.
    expect((await loadKyc(fresh.id))?.idEnc).not.toBeNull();
    expect((await loadKyc(provisioned.id))?.idEnc).not.toBeNull();

    const events = await db.select().from(kycEvents);
    expect(events).toHaveLength(1);
    expect(events[0]?.userId).toBe(stale.id);
    expect(events[0]?.eventType).toBe(KYC_PURGE_EVENT_TYPE);
    expect(events[0]?.status).toBe("PURGED");
    expect(JSON.stringify(events)).not.toContain(RAW_BVN);

    const audit = await db.select().from(auditLogs);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: "kyc.ciphertext.purged",
      actorRole: "system",
      entityType: "kyc_verification",
      entityId: stale.id,
    });
    expect(JSON.stringify(audit)).not.toContain(RAW_BVN);

    // Idempotent: a second run is a no-op and appends no duplicate history.
    const again = await purgeUnprovisionedKycCiphertexts(db, { now: NOW });
    expect(again.purged).toBe(0);
    expect(await db.select().from(kycEvents)).toHaveLength(1);
    expect(await db.select().from(auditLogs)).toHaveLength(1);
  });

  it("runs from the scheduler tick and is idempotent across ticks", async () => {
    const stale = await createApprovedUserWithCiphertext({
      ageDays: KYC_CIPHERTEXT_RETENTION_DAYS + 1,
    });
    const fresh = await createApprovedUserWithCiphertext({ ageDays: 5 });

    // The tick uses the wall clock, so make the stale row clearly old relative to it.
    await db
      .update(kycVerifications)
      .set({
        createdAt: new Date(Date.now() - 60 * DAY_MS),
        updatedAt: new Date(Date.now() - (KYC_CIPHERTEXT_RETENTION_DAYS + 1) * DAY_MS),
      })
      .where(eq(kycVerifications.userId, stale.id));

    const request = () =>
      new Request("http://localhost:3000/api/internal/tick", {
        method: "POST",
        headers: { authorization: `Bearer ${CRON_SECRET}` },
      });

    const first = await tick(request());
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as { data: { kycPurged: number } };
    expect(firstBody.data.kycPurged).toBe(1);

    expect((await loadKyc(stale.id))?.idEnc).toBeNull();
    expect((await loadKyc(fresh.id))?.idEnc).not.toBeNull();

    const second = await tick(request());
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as { data: { kycPurged: number } };
    expect(secondBody.data.kycPurged).toBe(0);
    expect(
      (await db.select().from(kycEvents)).filter(
        (event) => event.userId === stale.id && event.eventType === KYC_PURGE_EVENT_TYPE,
      ),
    ).toHaveLength(1);
  });

  it("asks a purged user to re-verify on provisioning, and re-verification restores provisioning", async () => {
    const user = await createApprovedUserWithCiphertext({
      ageDays: KYC_CIPHERTEXT_RETENTION_DAYS + 1,
    });
    await purgeUnprovisionedKycCiphertexts(db, { now: NOW });
    expect((await loadKyc(user.id))?.idEnc).toBeNull();

    const salaryService = createSalaryAccountService({
      db,
      provider: fakePaymentProvider(),
      encryptionKey: TEST_ENCRYPTION_KEY,
      pollAttempts: 1,
      pollDelayMs: 0,
    });

    const failure = await salaryService.provision(user.id).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(KycFlowError);
    expect((failure as KycFlowError).code).toBe("IDENTITY_REVERIFICATION_REQUIRED");
    expect((failure as Error).message).toMatch(/re-verify/i);

    // Re-submitting the same identifier restores the ciphertext while keeping
    // the prior liveness pass and APPROVED status.
    const kycService = createKycService({
      db,
      provider: fakeVerificationProvider(),
      hmacKey: TEST_HMAC_KEY,
      encryptionKey: TEST_ENCRYPTION_KEY,
    });
    const reverified = await kycService.startIdentity(user.id, {
      idType: "BVN",
      idNumber: RAW_BVN,
    });
    expect(reverified.status).toBe("APPROVED");
    expect(reverified.idLast4).toBe("2222");
    expect((await loadKyc(user.id))?.idEnc).not.toBeNull();

    const view = await salaryService.provision(user.id);
    expect(view.account?.status).toBe("active");
    expect((await loadKyc(user.id))?.idEnc).toBeNull();
  });
});
