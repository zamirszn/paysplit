import { describe, expect, it } from "vitest";

import { createDojahAdapter } from "@/server/adapters/dojah";
import { VerificationConfigurationError } from "@/server/ports/verification";

import bvnFull from "../../fixtures/dojah/kyc-bvn-full.json";
import bvnVerify from "../../fixtures/dojah/kyc-bvn-verify.json";
import liveness from "../../fixtures/dojah/liveness.json";
import nin from "../../fixtures/dojah/kyc-nin.json";

const CONFIG = {
  baseUrl: "https://sandbox.dojah.io",
  appId: "app-test",
  secretKey: "test-secret",
};

interface Call {
  url: string;
  init: RequestInit;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function fakeFetch(queue: Array<Response | Error>): {
  fetchImpl: typeof fetch;
  calls: Call[];
} {
  const calls: Call[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    const next = queue.shift();
    if (!next) throw new Error("fake fetch ran out of responses");
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
  return { fetchImpl, calls };
}

function adapterWith(queue: Array<Response | Error>) {
  const fake = fakeFetch(queue);
  return {
    adapter: createDojahAdapter({ ...CONFIG, fetchImpl: fake.fetchImpl }),
    calls: fake.calls,
  };
}

describe("Dojah adapter — identity lookup", () => {
  it("calls the documented NIN endpoint with raw auth headers", async () => {
    const { adapter, calls } = adapterWith([jsonResponse(nin)]);

    const result = await adapter.lookupIdentity({ idType: "NIN", idNumber: "70123456789" });

    expect(result.status).toBe("FOUND");
    expect(calls[0]?.url).toBe("https://sandbox.dojah.io/api/v1/kyc/nin?nin=70123456789");
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("test-secret");
    expect(headers.Authorization).not.toMatch(/Bearer/);
    expect(headers.AppId).toBe("app-test");
  });

  it("calls the BVN full endpoint", async () => {
    const { adapter, calls } = adapterWith([jsonResponse(bvnFull)]);
    const result = await adapter.lookupIdentity({ idType: "BVN", idNumber: "22222222222" });
    expect(result.status).toBe("FOUND");
    expect(calls[0]?.url).toBe("https://sandbox.dojah.io/api/v1/kyc/bvn/full?bvn=22222222222");
  });

  it("maps 404 to NOT_FOUND and 429 to RETRYABLE", async () => {
    const notFound = adapterWith([jsonResponse({}, 404)]);
    expect((await notFound.adapter.lookupIdentity({ idType: "NIN", idNumber: "70123456789" })).status).toBe(
      "NOT_FOUND",
    );

    const throttled = adapterWith([jsonResponse({}, 429)]);
    expect((await throttled.adapter.lookupIdentity({ idType: "NIN", idNumber: "70123456789" })).status).toBe(
      "RETRYABLE",
    );
  });

  it("treats an empty entity as not found", async () => {
    const { adapter } = adapterWith([jsonResponse({ entity: {} })]);
    expect((await adapter.lookupIdentity({ idType: "NIN", idNumber: "70123456789" })).status).toBe(
      "NOT_FOUND",
    );
  });

  it("throws a configuration error on 401 without echoing the key", async () => {
    const { adapter } = adapterWith([jsonResponse({}, 401)]);
    await expect(adapter.lookupIdentity({ idType: "NIN", idNumber: "70123456789" })).rejects.toBeInstanceOf(
      VerificationConfigurationError,
    );
    try {
      await adapter.lookupIdentity({ idType: "NIN", idNumber: "70123456789" });
    } catch (error) {
      expect(String(error)).not.toContain("test-secret");
    }
  });

  it("maps network failures to RETRYABLE", async () => {
    const { adapter } = adapterWith([new Error("ECONNRESET")]);
    expect((await adapter.lookupIdentity({ idType: "NIN", idNumber: "70123456789" })).status).toBe(
      "RETRYABLE",
    );
  });
});

describe("Dojah adapter — liveness + face match", () => {
  it("passes only when liveness and face match both pass", async () => {
    const { adapter, calls } = adapterWith([jsonResponse(liveness), jsonResponse(bvnVerify)]);

    const result = await adapter.checkLiveness({
      idType: "BVN",
      idNumber: "22222222222",
      selfieBase64: "c2VsZmll",
    });

    expect(result).toMatchObject({
      status: "PASSED",
      livenessPassed: true,
      faceMatched: true,
      confidence: 99.99,
    });
    expect(calls).toHaveLength(2);
    expect(calls[1]?.url).toBe("https://sandbox.dojah.io/api/v1/kyc/bvn/verify");
    const body = JSON.parse(String(calls[1]?.init.body)) as Record<string, unknown>;
    expect(body.bvn).toBe("22222222222");
    expect(body.selfie_image).toBe("c2VsZmll");
    expect(body.threshold).toBe(90);
  });

  it("uses the NIN verify endpoint for NIN", async () => {
    const verifyNin = {
      entity: { selfie_verification: { confidence_value: 97.5, match: true } },
    };
    const { adapter, calls } = adapterWith([jsonResponse(liveness), jsonResponse(verifyNin)]);

    const result = await adapter.checkLiveness({
      idType: "NIN",
      idNumber: "70123456789",
      selfieBase64: "c2VsZmll",
    });

    expect(result.status).toBe("PASSED");
    expect(calls[1]?.url).toBe("https://sandbox.dojah.io/api/v1/kyc/nin/verify");
  });

  it("fails without calling face match when the selfie is not live", async () => {
    const deadSelfie = {
      entity: { face: { face_detected: false, multiface_detected: false }, liveness: { liveness_check: false } },
    };
    const { adapter, calls } = adapterWith([jsonResponse(deadSelfie)]);

    const result = await adapter.checkLiveness({
      idType: "NIN",
      idNumber: "70123456789",
      selfieBase64: "c2VsZmll",
    });

    expect(result).toMatchObject({ status: "FAILED", livenessPassed: false, faceMatched: false });
    expect(calls).toHaveLength(1);
  });

  it("fails on a face mismatch or below-threshold confidence", async () => {
    const mismatch = adapterWith([
      jsonResponse(liveness),
      jsonResponse({ entity: { selfie_verification: { confidence_value: 99, match: false } } }),
    ]);
    expect(
      (
        await mismatch.adapter.checkLiveness({
          idType: "NIN",
          idNumber: "70123456789",
          selfieBase64: "c2VsZmll",
        })
      ).status,
    ).toBe("FAILED");

    const lowConfidence = adapterWith([
      jsonResponse(liveness),
      jsonResponse({ entity: { selfie_verification: { confidence_value: 80, match: true } } }),
    ]);
    expect(
      (
        await lowConfidence.adapter.checkLiveness({
          idType: "NIN",
          idNumber: "70123456789",
          selfieBase64: "c2VsZmll",
        })
      ).status,
    ).toBe("FAILED");
  });

  it("returns RETRYABLE when the face-match call has a retryable provider error", async () => {
    const { adapter } = adapterWith([jsonResponse(liveness), jsonResponse({}, 424)]);
    const result = await adapter.checkLiveness({
      idType: "NIN",
      idNumber: "70123456789",
      selfieBase64: "c2VsZmll",
    });
    expect(result.status).toBe("RETRYABLE");
    expect(result.livenessPassed).toBe(true);
  });
});
