import "server-only";

import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = "v1";

export function keyFromBase64(value: string): Buffer {
  const key = Buffer.from(value, "base64");
  if (key.length !== KEY_BYTES) {
    throw new Error(`encryption/HMAC key must decode to ${KEY_BYTES} bytes`);
  }
  return key;
}

export function randomKeyBase64(): string {
  return randomBytes(KEY_BYTES).toString("base64");
}

/** Keyed HMAC-SHA256 for identity dedupe. Raw BVN/NIN is never stored. */
export function hashIdentifier(value: string, key: Buffer | string): string {
  const normalized = value.replaceAll(/\s/g, "");
  const secret = typeof key === "string" ? keyFromBase64(key) : key;
  return createHmac("sha256", secret).update(normalized, "utf8").digest("hex");
}

/** Last four digits only, for display. */
export function maskLast4(value: string): string {
  const digits = value.replaceAll(/\D/g, "");
  if (digits.length < 4) throw new RangeError("identifier must contain at least four digits");
  return digits.slice(-4);
}

/**
 * AES-256-GCM at rest. Format: `v1:<iv b64>:<tag b64>:<ciphertext b64>`.
 * Used only for the identity number between the identity and liveness steps;
 * it is cleared as soon as the flow reaches a terminal state.
 */
export function encryptSecret(plaintext: string, key: Buffer | string): string {
  const secret = typeof key === "string" ? keyFromBase64(key) : key;
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", secret, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}:${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export function decryptSecret(payload: string, key: Buffer | string): string {
  const secret = typeof key === "string" ? keyFromBase64(key) : key;
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("unsupported encrypted payload");
  }
  const iv = Buffer.from(parts[1] ?? "", "base64");
  const tag = Buffer.from(parts[2] ?? "", "base64");
  const ciphertext = Buffer.from(parts[3] ?? "", "base64");
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error("malformed encrypted payload");
  }
  const decipher = createDecipheriv("aes-256-gcm", secret, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
