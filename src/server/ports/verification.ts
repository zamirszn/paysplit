export type KycIdType = "NIN" | "BVN";

export interface IdentityLookupInput {
  idType: KycIdType;
  idNumber: string;
}

export type IdentityLookupOutcome = "FOUND" | "NOT_FOUND" | "RETRYABLE";

export interface IdentityLookupResult {
  status: IdentityLookupOutcome;
  providerReference?: string;
}

export interface LivenessInput {
  idType: KycIdType;
  idNumber: string;
  /** Base64 JPEG/PNG captured in the browser. Never logged or persisted. */
  selfieBase64: string;
}

export type LivenessOutcome = "PASSED" | "FAILED" | "RETRYABLE";

export interface LivenessResult {
  status: LivenessOutcome;
  livenessPassed: boolean;
  faceMatched: boolean;
  confidence?: number;
  failureReason?: string;
  providerReference?: string;
}

export interface VerificationProvider {
  lookupIdentity(input: IdentityLookupInput): Promise<IdentityLookupResult>;
  checkLiveness(input: LivenessInput): Promise<LivenessResult>;
}

/** Provider misconfiguration or operational failure (bad key, unfunded wallet). */
export class VerificationConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VerificationConfigurationError";
  }
}
