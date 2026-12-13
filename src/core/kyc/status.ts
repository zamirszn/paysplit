/**
 * Pure KYC state logic. Provider results are mapped into two step statuses
 * (identity, liveness); the overall status and the next user action are
 * derived from those steps. No I/O, no provider imports.
 */

export const KYC_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "PENDING_REVIEW",
  "ACTION_REQUIRED",
  "APPROVED",
  "REJECTED",
  "REVERIFICATION_REQUIRED",
] as const;

export type KycStatus = (typeof KYC_STATUSES)[number];

export const KYC_STEP_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "PENDING_REVIEW",
  "PASSED",
  "FAILED",
  "ACTION_REQUIRED",
] as const;

export type KycStepStatus = (typeof KYC_STEP_STATUSES)[number];

/** After this many failed liveness attempts the provider result is treated as rejected. */
export const MAX_LIVENESS_ATTEMPTS = 5;

export interface KycProgress {
  identity: KycStepStatus;
  liveness: KycStepStatus;
  livenessAttempts?: number;
  /** Set by an admin/provider re-verification request, not derived from steps. */
  reverificationRequired?: boolean;
}

/**
 * Overall status. APPROVED requires BOTH identity and liveness to have passed —
 * identity alone never unlocks financial actions.
 */
export function deriveKycStatus({
  identity,
  liveness,
  livenessAttempts = 0,
  reverificationRequired = false,
}: KycProgress): KycStatus {
  if (reverificationRequired) return "REVERIFICATION_REQUIRED";

  if (identity === "NOT_STARTED") return "NOT_STARTED";
  if (identity === "PENDING_REVIEW") return "PENDING_REVIEW";
  if (identity === "FAILED" || identity === "ACTION_REQUIRED") return "ACTION_REQUIRED";
  if (identity === "IN_PROGRESS") return "IN_PROGRESS";

  // Identity passed; only liveness remains.
  if (liveness === "PASSED") return "APPROVED";
  if (liveness === "PENDING_REVIEW") return "PENDING_REVIEW";
  if (liveness === "FAILED" || liveness === "ACTION_REQUIRED") {
    return livenessAttempts >= MAX_LIVENESS_ATTEMPTS ? "REJECTED" : "ACTION_REQUIRED";
  }
  return "IN_PROGRESS";
}

export type KycNextStep =
  | "VERIFY_IDENTITY"
  | "COMPLETE_LIVENESS"
  | "AWAIT_REVIEW"
  | "RESTART_VERIFICATION"
  | "CONTACT_SUPPORT"
  | "NONE";

export function nextKycStep(progress: KycProgress): KycNextStep {
  const status = deriveKycStatus(progress);
  switch (status) {
    case "APPROVED":
      return "NONE";
    case "REJECTED":
      return "CONTACT_SUPPORT";
    case "PENDING_REVIEW":
      return "AWAIT_REVIEW";
    case "REVERIFICATION_REQUIRED":
      return "RESTART_VERIFICATION";
    default:
      return progress.identity === "PASSED" ? "COMPLETE_LIVENESS" : "VERIFY_IDENTITY";
  }
}

export function isKycApproved(status: KycStatus): boolean {
  return status === "APPROVED";
}

/** Statuses in which restricted financial actions must be refused. */
export function canPerformRestrictedActions(status: KycStatus): boolean {
  return status === "APPROVED";
}
