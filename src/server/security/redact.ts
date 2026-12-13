const SENSITIVE_KEY =
  /(bvn|nin|password|passcode|token|secret|authorization|cookie|selfie|account_?number|apikey|api_?key|id_?number|idnumber|otp)/i;

const MAX_DEPTH = 6;

function redactValue(value: unknown, depth: number): unknown {
  if (depth > MAX_DEPTH) return "[TRUNCATED]";
  if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1));
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      result[key] = SENSITIVE_KEY.test(key) ? "[REDACTED]" : redactValue(inner, depth + 1);
    }
    return result;
  }
  return value;
}

/**
 * Deep-copies a metadata object, replacing values whose key names indicate PII
 * or secrets. Used before audit-log and structured-log writes.
 */
export function redactMetadata(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!metadata) return {};
  return redactValue(metadata, 0) as Record<string, unknown>;
}

/** True when a key name is considered sensitive. Exported for tests/policies. */
export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key);
}
