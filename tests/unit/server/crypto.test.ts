import { randomBytes } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  decryptSecret,
  encryptSecret,
  hashIdentifier,
  keyFromBase64,
  maskLast4,
  randomKeyBase64,
} from "@/server/security/crypto";

const key = randomBytes(32);
const otherKey = randomBytes(32);

describe("hashIdentifier", () => {
  it("is deterministic and normalises whitespace", () => {
    expect(hashIdentifier("7012 345 6789", key)).toBe(hashIdentifier("70123456789", key));
  });

  it("is keyed and does not contain the raw identifier", () => {
    const hash = hashIdentifier("70123456789", key);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("70123456789");
    expect(hashIdentifier("70123456789", otherKey)).not.toBe(hash);
  });

  it("rejects keys that are not 32 bytes", () => {
    expect(() => keyFromBase64(Buffer.from("short").toString("base64"))).toThrow();
    expect(() => keyFromBase64("!!!not-base64!!!")).toThrow();
  });
});

describe("maskLast4", () => {
  it("returns only the last four digits", () => {
    expect(maskLast4("70123456789")).toBe("6789");
    expect(maskLast4("+234 701 234 5678")).toBe("5678");
  });

  it("rejects values without four digits", () => {
    expect(() => maskLast4("12")).toThrow();
  });
});

describe("encryptSecret / decryptSecret", () => {
  it("round-trips UTF-8 plaintext", () => {
    const payload = encryptSecret("70123456789", key);
    expect(payload.startsWith("v1:")).toBe(true);
    expect(payload).not.toContain("70123456789");
    expect(decryptSecret(payload, key)).toBe("70123456789");
  });

  it("uses a fresh IV every time", () => {
    expect(encryptSecret("same", key)).not.toBe(encryptSecret("same", key));
  });

  it("rejects a wrong key", () => {
    const payload = encryptSecret("secret", key);
    expect(() => decryptSecret(payload, otherKey)).toThrow();
  });

  it("rejects tampering", () => {
    const payload = encryptSecret("secret", key);
    const parts = payload.split(":");
    const ciphertext = Buffer.from(parts[3] ?? "", "base64");
    ciphertext[0] = (ciphertext[0] ?? 0) ^ 0xff;
    parts[3] = ciphertext.toString("base64");
    expect(() => decryptSecret(parts.join(":"), key)).toThrow();
  });

  it("rejects malformed payloads", () => {
    expect(() => decryptSecret("nope", key)).toThrow();
    expect(() => decryptSecret("v2:a:b:c", key)).toThrow();
  });

  it("produces base64 keys usable by keyFromBase64", () => {
    expect(keyFromBase64(randomKeyBase64()).length).toBe(32);
  });
});
