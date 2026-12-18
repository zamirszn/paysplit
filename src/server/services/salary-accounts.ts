import "server-only";

import { and, eq } from "drizzle-orm";

import { env } from "@/server/config/env";
import { getPaymentProvider } from "@/server/adapters/hepaid/provider";
import { writeAuditLog } from "@/server/audit/log";
import { getDb } from "@/server/db/client";
import { ledgerAccounts } from "@/server/db/schema/ledger";
import { kycVerifications } from "@/server/db/schema/kyc";
import { users } from "@/server/db/schema/auth";
import {
  virtualAccounts,
  type VirtualAccount,
} from "@/server/db/schema/payments";
import type { AppDb } from "@/server/db/types";
import { getAccountBalance } from "@/server/ledger/balances";
import {
  type PaymentProvider,
  type ProviderVirtualAccount,
  PaymentConfigurationError,
  PaymentRejectedError,
} from "@/server/ports/payment";
import { getLogger } from "@/server/logging/logger";
import { consumeRateLimit } from "@/server/security/rate-limit";
import { decryptSecret } from "@/server/security/crypto";
import {
  EmailVerificationRequiredError,
  KycFlowError,
  KycRequiredError,
  ProviderConfigurationError,
  ProviderUnavailableError,
  RateLimitError,
} from "@/server/services/errors";
import { getEligibility } from "@/server/services/eligibility";

export interface SalaryAccountView {
  account:
    | {
        id: string;
        bankCode: string | null;
        bankName: string | null;
        accountNumber: string | null;
        accountName: string | null;
        status: string;
        currency: string;
      }
    | null;
  balanceMinor: string;
  currency: "NGN";
}

export interface SalaryAccountServiceDeps {
  db: AppDb;
  provider: PaymentProvider;
  encryptionKey: string;
  /** Bounded polling while the provider reserves the account. */
  pollAttempts?: number;
  pollDelayMs?: number;
}

const PROVISION_RATE_LIMIT = { limit: 5, windowSeconds: 60 * 60 };

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toView(row: VirtualAccount | null, balanceMinor = 0n): SalaryAccountView {
  return {
    account: row
      ? {
          id: row.id,
          bankCode: row.bankCode,
          bankName: row.bankName,
          accountNumber: row.accountNumber,
          accountName: row.accountName,
          status: row.status,
          currency: row.currency,
        }
      : null,
    balanceMinor: balanceMinor.toString(),
    currency: "NGN",
  };
}

export function createSalaryAccountService(deps: SalaryAccountServiceDeps) {
  const { db, provider, encryptionKey } = deps;
  const pollAttempts = deps.pollAttempts ?? 4;
  const pollDelayMs = deps.pollDelayMs ?? 1_000;

  async function findByUser(userId: string): Promise<VirtualAccount | null> {
    const [row] = await db
      .select()
      .from(virtualAccounts)
      .where(eq(virtualAccounts.userId, userId))
      .limit(1);
    return row ?? null;
  }

  async function persistProvisioned(
    userId: string,
    result: ProviderVirtualAccount,
    action: string,
  ): Promise<VirtualAccount> {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .insert(virtualAccounts)
        .values({
          userId,
          provider: "hepaid",
          reference: result.reference,
          providerRef: result.providerRef,
          currency: "NGN",
          bankCode: result.bankCode ?? null,
          bankName: result.bankName ?? null,
          accountNumber: result.accountNumber ?? null,
          accountName: result.accountName ?? null,
          status:
            result.status === "ACTIVE"
              ? "active"
              : result.status === "FAILED"
                ? "failed"
                : "pending",
          failureReason: result.failureReason ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: virtualAccounts.userId,
          set: {
            providerRef: result.providerRef,
            bankCode: result.bankCode ?? null,
            bankName: result.bankName ?? null,
            accountNumber: result.accountNumber ?? null,
            accountName: result.accountName ?? null,
            status:
              result.status === "ACTIVE"
                ? "active"
                : result.status === "FAILED"
                  ? "failed"
                  : "pending",
            failureReason: result.failureReason ?? null,
            updatedAt: new Date(),
          },
        })
        .returning();

      if (!row) throw new Error("virtual account could not be persisted");

      if (result.status !== "FAILED") {
        // The provider now owns the identity; we no longer need the ciphertext.
        await tx
          .update(kycVerifications)
          .set({ idEnc: null, updatedAt: new Date() })
          .where(eq(kycVerifications.userId, userId));
      }

      await writeAuditLog(tx, {
        action,
        actorUserId: userId,
        actorRole: "user",
        entityType: "virtual_account",
        entityId: row.id,
        metadata: {
          status: row.status,
          providerRef: row.providerRef,
          bank: row.bankName,
        },
      });

      return row;
    });
  }

  async function pollUntilSettled(result: ProviderVirtualAccount): Promise<ProviderVirtualAccount> {
    let current = result;
    for (let attempt = 0; attempt < pollAttempts && current.status === "PENDING"; attempt += 1) {
      await delay(pollDelayMs);
      try {
        current = await provider.getVirtualAccount(current.reference);
      } catch {
        // Keep the last known state; a reconciler/refresh will catch up.
        break;
      }
    }
    return current;
  }

  return {
    async getSalaryAccount(userId: string): Promise<SalaryAccountView> {
      const account = await findByUser(userId);

      const [ledgerAccount] = await db
        .select()
        .from(ledgerAccounts)
        .where(
          and(
            eq(ledgerAccounts.type, "USER_SALARY"),
            eq(ledgerAccounts.ownerUserId, userId),
          ),
        )
        .limit(1);

      const balance = ledgerAccount
        ? ((await getAccountBalance(db, ledgerAccount.id))?.balanceMinor ?? 0n)
        : 0n;

      return toView(account, balance);
    },

    async provision(userId: string): Promise<SalaryAccountView> {
      const eligibility = await getEligibility(db, userId);
      if (!eligibility.emailVerified) throw new EmailVerificationRequiredError();
      if (!eligibility.canUseFinancialFeatures) throw new KycRequiredError();

      const existing = await findByUser(userId);
      if (existing?.status === "active" || existing?.status === "failed") {
        return toView(existing);
      }
      if (existing?.status === "pending") {
        try {
          const refreshed = await provider.getVirtualAccount(existing.reference);
          const row = await persistProvisioned(userId, refreshed, "salary_account.refreshed");
          return toView(row);
        } catch {
          // Provider unavailable: keep showing the pending account.
          return toView(existing);
        }
      }

      const limit = await consumeRateLimit(db, `salary:provision:${userId}`, PROVISION_RATE_LIMIT);
      if (!limit.allowed) throw new RateLimitError(limit.retryAfterSeconds);

      const [kyc] = await db
        .select()
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, userId))
        .limit(1);

      if (!kyc || kyc.identityStatus !== "PASSED" || !kyc.idType) {
        throw new KycFlowError(
          "IDENTITY_REQUIRED",
          "Verify your identity before reserving your salary account.",
        );
      }
      if (!kyc.idEnc) {
        // The ciphertext is purged after the retention window or cleared once
        // provisioning succeeds; the approved status/hash/last4 remain, so a
        // fresh identity submission restores the encrypted copy.
        throw new KycFlowError(
          "IDENTITY_REVERIFICATION_REQUIRED",
          "For your security, your saved identity details are no longer available. Re-verify your identity to reserve your salary account.",
        );
      }

      let idNumber: string;
      try {
        idNumber = decryptSecret(kyc.idEnc, encryptionKey);
      } catch {
        throw new KycFlowError(
          "VERIFICATION_STATE_INVALID",
          "Your verification session has expired. Please re-verify your identity.",
        );
      }

      const [user] = await db
        .select({
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!user) throw new Error("user not found while provisioning");

      let result: ProviderVirtualAccount;
      try {
        result = await provider.createVirtualAccount(
          {
            reference: `user_${userId}`,
            customer: {
              email: user.email,
              name: `${user.firstName} ${user.lastName}`,
              externalId: userId,
            },
            accountName: `${user.firstName} ${user.lastName}`.toUpperCase().slice(0, 100),
            currency: "NGN",
            identity: {
              type: kyc.idType,
              number: idNumber,
            },
            metadata: { userId },
          },
          `va:${userId}`,
        );
      } catch (error) {
        if (error instanceof PaymentRejectedError) {
          getLogger().warn(
            { code: error.code, userId },
            "provider rejected virtual account reservation",
          );
          await writeAuditLog(db, {
            action: "salary_account.provision_failed",
            actorUserId: userId,
            actorRole: "user",
            entityType: "virtual_account",
            metadata: { code: error.code },
          });
          throw new ProviderUnavailableError(
            "Your salary account could not be reserved right now. Please try again later.",
          );
        }
        if (error instanceof PaymentConfigurationError) {
          throw new ProviderConfigurationError("Payments are not configured yet.");
        }
        throw new ProviderUnavailableError();
      }

      const settled = await pollUntilSettled(result);
      const row = await persistProvisioned(userId, settled, "salary_account.provisioned");
      return toView(row);
    },
  };
}

export type SalaryAccountService = ReturnType<typeof createSalaryAccountService>;

let defaultService: SalaryAccountService | undefined;
let testService: SalaryAccountService | undefined;

export function setSalaryAccountServiceForTests(service: SalaryAccountService | undefined): void {
  testService = service;
}

export function getSalaryAccountService(): SalaryAccountService {
  if (testService) return testService;
  if (!defaultService) {
    const config = env();
    defaultService = createSalaryAccountService({
      db: getDb(),
      provider: {
        createVirtualAccount: (input, key) =>
          getPaymentProvider().createVirtualAccount(input, key),
        getVirtualAccount: (reference) => getPaymentProvider().getVirtualAccount(reference),
        listBanks: () => getPaymentProvider().listBanks(),
        resolveBankAccount: (input) => getPaymentProvider().resolveBankAccount(input),
        transfer: (input, key) => getPaymentProvider().transfer(input, key),
        getTransfer: (reference) => getPaymentProvider().getTransfer(reference),
      },
      encryptionKey: config.ENCRYPTION_KEY,
    });
  }
  return defaultService;
}
