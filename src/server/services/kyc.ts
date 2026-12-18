import "server-only";

import { eq, sql } from "drizzle-orm";

import {
  deriveKycStatus,
  MAX_LIVENESS_ATTEMPTS,
  nextKycStep,
  type KycNextStep,
  type KycStatus,
  type KycStepStatus,
} from "@/core/kyc/status";
import { env, requireDojahCredentials } from "@/server/config/env";
import { createDojahAdapter } from "@/server/adapters/dojah";
import { writeAuditLog } from "@/server/audit/log";
import { getDb } from "@/server/db/client";
import {
  kycEvents,
  kycVerifications,
  type NewKycVerification,
} from "@/server/db/schema/kyc";
import { users } from "@/server/db/schema/auth";
import type { AppDb, DbTransaction } from "@/server/db/types";
import { redactMetadata } from "@/server/security/redact";
import { consumeRateLimit } from "@/server/security/rate-limit";
import { emitKycOutcome } from "@/server/services/notifications";
import {
  decryptSecret,
  encryptSecret,
  hashIdentifier,
  maskLast4,
} from "@/server/security/crypto";
import {
  type VerificationProvider,
  VerificationConfigurationError,
} from "@/server/ports/verification";
import {
  EmailVerificationRequiredError,
  KycFlowError,
  KycRequiredError,
  NotFoundError,
  ProviderConfigurationError,
  ProviderUnavailableError,
  RateLimitError,
  UnsupportedRegionError,
  ValidationError,
} from "@/server/services/errors";

export interface KycStatusView {
  status: KycStatus;
  identityStatus: KycStepStatus;
  livenessStatus: KycStepStatus;
  idType: "NIN" | "BVN" | null;
  idLast4: string | null;
  nextStep: KycNextStep;
  failureReason: string | null;
  livenessAttempts: number;
  provider: string;
  updatedAt: string | null;
}

export interface KycServiceDeps {
  db: AppDb;
  provider: VerificationProvider;
  hmacKey: string;
  encryptionKey: string;
}

export interface IdentitySubmission {
  idType: "NIN" | "BVN";
  idNumber: string;
}

const IDENTITY_RATE_LIMIT = { limit: 5, windowSeconds: 10 * 60 };
const LIVENESS_RATE_LIMIT = { limit: 10, windowSeconds: 10 * 60 };
const MAX_SELFIE_BASE64_LENGTH = 8_000_000;

function emptyView(): KycStatusView {
  return {
    status: "NOT_STARTED",
    identityStatus: "NOT_STARTED",
    livenessStatus: "NOT_STARTED",
    idType: null,
    idLast4: null,
    nextStep: "VERIFY_IDENTITY",
    failureReason: null,
    livenessAttempts: 0,
    provider: "dojah",
    updatedAt: null,
  };
}

function toView(
  row:
    | {
        status: KycStatus;
        identityStatus: KycStepStatus;
        livenessStatus: KycStepStatus;
        idType: "NIN" | "BVN" | null;
        idLast4: string | null;
        failureReason: string | null;
        livenessAttempts: number;
        provider: string;
        updatedAt: Date;
      }
    | undefined,
): KycStatusView {
  if (!row) return emptyView();

  const progress = {
    identity: row.identityStatus,
    liveness: row.livenessStatus,
    livenessAttempts: row.livenessAttempts,
    reverificationRequired: row.status === "REVERIFICATION_REQUIRED",
  };

  return {
    status: row.status,
    identityStatus: row.identityStatus,
    livenessStatus: row.livenessStatus,
    idType: row.idType,
    idLast4: row.idLast4,
    nextStep: nextKycStep(progress),
    failureReason: row.failureReason,
    livenessAttempts: row.livenessAttempts,
    provider: row.provider,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function validateIdentifier(idNumber: string): string {
  const normalized = idNumber.replaceAll(/\s/g, "");
  if (!/^\d{11}$/.test(normalized)) {
    throw new ValidationError("Enter an 11-digit identity number.", {
      idNumber: ["must be exactly 11 digits"],
    });
  }
  return normalized;
}

function normalizeSelfie(input: string): string {
  const stripped = input.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").trim();
  if (stripped.length === 0) {
    throw new ValidationError("A selfie is required.", { selfieBase64: ["is required"] });
  }
  if (stripped.length > MAX_SELFIE_BASE64_LENGTH) {
    throw new ValidationError("The selfie is too large.", {
      selfieBase64: ["must be smaller than 6 MB"],
    });
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
    throw new ValidationError("The selfie must be base64 image data.", {
      selfieBase64: ["must be base64 image data"],
    });
  }
  return stripped;
}

async function loadUserForKyc(db: AppDb, userId: string) {
  const [user] = await db
    .select({ id: users.id, emailVerified: users.emailVerified, country: users.country })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) throw new NotFoundError("User not found.");
  if (!user.emailVerified) throw new EmailVerificationRequiredError();
  if (!user.country) {
    throw new KycFlowError(
      "PROFILE_INCOMPLETE",
      "Set your country and phone number before starting verification.",
    );
  }
  if (user.country !== "NG") throw new UnsupportedRegionError();
  return user;
}

async function recordEvent(
  tx: DbTransaction,
  input: {
    userId: string;
    eventType: string;
    status: string;
    providerReference?: string | null;
    payload?: Record<string, unknown>;
  },
): Promise<void> {
  await tx.insert(kycEvents).values({
    userId: input.userId,
    provider: "dojah",
    eventType: input.eventType,
    status: input.status,
    providerReference: input.providerReference ?? null,
    payload: redactMetadata(input.payload),
  });
}

async function upsertVerification(
  tx: DbTransaction,
  values: NewKycVerification,
): Promise<void> {
  const { userId, ...setValues } = values;
  await tx
    .insert(kycVerifications)
    .values(values)
    .onConflictDoUpdate({
      target: kycVerifications.userId,
      set: { ...setValues, updatedAt: new Date() },
    });
  void userId;
}

export function createKycService({ db, provider, hmacKey, encryptionKey }: KycServiceDeps) {
  return {
    async getStatus(userId: string): Promise<KycStatusView> {
      const [row] = await db
        .select()
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, userId))
        .limit(1);
      return toView(row);
    },

    async startIdentity(userId: string, input: IdentitySubmission): Promise<KycStatusView> {
      await loadUserForKyc(db, userId);

      if (input.idType !== "NIN" && input.idType !== "BVN") {
        throw new ValidationError("Choose either BVN or NIN.", {
          idType: ["must be NIN or BVN"],
        });
      }
      const idNumber = validateIdentifier(input.idNumber);

      const limit = await consumeRateLimit(db, `kyc:identity:${userId}`, IDENTITY_RATE_LIMIT);
      if (!limit.allowed) throw new RateLimitError(limit.retryAfterSeconds);

      let lookup;
      try {
        lookup = await provider.lookupIdentity({ idType: input.idType, idNumber });
      } catch (error) {
        if (error instanceof VerificationConfigurationError) throw new ProviderConfigurationError();
        throw new ProviderUnavailableError();
      }

      if (lookup.status === "RETRYABLE") {
        await db.transaction(async (tx) => {
          await recordEvent(tx, {
            userId,
            eventType: "identity_lookup",
            status: "RETRYABLE",
            payload: { idType: input.idType },
          });
        });
        throw new ProviderUnavailableError();
      }

      const now = new Date();

      if (lookup.status === "NOT_FOUND") {
        await db.transaction(async (tx) => {
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
          const [existing] = await tx
            .select()
            .from(kycVerifications)
            .where(eq(kycVerifications.userId, userId))
            .limit(1);

          await upsertVerification(tx, {
            userId,
            provider: "dojah",
            region: "NG",
            idType: input.idType,
            idHash: null,
            idLast4: null,
            idEnc: null,
            identityStatus: "ACTION_REQUIRED",
            livenessStatus: "NOT_STARTED",
            livenessAttempts: existing?.livenessAttempts ?? 0,
            status: "ACTION_REQUIRED",
            failureReason: "IDENTITY_NOT_FOUND",
            providerReference: lookup.providerReference ?? null,
            updatedAt: now,
          });

          await recordEvent(tx, {
            userId,
            eventType: "identity_lookup",
            status: "NOT_FOUND",
            providerReference: lookup.providerReference,
            payload: { idType: input.idType },
          });
          await writeAuditLog(tx, {
            action: "kyc.identity.submitted",
            actorUserId: userId,
            actorRole: "user",
            entityType: "kyc_verification",
            entityId: userId,
            metadata: { idType: input.idType, outcome: "NOT_FOUND" },
          });
        });

        return this.getStatus(userId);
      }

      // Found: hash + mask + encrypt (the encrypted copy is only for the next step).
      const idHash = hashIdentifier(idNumber, hmacKey);
      const idLast4 = maskLast4(idNumber);
      const idEnc = encryptSecret(idNumber, encryptionKey);

      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
        const [existing] = await tx
          .select()
          .from(kycVerifications)
          .where(eq(kycVerifications.userId, userId))
          .limit(1);

        const sameIdentity = existing?.idHash === idHash;
        const livenessStatus: KycStepStatus = sameIdentity
          ? existing.livenessStatus
          : "NOT_STARTED";
        const livenessAttempts = sameIdentity ? existing.livenessAttempts : 0;
        const status = deriveKycStatus({
          identity: "PASSED",
          liveness: livenessStatus,
          livenessAttempts,
        });

        await upsertVerification(tx, {
          userId,
          provider: "dojah",
          region: "NG",
          idType: input.idType,
          idHash,
          idLast4,
          // Kept (encrypted) only until the salary account is provisioned,
          // because the payment provider requires the identity at reservation.
          idEnc,
          identityStatus: "PASSED",
          livenessStatus,
          livenessAttempts,
          status,
          failureReason: null,
          providerReference: lookup.providerReference ?? existing?.providerReference ?? null,
          updatedAt: now,
        });

        await recordEvent(tx, {
          userId,
          eventType: "identity_lookup",
          status: "FOUND",
          providerReference: lookup.providerReference,
          payload: { idType: input.idType, idLast4 },
        });
        await writeAuditLog(tx, {
          action: "kyc.identity.submitted",
          actorUserId: userId,
          actorRole: "user",
          entityType: "kyc_verification",
          entityId: userId,
          metadata: { idType: input.idType, outcome: "FOUND", idLast4 },
        });

        if (status === "APPROVED" && existing?.status !== "APPROVED") {
          await emitKycOutcome(tx, { userId, approved: true, attempt: livenessAttempts });
        }
      });

      return this.getStatus(userId);
    },

    async submitLiveness(userId: string, input: { selfieBase64: string }): Promise<KycStatusView> {
      await loadUserForKyc(db, userId);
      const selfie = normalizeSelfie(input.selfieBase64);

      const limit = await consumeRateLimit(db, `kyc:liveness:${userId}`, LIVENESS_RATE_LIMIT);
      if (!limit.allowed) throw new RateLimitError(limit.retryAfterSeconds);

      const [existing] = await db
        .select()
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, userId))
        .limit(1);

      if (
        !existing ||
        existing.identityStatus !== "PASSED" ||
        !existing.idType ||
        !existing.idEnc
      ) {
        if (existing?.status === "APPROVED") return toView(existing);
        throw new KycFlowError(
          "IDENTITY_VERIFICATION_REQUIRED",
          "Verify your identity before starting the liveness check.",
        );
      }

      let idNumber: string;
      try {
        idNumber = decryptSecret(existing.idEnc, encryptionKey);
      } catch {
        throw new KycFlowError(
          "VERIFICATION_STATE_INVALID",
          "Your verification session has expired. Please enter your identity number again.",
        );
      }

      let result;
      try {
        result = await provider.checkLiveness({
          idType: existing.idType,
          idNumber,
          selfieBase64: selfie,
        });
      } catch (error) {
        if (error instanceof VerificationConfigurationError) throw new ProviderConfigurationError();
        throw new ProviderUnavailableError();
      }

      const now = new Date();

      if (result.status === "RETRYABLE") {
        await db.transaction(async (tx) => {
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
          await tx
            .update(kycVerifications)
            .set({
              failureReason: "PROVIDER_UNAVAILABLE",
              updatedAt: now,
            })
            .where(eq(kycVerifications.userId, userId));

          await recordEvent(tx, {
            userId,
            eventType: "liveness_check",
            status: "RETRYABLE",
            providerReference: result.providerReference,
            payload: { failureReason: result.failureReason },
          });
        });
        throw new ProviderUnavailableError();
      }

      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
        const [current] = await tx
          .select()
          .from(kycVerifications)
          .where(eq(kycVerifications.userId, userId))
          .limit(1);

        if (!current || current.identityStatus !== "PASSED" || !current.idEnc) {
          if (current?.status === "APPROVED") return;
          throw new KycFlowError(
            "IDENTITY_VERIFICATION_REQUIRED",
            "Verify your identity before starting the liveness check.",
          );
        }

        const attempts = current.livenessAttempts + 1;
        const livenessStatus: KycStepStatus =
          result.status === "PASSED" ? "PASSED" : "FAILED";
        const status = deriveKycStatus({
          identity: "PASSED",
          liveness: livenessStatus,
          livenessAttempts: attempts,
        });
        const rejected = status === "REJECTED";

        await tx
          .update(kycVerifications)
          .set({
            livenessStatus,
            livenessAttempts: attempts,
            status,
            failureReason: livenessStatus === "PASSED" ? null : (result.failureReason ?? "LIVENESS_FAILED"),
            providerReference: result.providerReference ?? current.providerReference,
            // The encrypted identifier stays until salary-account provisioning
            // has been accepted by the payment provider (then it is cleared).
            idEnc: rejected ? null : current.idEnc,
            updatedAt: now,
          })
          .where(eq(kycVerifications.userId, userId));

        await recordEvent(tx, {
          userId,
          eventType: "liveness_check",
          status: result.status,
          providerReference: result.providerReference,
          payload: {
            livenessPassed: result.livenessPassed,
            faceMatched: result.faceMatched,
            confidence: result.confidence,
            failureReason: result.failureReason,
            attempts,
          },
        });
        await writeAuditLog(tx, {
          action: "kyc.liveness.submitted",
          actorUserId: userId,
          actorRole: "user",
          entityType: "kyc_verification",
          entityId: userId,
          metadata: {
            outcome: result.status,
            attempts,
            livenessPassed: result.livenessPassed,
            faceMatched: result.faceMatched,
          },
        });

        if (status === "APPROVED" && current.status !== "APPROVED") {
          await emitKycOutcome(tx, { userId, approved: true, attempt: attempts });
        } else if (status === "REJECTED" && current.status !== "REJECTED") {
          await emitKycOutcome(tx, { userId, approved: false, attempt: attempts });
        }
      });

      return this.getStatus(userId);
    },

    /**
     * Service-layer KYC gate. Every restricted financial action MUST call this
     * (or `getEligibility`) before changing money or activating a rule.
     */
    async requireApproved(userId: string): Promise<void> {
      const [row] = await db
        .select({ status: kycVerifications.status })
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, userId))
        .limit(1);

      if (row?.status !== "APPROVED") {
        throw new KycRequiredError();
      }
    },

    async isApproved(userId: string): Promise<boolean> {
      const [row] = await db
        .select({ status: kycVerifications.status })
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, userId))
        .limit(1);
      return row?.status === "APPROVED";
    },
  };
}

export type KycService = ReturnType<typeof createKycService>;

let defaultService: KycService | undefined;
let testService: KycService | undefined;

/** Test-only replacement. Fakes are wired only by automated tests. */
export function setKycServiceForTests(service: KycService | undefined): void {
  testService = service;
}

/** Production singleton. Provider credentials are only required when a lookup/liveness call is made. */
export function getKycService(): KycService {
  if (testService) return testService;
  if (!defaultService) {
    const config = env();
    let dojah: VerificationProvider | undefined;
    const lazyDojah = (): VerificationProvider => {
      if (!dojah) {
        try {
          dojah = createDojahAdapter(requireDojahCredentials());
        } catch {
          throw new VerificationConfigurationError("Dojah credentials are not configured.");
        }
      }
      return dojah;
    };
    const provider: VerificationProvider = {
      lookupIdentity: (input) => lazyDojah().lookupIdentity(input),
      checkLiveness: (input) => lazyDojah().checkLiveness(input),
    };
    defaultService = createKycService({
      db: getDb(),
      provider,
      hmacKey: config.HMAC_KEY,
      encryptionKey: config.ENCRYPTION_KEY,
    });
  }
  return defaultService;
}

export { MAX_LIVENESS_ATTEMPTS };
