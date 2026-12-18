import "server-only";

import { requireHePaidCredentials } from "@/server/config/env";
import {
  type PaymentProvider,
  PaymentConfigurationError,
} from "@/server/ports/payment";
import { createHePaidAdapter } from "@/server/adapters/hepaid";

let instance: PaymentProvider | undefined;
let testInstance: PaymentProvider | undefined;

/** Test-only replacement. Fakes are wired only by automated tests. */
export function setPaymentProviderForTests(provider: PaymentProvider | undefined): void {
  testInstance = provider;
}

/**
 * Lazy production provider. Credentials are read at first use, so importing
 * routes never requires provider secrets (build/test safe).
 */
export function getPaymentProvider(): PaymentProvider {
  if (testInstance) return testInstance;
  if (!instance) {
    try {
      instance = createHePaidAdapter(requireHePaidCredentials());
    } catch {
      throw new PaymentConfigurationError("HePaid credentials are not configured.");
    }
  }
  return instance;
}

/** Test-only reset. */
export function resetPaymentProviderForTests(): void {
  instance = undefined;
}
