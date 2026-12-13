import { describe, expect, it } from "vitest";

import { createBankService } from "@/server/services/banks";
import {
  type PaymentProvider,
  PaymentUnavailableError,
} from "@/server/ports/payment";
import { ProviderUnavailableError } from "@/server/services/errors";

function providerWith(listBanks: PaymentProvider["listBanks"]): PaymentProvider {
  return {
    createVirtualAccount: async () => {
      throw new Error("not used");
    },
    getVirtualAccount: async () => {
      throw new Error("not used");
    },
    listBanks,
    resolveBankAccount: async () => {
      throw new Error("not used");
    },
    transfer: async () => {
      throw new Error("not used");
    },
    getTransfer: async () => {
      throw new Error("not used");
    },
  };
}

describe("bank service", () => {
  it("sorts and caches the bank list", async () => {
    let calls = 0;
    let now = 1_000;
    const service = createBankService({
      provider: providerWith(async () => {
        calls += 1;
        return [
          { code: "058", name: "GTBank" },
          { code: "035", name: "Wema Bank" },
        ];
      }),
      now: () => now,
    });

    expect((await service.list()).map((bank) => bank.name)).toEqual(["GTBank", "Wema Bank"]);
    expect((await service.list()).map((bank) => bank.name)).toEqual(["GTBank", "Wema Bank"]);
    expect(calls).toBe(1);

    now += 24 * 60 * 60 * 1_000 + 1;
    await service.list();
    expect(calls).toBe(2);
  });

  it("maps provider failures to a service error", async () => {
    const service = createBankService({
      provider: providerWith(async () => {
        throw new PaymentUnavailableError("down");
      }),
    });
    await expect(service.list()).rejects.toBeInstanceOf(ProviderUnavailableError);
  });
});
