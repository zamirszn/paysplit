import { describe, expect, it, vi } from "vitest";

import { createHePaidAdapter } from "@/server/adapters/hepaid";
import {
  PaymentConfigurationError,
  PaymentRejectedError,
  PaymentUnavailableError,
} from "@/server/ports/payment";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const ACTIVE_BODY = {
  success: true,
  data: {
    id: "va_1",
    reference: "user_1",
    status: "Active",
    currency: "NGN",
    accountName: "ADA LOVELACE",
    accounts: [
      {
        bankCode: "035",
        bankName: "Wema Bank",
        accountNumber: "8012345678",
        accountName: "PAYSPLIT / ADA LOVELACE",
      },
    ],
    failureReason: null,
  },
  error: null,
};

describe("HePaid adapter — virtual accounts", () => {
  it("creates a virtual account with auth, idempotency and identity", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, ACTIVE_BODY));
    const provider = createHePaidAdapter({
      baseUrl: "https://hepaid.test/v1/",
      secretKey: "hp_test_sk_example",
      fetchImpl,
    });

    const result = await provider.createVirtualAccount(
      {
        reference: "user_1",
        customer: { email: "ada@example.com", name: "Ada Lovelace", externalId: "1" },
        accountName: "ADA LOVELACE",
        currency: "NGN",
        identity: { type: "BVN", number: "22222222222" },
        metadata: { userId: "1" },
      },
      "va:1",
    );

    expect(result).toMatchObject({
      providerRef: "va_1",
      reference: "user_1",
      status: "ACTIVE",
      bankCode: "035",
      bankName: "Wema Bank",
      accountNumber: "8012345678",
    });

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://hepaid.test/v1/virtual-accounts");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer hp_test_sk_example");
    expect(headers["Idempotency-Key"]).toBe("va:1");
    expect(JSON.parse(String(init.body))).toMatchObject({
      reference: "user_1",
      identity: { type: "BVN", number: "22222222222" },
    });
  });

  it("keeps a pending account without details pending", async () => {
    const provider = createHePaidAdapter({
      baseUrl: "https://hepaid.test/v1",
      secretKey: "hp_test_sk_example",
      fetchImpl: async () =>
        jsonResponse(200, {
          success: true,
          data: { id: "va_1", reference: "user_1", status: "Pending", accounts: [] },
        }),
    });

    const result = await provider.createVirtualAccount(
      {
        reference: "user_1",
        customer: { email: "a@b.co", name: "Ada", externalId: "1" },
        accountName: "ADA",
        currency: "NGN",
        identity: { type: "NIN", number: "70123456789" },
      },
      "va:1",
    );
    expect(result.status).toBe("PENDING");
    expect(result.accountNumber).toBeUndefined();
  });

  it("refuses an active account without payable details", async () => {
    const provider = createHePaidAdapter({
      baseUrl: "https://hepaid.test/v1",
      secretKey: "hp_test_sk_example",
      fetchImpl: async () =>
        jsonResponse(200, {
          success: true,
          data: { id: "va_1", reference: "user_1", status: "Active", accounts: [] },
        }),
    });

    await expect(
      provider.createVirtualAccount(
        {
          reference: "user_1",
          customer: { email: "a@b.co", name: "Ada", externalId: "1" },
          accountName: "ADA",
          currency: "NGN",
          identity: { type: "NIN", number: "70123456789" },
        },
        "va:1",
      ),
    ).rejects.toBeInstanceOf(PaymentUnavailableError);
  });

  it("classifies credential, retryable and definitive failures", async () => {
    const cases: Array<[number, unknown, unknown]> = [
      [401, { success: false, error: { code: "unauthorized" } }, PaymentConfigurationError],
      [429, { success: false, error: { code: "rate_limited" } }, PaymentUnavailableError],
      [503, { success: false, error: { code: "gateway_unavailable" } }, PaymentUnavailableError],
      [422, { success: false, error: { code: "gateway_refused" } }, PaymentRejectedError],
      [
        409,
        { success: false, error: { code: "idempotency_in_progress" } },
        PaymentUnavailableError,
      ],
    ];

    for (const [status, body, expected] of cases) {
      const provider = createHePaidAdapter({
        baseUrl: "https://hepaid.test/v1",
        secretKey: "hp_test_sk_example",
        fetchImpl: async () => jsonResponse(status, body),
      });
      await expect(
        provider.getVirtualAccount("user_1"),
      ).rejects.toBeInstanceOf(expected as never);
    }
  });

  it("fetches an account by URL-encoded reference", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, ACTIVE_BODY));
    const provider = createHePaidAdapter({
      baseUrl: "https://hepaid.test/v1",
      secretKey: "hp_test_sk_example",
      fetchImpl,
    });

    await provider.getVirtualAccount("user_1");
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://hepaid.test/v1/virtual-accounts/user_1",
      expect.objectContaining({ method: "GET" }),
    );
  });
});
