import "server-only";

import { getPaymentProvider } from "@/server/adapters/hepaid/provider";
import type { Bank, PaymentProvider } from "@/server/ports/payment";
import {
  PaymentConfigurationError,
  PaymentUnavailableError,
} from "@/server/ports/payment";
import {
  ProviderConfigurationError,
  ProviderUnavailableError,
} from "@/server/services/errors";

const CACHE_TTL_MS = 24 * 60 * 60 * 1_000;

export interface BankServiceDeps {
  provider: PaymentProvider;
  now?: () => number;
}

export function createBankService({ provider, now = Date.now }: BankServiceDeps) {
  let cache: { at: number; banks: Bank[] } | undefined;

  return {
    async list(): Promise<Bank[]> {
      if (cache && now() - cache.at < CACHE_TTL_MS) return cache.banks;

      try {
        const banks = await provider.listBanks();
        const sorted = [...banks].sort((a, b) => a.name.localeCompare(b.name));
        cache = { at: now(), banks: sorted };
        return sorted;
      } catch (error) {
        if (error instanceof PaymentConfigurationError) {
          throw new ProviderConfigurationError("Bank lookup is not configured yet.");
        }
        if (error instanceof PaymentUnavailableError) {
          throw new ProviderUnavailableError("The bank list is temporarily unavailable.");
        }
        throw error;
      }
    },
  };
}

export type BankService = ReturnType<typeof createBankService>;

let defaultService: BankService | undefined;

export function getBankService(): BankService {
  defaultService ??= createBankService({
    provider: {
      createVirtualAccount: (input, key) =>
        getPaymentProvider().createVirtualAccount(input, key),
      getVirtualAccount: (reference) => getPaymentProvider().getVirtualAccount(reference),
      listBanks: () => getPaymentProvider().listBanks(),
      resolveBankAccount: (input) => getPaymentProvider().resolveBankAccount(input),
      transfer: (input, key) => getPaymentProvider().transfer(input, key),
      getTransfer: (reference) => getPaymentProvider().getTransfer(reference),
    },
  });
  return defaultService;
}
