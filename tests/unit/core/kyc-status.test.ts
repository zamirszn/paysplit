import { describe, expect, it } from "vitest";

import {
  canPerformRestrictedActions,
  deriveKycStatus,
  isKycApproved,
  nextKycStep,
  MAX_LIVENESS_ATTEMPTS,
  type KycProgress,
} from "@/core/kyc/status";

function progress(overrides: Partial<KycProgress>): KycProgress {
  return { identity: "NOT_STARTED", liveness: "NOT_STARTED", ...overrides };
}

describe("deriveKycStatus", () => {
  it("never approves on identity alone", () => {
    expect(deriveKycStatus(progress({ identity: "PASSED" }))).toBe("IN_PROGRESS");
    expect(deriveKycStatus(progress({ identity: "PASSED", liveness: "IN_PROGRESS" }))).toBe("IN_PROGRESS");
  });

  it("maps the onboarding sequence", () => {
    expect(deriveKycStatus(progress({}))).toBe("NOT_STARTED");
    expect(deriveKycStatus(progress({ identity: "IN_PROGRESS" }))).toBe("IN_PROGRESS");
    expect(deriveKycStatus(progress({ identity: "ACTION_REQUIRED" }))).toBe("ACTION_REQUIRED");
    expect(deriveKycStatus(progress({ identity: "FAILED" }))).toBe("ACTION_REQUIRED");
    expect(deriveKycStatus(progress({ identity: "PENDING_REVIEW" }))).toBe("PENDING_REVIEW");
    expect(deriveKycStatus(progress({ identity: "PASSED", liveness: "PENDING_REVIEW" }))).toBe(
      "PENDING_REVIEW",
    );
    expect(deriveKycStatus(progress({ identity: "PASSED", liveness: "PASSED" }))).toBe("APPROVED");
  });

  it("allows liveness retries, then rejects at the attempt limit", () => {
    expect(
      deriveKycStatus(progress({ identity: "PASSED", liveness: "FAILED", livenessAttempts: 1 })),
    ).toBe("ACTION_REQUIRED");
    expect(
      deriveKycStatus(
        progress({
          identity: "PASSED",
          liveness: "FAILED",
          livenessAttempts: MAX_LIVENESS_ATTEMPTS,
        }),
      ),
    ).toBe("REJECTED");
  });

  it("honours an explicit re-verification requirement", () => {
    expect(
      deriveKycStatus(progress({ identity: "PASSED", liveness: "PASSED", reverificationRequired: true })),
    ).toBe("REVERIFICATION_REQUIRED");
  });
});

describe("nextKycStep", () => {
  it("points at the earliest incomplete action", () => {
    expect(nextKycStep(progress({}))).toBe("VERIFY_IDENTITY");
    expect(nextKycStep(progress({ identity: "ACTION_REQUIRED" }))).toBe("VERIFY_IDENTITY");
    expect(nextKycStep(progress({ identity: "PASSED" }))).toBe("COMPLETE_LIVENESS");
    expect(nextKycStep(progress({ identity: "PASSED", liveness: "FAILED", livenessAttempts: 1 }))).toBe(
      "COMPLETE_LIVENESS",
    );
  });

  it("stops asking for action once approved or rejected", () => {
    expect(nextKycStep(progress({ identity: "PASSED", liveness: "PASSED" }))).toBe("NONE");
    expect(
      nextKycStep(
        progress({
          identity: "PASSED",
          liveness: "FAILED",
          livenessAttempts: MAX_LIVENESS_ATTEMPTS,
        }),
      ),
    ).toBe("CONTACT_SUPPORT");
    expect(nextKycStep(progress({ identity: "PENDING_REVIEW" }))).toBe("AWAIT_REVIEW");
    expect(
      nextKycStep(progress({ identity: "PASSED", liveness: "PASSED", reverificationRequired: true })),
    ).toBe("RESTART_VERIFICATION");
  });
});

describe("gates", () => {
  it("only APPROVED unlocks restricted actions", () => {
    expect(isKycApproved("APPROVED")).toBe(true);
    for (const status of [
      "NOT_STARTED",
      "IN_PROGRESS",
      "PENDING_REVIEW",
      "ACTION_REQUIRED",
      "REJECTED",
      "REVERIFICATION_REQUIRED",
    ] as const) {
      expect(isKycApproved(status)).toBe(false);
      expect(canPerformRestrictedActions(status)).toBe(false);
    }
    expect(canPerformRestrictedActions("APPROVED")).toBe(true);
  });
});
