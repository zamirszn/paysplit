import "server-only";

import {
  type IdentityLookupInput,
  type IdentityLookupResult,
  type LivenessInput,
  type LivenessResult,
  type VerificationProvider,
  VerificationConfigurationError,
} from "@/server/ports/verification";

export interface DojahConfig {
  baseUrl: string;
  appId: string;
  secretKey: string;
  timeoutMs?: number;
  /** Face-match confidence threshold, 50-100 (Dojah default 90). */
  matchThreshold?: number;
  fetchImpl?: typeof fetch;
}

interface DojahIdentityEntity {
  [key: string]: unknown;
}

interface DojahLookupBody {
  entity?: DojahIdentityEntity;
  reference_id?: string;
}

interface DojahLivenessBody {
  entity?: {
    face?: {
      face_detected?: boolean;
      multiface_detected?: boolean;
    };
    liveness?: {
      liveness_check?: boolean;
      liveness_probability?: number;
    };
  };
  reference_id?: string;
}

interface DojahVerifyBody {
  entity?: {
    selfie_verification?: {
      confidence_value?: number;
      match?: boolean;
    };
  };
  reference_id?: string;
}

const RETRYABLE_STATUSES = new Set([408, 424, 425, 429, 500, 502, 503, 504]);
const CONFIGURATION_STATUSES = new Set([401, 402, 403]);

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, "")}${path}`;
}

/**
 * Dojah adapter using the documented direct REST endpoints (see
 * docs/provider-notes/dojah.md). NIN/BVN and selfies never appear in errors or
 * logs; callers receive only normalised outcomes.
 */
export function createDojahAdapter(config: DojahConfig): VerificationProvider {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 15_000;
  const threshold = config.matchThreshold ?? 90;

  async function call(path: string, init: RequestInit): Promise<Response> {
    try {
      return await fetchImpl(joinUrl(config.baseUrl, path), {
        ...init,
        headers: {
          // Dojah expects the raw secret key, not a Bearer token.
          Authorization: config.secretKey,
          AppId: config.appId,
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new RetryableProviderError();
    }
  }

  async function readJson<T>(response: Response): Promise<T | null> {
    try {
      return (await response.json()) as T;
    } catch {
      return null;
    }
  }

  return {
    async lookupIdentity(input: IdentityLookupInput): Promise<IdentityLookupResult> {
      const path =
        input.idType === "NIN"
          ? `/api/v1/kyc/nin?nin=${encodeURIComponent(input.idNumber)}`
          : `/api/v1/kyc/bvn/full?bvn=${encodeURIComponent(input.idNumber)}`;

      let response: Response;
      try {
        response = await call(path, { method: "GET" });
      } catch {
        return { status: "RETRYABLE" };
      }

      if (CONFIGURATION_STATUSES.has(response.status)) {
        throw new VerificationConfigurationError(
          "The identity provider rejected our credentials or is not funded.",
        );
      }
      if (response.status === 404) return { status: "NOT_FOUND" };
      if (RETRYABLE_STATUSES.has(response.status)) return { status: "RETRYABLE" };
      if (!response.ok) return { status: "RETRYABLE" };

      const body = await readJson<DojahLookupBody>(response);
      if (!body) return { status: "RETRYABLE" };

      const entity = body.entity;
      if (!entity || typeof entity !== "object" || Object.keys(entity).length === 0) {
        return { status: "NOT_FOUND" };
      }
      return { status: "FOUND", providerReference: body.reference_id };
    },

    async checkLiveness(input: LivenessInput): Promise<LivenessResult> {
      // Step 1: is the selfie a live face?
      let livenessResponse: Response;
      try {
        livenessResponse = await call("/api/v1/ml/liveness", {
          method: "POST",
          body: JSON.stringify({ image: input.selfieBase64 }),
        });
      } catch {
        return {
          status: "RETRYABLE",
          livenessPassed: false,
          faceMatched: false,
          failureReason: "PROVIDER_UNAVAILABLE",
        };
      }

      if (CONFIGURATION_STATUSES.has(livenessResponse.status)) {
        throw new VerificationConfigurationError(
          "The identity provider rejected our credentials or is not funded.",
        );
      }
      if (RETRYABLE_STATUSES.has(livenessResponse.status)) {
        return {
          status: "RETRYABLE",
          livenessPassed: false,
          faceMatched: false,
          failureReason: "PROVIDER_UNAVAILABLE",
        };
      }
      if (!livenessResponse.ok) {
        return {
          status: "FAILED",
          livenessPassed: false,
          faceMatched: false,
          failureReason: "LIVENESS_FAILED",
        };
      }

      const livenessBody = await readJson<DojahLivenessBody>(livenessResponse);
      if (!livenessBody) {
        return {
          status: "RETRYABLE",
          livenessPassed: false,
          faceMatched: false,
          failureReason: "PROVIDER_UNAVAILABLE",
        };
      }
      const livenessPassed =
        livenessBody.entity?.liveness?.liveness_check === true &&
        livenessBody.entity?.face?.face_detected === true &&
        livenessBody.entity?.face?.multiface_detected !== true;

      if (!livenessPassed) {
        return {
          status: "FAILED",
          livenessPassed: false,
          faceMatched: false,
          failureReason: "LIVENESS_FAILED",
          providerReference: livenessBody.reference_id,
        };
      }

      // Step 2: does the live selfie match the identity record?
      const verifyPath = input.idType === "NIN" ? "/api/v1/kyc/nin/verify" : "/api/v1/kyc/bvn/verify";
      const verifyKey = input.idType === "NIN" ? "nin" : "bvn";

      let verifyResponse: Response;
      try {
        verifyResponse = await call(verifyPath, {
          method: "POST",
          body: JSON.stringify({
            [verifyKey]: input.idNumber,
            selfie_image: input.selfieBase64,
            threshold,
          }),
        });
      } catch {
        return {
          status: "RETRYABLE",
          livenessPassed: true,
          faceMatched: false,
          failureReason: "PROVIDER_UNAVAILABLE",
        };
      }

      if (CONFIGURATION_STATUSES.has(verifyResponse.status)) {
        throw new VerificationConfigurationError(
          "The identity provider rejected our credentials or is not funded.",
        );
      }
      if (verifyResponse.status === 404) {
        return {
          status: "FAILED",
          livenessPassed: true,
          faceMatched: false,
          failureReason: "IDENTITY_NOT_FOUND",
        };
      }
      if (RETRYABLE_STATUSES.has(verifyResponse.status)) {
        return {
          status: "RETRYABLE",
          livenessPassed: true,
          faceMatched: false,
          failureReason: "PROVIDER_UNAVAILABLE",
        };
      }
      if (!verifyResponse.ok) {
        return {
          status: "FAILED",
          livenessPassed: true,
          faceMatched: false,
          failureReason: "FACE_MISMATCH",
        };
      }

      const verifyBody = await readJson<DojahVerifyBody>(verifyResponse);
      if (!verifyBody) {
        return {
          status: "RETRYABLE",
          livenessPassed: true,
          faceMatched: false,
          failureReason: "PROVIDER_UNAVAILABLE",
        };
      }
      const match = verifyBody.entity?.selfie_verification?.match === true;
      const confidence = verifyBody.entity?.selfie_verification?.confidence_value;

      if (!match || typeof confidence !== "number" || confidence < threshold) {
        return {
          status: "FAILED",
          livenessPassed: true,
          faceMatched: false,
          confidence: typeof confidence === "number" ? confidence : undefined,
          failureReason: "FACE_MISMATCH",
          providerReference: verifyBody.reference_id,
        };
      }

      return {
        status: "PASSED",
        livenessPassed: true,
        faceMatched: true,
        confidence,
        providerReference: verifyBody.reference_id,
      };
    },
  };
}

class RetryableProviderError extends Error {
  constructor() {
    super("identity provider is temporarily unavailable");
    this.name = "RetryableProviderError";
  }
}
