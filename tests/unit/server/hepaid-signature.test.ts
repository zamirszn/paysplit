import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import { verifyHePaidSignature } from "@/server/webhooks/hepaid-signature";

const SECRET = "whsec_test_example";
const BODY = JSON.stringify({ id: "evt_1", type: "ping", data: {} });
const NOW = 1_800_000_000;

function sign(body: string, secret = SECRET, timestamp = NOW): string {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

describe("verifyHePaidSignature", () => {
  it("accepts a fresh valid signature over the raw body", () => {
    expect(verifyHePaidSignature(BODY, sign(BODY), SECRET, { nowSeconds: NOW })).toBe(true);
  });

  it("rejects a tampered body", () => {
    const header = sign(BODY);
    expect(
      verifyHePaidSignature(BODY.replace("evt_1", "evt_2"), header, SECRET, { nowSeconds: NOW }),
    ).toBe(false);
  });

  it("rejects the wrong secret", () => {
    expect(
      verifyHePaidSignature(BODY, sign(BODY, "whsec_other"), SECRET, { nowSeconds: NOW }),
    ).toBe(false);
  });

  it("rejects stale timestamps outside the tolerance", () => {
    expect(
      verifyHePaidSignature(BODY, sign(BODY, SECRET, NOW - 301), SECRET, { nowSeconds: NOW }),
    ).toBe(false);
    expect(
      verifyHePaidSignature(BODY, sign(BODY, SECRET, NOW - 300), SECRET, { nowSeconds: NOW }),
    ).toBe(true);
  });

  it("rejects malformed headers", () => {
    for (const header of [null, "", "v1=deadbeef", "t=abc,v1=00", "t=1800000000", "t=1800000000,v1=zz"]) {
      expect(verifyHePaidSignature(BODY, header, SECRET, { nowSeconds: NOW })).toBe(false);
    }
  });

  it("accepts a valid signature among several candidates", () => {
    const valid = sign(BODY).split("v1=")[1];
    const header = `t=${NOW},v1=${"0".repeat(64)},v1=${valid}`;
    expect(verifyHePaidSignature(BODY, header, SECRET, { nowSeconds: NOW })).toBe(true);
  });
});
