import { eq } from "drizzle-orm";

import { deriveKycStatus, nextKycStep, type KycStatus } from "@/core/kyc/status";
import type { AppDb } from "@/server/db/types";
import { kycVerifications } from "@/server/db/schema/kyc";
import { users } from "@/server/db/schema/auth";

export interface Eligibility {
  emailVerified: boolean;
  profileComplete: boolean;
  kycStatus: KycStatus;
  identityVerified: boolean;
  livenessVerified: boolean;
  /** All restricted financial actions share the KYC gate. */
  canUseFinancialFeatures: boolean;
  nextStep:
    | "VERIFY_EMAIL"
    | "COMPLETE_PROFILE"
    | "VERIFY_IDENTITY"
    | "COMPLETE_LIVENESS"
    | "AWAIT_REVIEW"
    | "RESTART_VERIFICATION"
    | "CONTACT_SUPPORT"
    | "NONE";
}

/**
 * Server-side eligibility snapshot. Derived from users + kyc_verifications;
 * never accepted from the client. Phase 4/5 restricted services must call this
 * (or `requireKycApproved`) before changing money or activating rules.
 */
export async function getEligibility(db: AppDb, userId: string): Promise<Eligibility> {
  const [user] = await db
    .select({
      emailVerified: users.emailVerified,
      country: users.country,
      phone: users.phone,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const [kyc] = await db
    .select({
      status: kycVerifications.status,
      identityStatus: kycVerifications.identityStatus,
      livenessStatus: kycVerifications.livenessStatus,
      livenessAttempts: kycVerifications.livenessAttempts,
    })
    .from(kycVerifications)
    .where(eq(kycVerifications.userId, userId))
    .limit(1);

  const emailVerified = user?.emailVerified ?? false;
  const profileComplete = Boolean(user?.country && user?.phone);

  const progress = {
    identity: kyc?.identityStatus ?? "NOT_STARTED",
    liveness: kyc?.livenessStatus ?? "NOT_STARTED",
    livenessAttempts: kyc?.livenessAttempts ?? 0,
  } as const;

  const kycStatus: KycStatus = kyc?.status ?? deriveKycStatus(progress);
  const kycNext = nextKycStep(progress);

  const nextStep: Eligibility["nextStep"] = !emailVerified
    ? "VERIFY_EMAIL"
    : !profileComplete
      ? "COMPLETE_PROFILE"
      : kycNext;

  return {
    emailVerified,
    profileComplete,
    kycStatus,
    identityVerified: progress.identity === "PASSED",
    livenessVerified: progress.liveness === "PASSED",
    canUseFinancialFeatures: emailVerified && kycStatus === "APPROVED",
    nextStep,
  };
}
