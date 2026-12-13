import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { closeDb, getDb } from "@/server/db/client";
import { auditLogs, kycEvents, kycVerifications } from "@/server/db/schema";
import {
  EmailVerificationRequiredError,
  KycFlowError,
  KycRequiredError,
  ProviderUnavailableError,
  RateLimitError,
  UnsupportedRegionError,
} from "@/server/services/errors";
import { getEligibility } from "@/server/services/eligibility";
import { createKycService, type KycService } from "@/server/services/kyc";

import {
  createTestUser,
  fakeVerificationProvider,
  resetAuthTables,
  TEST_ENCRYPTION_KEY,
  TEST_HMAC_KEY,
} from "./helpers/auth";

const db = getDb();

const RAW_NIN = "70123456789";
const RAW_BVN = "22222222222";

let service: KycService;

function makeService(overrides: Parameters<typeof fakeVerificationProvider>[0] = {}): KycService {
  return createKycService({
    db,
    provider: fakeVerificationProvider(overrides),
    hmacKey: TEST_HMAC_KEY,
    encryptionKey: TEST_ENCRYPTION_KEY,
  });
}

beforeEach(async () => {
  await resetAuthTables();
  service = makeService();
});

afterAll(async () => {
  await closeDb();
});

describe("KYC service — identity", () => {
  it("stores only a hash, last4 and an encrypted transient copy when found", async () => {
    const user = await createTestUser();

    const view = await service.startIdentity(user.id, { idType: "NIN", idNumber: RAW_NIN });

    expect(view.status).toBe("IN_PROGRESS");
    expect(view.identityStatus).toBe("PASSED");
    expect(view.livenessStatus).toBe("NOT_STARTED");
    expect(view.idLast4).toBe("6789");
    expect(view.nextStep).toBe("COMPLETE_LIVENESS");

    const [row] = await db
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, user.id));

    expect(row?.idHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.idEnc).not.toBeNull();
    expect(JSON.stringify(row)).not.toContain(RAW_NIN);

    const events = await db.select().from(kycEvents);
    expect(events).toHaveLength(1);
    expect(JSON.stringify(events)).not.toContain(RAW_NIN);

    const logs = await db.select().from(auditLogs);
    expect(logs.some((log) => log.action === "kyc.identity.submitted")).toBe(true);
    expect(JSON.stringify(logs)).not.toContain(RAW_NIN);
  });

  it("records identity-not-found as ACTION_REQUIRED without storing an identifier", async () => {
    const user = await createTestUser();
    service = makeService({ lookupIdentity: async () => ({ status: "NOT_FOUND" }) });

    const view = await service.startIdentity(user.id, { idType: "BVN", idNumber: RAW_BVN });

    expect(view.status).toBe("ACTION_REQUIRED");
    expect(view.identityStatus).toBe("ACTION_REQUIRED");
    expect(view.failureReason).toBe("IDENTITY_NOT_FOUND");
    expect(view.nextStep).toBe("VERIFY_IDENTITY");

    const [row] = await db.select().from(kycVerifications);
    expect(row?.idHash).toBeNull();
    expect(row?.idLast4).toBeNull();
    expect(row?.idEnc).toBeNull();
  });

  it("does not persist a failure when the provider is temporarily unavailable", async () => {
    const user = await createTestUser();
    service = makeService({ lookupIdentity: async () => ({ status: "RETRYABLE" }) });

    await expect(
      service.startIdentity(user.id, { idType: "NIN", idNumber: RAW_NIN }),
    ).rejects.toBeInstanceOf(ProviderUnavailableError);

    expect(await db.select().from(kycVerifications)).toHaveLength(0);
  });

  it("enforces the identity rate limit", async () => {
    const user = await createTestUser();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await service.startIdentity(user.id, { idType: "NIN", idNumber: RAW_NIN });
    }
    await expect(
      service.startIdentity(user.id, { idType: "NIN", idNumber: RAW_NIN }),
    ).rejects.toBeInstanceOf(RateLimitError);
  });

  it("requires a verified email and a supported country", async () => {
    const unverified = await createTestUser({ emailVerified: false });
    await expect(
      service.startIdentity(unverified.id, { idType: "NIN", idNumber: RAW_NIN }),
    ).rejects.toBeInstanceOf(EmailVerificationRequiredError);

    const international = await createTestUser({ country: "GB", phone: "+447700900123" });
    await expect(
      service.startIdentity(international.id, { idType: "NIN", idNumber: RAW_NIN }),
    ).rejects.toBeInstanceOf(UnsupportedRegionError);
  });
});

describe("KYC service — liveness and approval", () => {
  it("approves only when identity and liveness both pass, keeping the encrypted id for provisioning", async () => {
    const user = await createTestUser();
    await service.startIdentity(user.id, { idType: "NIN", idNumber: RAW_NIN });

    await expect(service.requireApproved(user.id)).rejects.toBeInstanceOf(KycRequiredError);

    const view = await service.submitLiveness(user.id, { selfieBase64: "c2VsZmll" });

    expect(view.status).toBe("APPROVED");
    expect(view.identityStatus).toBe("PASSED");
    expect(view.livenessStatus).toBe("PASSED");
    expect(view.nextStep).toBe("NONE");
    expect(view.livenessAttempts).toBe(1);

    const [row] = await db.select().from(kycVerifications);
    // Retained (encrypted) until the payment provider has reserved the account.
    expect(row?.idEnc).not.toBeNull();
    expect(row?.idHash).not.toBeNull();

    await expect(service.requireApproved(user.id)).resolves.toBeUndefined();
    expect(await service.isApproved(user.id)).toBe(true);
  });

  it("retries a failed liveness check and rejects at the attempt limit", async () => {
    const user = await createTestUser();
    service = makeService({
      checkLiveness: async () => ({
        status: "FAILED",
        livenessPassed: false,
        faceMatched: false,
        failureReason: "FACE_MISMATCH",
      }),
    });
    await service.startIdentity(user.id, { idType: "NIN", idNumber: RAW_NIN });

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const view = await service.submitLiveness(user.id, { selfieBase64: "c2VsZmll" });
      expect(view.status).toBe("ACTION_REQUIRED");
      expect(view.livenessAttempts).toBe(attempt);
      const [row] = await db.select().from(kycVerifications);
      expect(row?.idEnc).not.toBeNull();
    }

    const finalView = await service.submitLiveness(user.id, { selfieBase64: "c2VsZmll" });
    expect(finalView.status).toBe("REJECTED");
    expect(finalView.livenessAttempts).toBe(5);
    expect(finalView.nextStep).toBe("CONTACT_SUPPORT");

    const [row] = await db.select().from(kycVerifications);
    expect(row?.idEnc).toBeNull();
  });

  it("requires identity verification before liveness", async () => {
    const user = await createTestUser();
    await expect(
      service.submitLiveness(user.id, { selfieBase64: "c2VsZmll" }),
    ).rejects.toBeInstanceOf(KycFlowError);
  });

  it("keeps the encrypted id for a retry when the provider is unavailable", async () => {
    const user = await createTestUser();
    await service.startIdentity(user.id, { idType: "NIN", idNumber: RAW_NIN });
    service = makeService({
      checkLiveness: async () => ({
        status: "RETRYABLE",
        livenessPassed: false,
        faceMatched: false,
        failureReason: "PROVIDER_UNAVAILABLE",
      }),
    });

    await expect(
      service.submitLiveness(user.id, { selfieBase64: "c2VsZmll" }),
    ).rejects.toBeInstanceOf(ProviderUnavailableError);

    const [row] = await db.select().from(kycVerifications);
    expect(row?.idEnc).not.toBeNull();
    expect(row?.livenessAttempts).toBe(0);
  });
});

describe("KYC gating and eligibility", () => {
  it("computes onboarding next steps from email, profile and KYC state", async () => {
    const unverified = await createTestUser({ emailVerified: false });
    const unverifiedEligibility = await getEligibility(db, unverified.id);
    expect(unverifiedEligibility.nextStep).toBe("VERIFY_EMAIL");
    expect(unverifiedEligibility.canUseFinancialFeatures).toBe(false);

    const noProfile = await createTestUser({ country: null, phone: null });
    const noProfileEligibility = await getEligibility(db, noProfile.id);
    expect(noProfileEligibility.nextStep).toBe("COMPLETE_PROFILE");
    expect(noProfileEligibility.canUseFinancialFeatures).toBe(false);

    const ready = await createTestUser();
    const readyEligibility = await getEligibility(db, ready.id);
    expect(readyEligibility.nextStep).toBe("VERIFY_IDENTITY");
    expect(readyEligibility.canUseFinancialFeatures).toBe(false);

    await service.startIdentity(ready.id, { idType: "NIN", idNumber: RAW_NIN });
    const afterIdentity = await getEligibility(db, ready.id);
    expect(afterIdentity.nextStep).toBe("COMPLETE_LIVENESS");
    expect(afterIdentity.identityVerified).toBe(true);

    await service.submitLiveness(ready.id, { selfieBase64: "c2VsZmll" });
    const approved = await getEligibility(db, ready.id);
    expect(approved.kycStatus).toBe("APPROVED");
    expect(approved.canUseFinancialFeatures).toBe(true);
    expect(approved.nextStep).toBe("NONE");
  });
});
