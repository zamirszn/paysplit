import { createHmac, timingSafeEqual } from "node:crypto";

export const HEPAID_SIGNATURE_TOLERANCE_SECONDS = 300;

export interface SignatureVerificationOptions {
  /** Unix seconds; injectable for tests. */
  nowSeconds?: number;
  toleranceSeconds?: number;
}

function parseSignatureHeader(header: string): { timestamp?: string; signatures: string[] } {
  const parts = header.split(",");
  let timestamp: string | undefined;
  const signatures: string[] = [];

  for (const part of parts) {
    const [rawKey, ...rest] = part.trim().split("=");
    const value = rest.join("=");
    if (rawKey === "t") timestamp = value;
    else if (rawKey === "v1" && value) signatures.push(value);
  }

  return { timestamp, signatures };
}

/**
 * Verify HePaid's `HePaid-Signature: t=<unix>,v1=<hex>` header. The signature
 * covers the raw request bytes (`{t}.{rawBody}`), so callers must pass the
 * unmodified body text. Returns false for anything malformed.
 */
export function verifyHePaidSignature(
  rawBody: string,
  header: string | null | undefined,
  secret: string,
  options: SignatureVerificationOptions = {},
): boolean {
  if (!header || !secret) return false;

  const { timestamp, signatures } = parseSignatureHeader(header);
  if (!timestamp || signatures.length === 0) return false;
  if (!/^\d+$/.test(timestamp)) return false;

  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = options.toleranceSeconds ?? HEPAID_SIGNATURE_TOLERANCE_SECONDS;
  // Reject stale timestamps to bound replay; provider retries are within 10m.
  if (Math.abs(now - Number(timestamp)) > tolerance) return false;

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest();

  for (const candidate of signatures) {
    if (!/^[0-9a-fA-F]{64}$/.test(candidate)) continue;
    const provided = Buffer.from(candidate, "hex");
    if (provided.length === expected.length && timingSafeEqual(provided, expected)) {
      return true;
    }
  }

  return false;
}
