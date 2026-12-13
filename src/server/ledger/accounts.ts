import { and, eq, inArray, isNull } from "drizzle-orm";

import { DEFAULT_CURRENCY, type Currency } from "@/core/money";import {
  ledgerAccounts,
  type LedgerAccount,
  type LedgerAccountType,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

/** Singleton system accounts, one per currency. */
export const SYSTEM_ACCOUNT_TYPES = [
  "PROVIDER_FLOAT",
  "PAYOUT_IN_FLIGHT",
  "FEES_REVENUE",
  "PROVIDER_FEES",
] as const;

export type SystemAccountType = (typeof SYSTEM_ACCOUNT_TYPES)[number];
export type SystemAccounts = Record<SystemAccountType, LedgerAccount>;

function isSystemAccountType(type: LedgerAccountType): type is SystemAccountType {
  return (SYSTEM_ACCOUNT_TYPES as readonly LedgerAccountType[]).includes(type);
}

/**
 * Idempotently create the four system accounts and return them. Safe to call
 * concurrently: the partial unique index arbitrates and every caller reads the
 * winning row.
 */
export async function ensureSystemAccounts(
  executor: DbExecutor,
  currency: Currency = DEFAULT_CURRENCY,
): Promise<SystemAccounts> {
  await executor
    .insert(ledgerAccounts)
    .values(SYSTEM_ACCOUNT_TYPES.map((type) => ({ type, currency })))
    .onConflictDoNothing();

  const rows = await executor
    .select()
    .from(ledgerAccounts)
    .where(
      and(
        inArray(ledgerAccounts.type, [...SYSTEM_ACCOUNT_TYPES]),
        eq(ledgerAccounts.currency, currency),
        isNull(ledgerAccounts.ownerUserId),
        isNull(ledgerAccounts.walletId),
      ),
    );

  const accounts = {} as Partial<SystemAccounts>;
  for (const row of rows) {
    if (isSystemAccountType(row.type)) accounts[row.type] = row;
  }

  for (const type of SYSTEM_ACCOUNT_TYPES) {
    if (!accounts[type]) {
      throw new Error(`system ledger account ${type}/${currency} could not be provisioned`);
    }
  }

  return accounts as SystemAccounts;
}

function assertUserAccountCurrency(currency: Currency): void {
  // The schema allows one USER_SALARY per user and one USER_WALLET per wallet
  // (not per currency), so user accounts are NGN-only until multi-currency is
  // designed. Guard against an unsafe cast rather than silently mismatching.
  if (currency !== DEFAULT_CURRENCY) {
    throw new RangeError(`only ${DEFAULT_CURRENCY} user ledger accounts are supported`);
  }
}

/** One salary (liability) account per user. Idempotent. */
export async function getOrCreateSalaryAccount(
  executor: DbExecutor,
  ownerUserId: string,
  currency: Currency = DEFAULT_CURRENCY,
): Promise<LedgerAccount> {
  assertUserAccountCurrency(currency);
  const existing = await executor
    .select()
    .from(ledgerAccounts)
    .where(
      and(
        eq(ledgerAccounts.type, "USER_SALARY"),
        eq(ledgerAccounts.ownerUserId, ownerUserId),
        eq(ledgerAccounts.currency, currency),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0];

  const inserted = await executor
    .insert(ledgerAccounts)
    .values({ type: "USER_SALARY", ownerUserId, currency })
    .onConflictDoNothing()
    .returning();
  if (inserted[0]) return inserted[0];

  const raced = await executor
    .select()
    .from(ledgerAccounts)
    .where(
      and(
        eq(ledgerAccounts.type, "USER_SALARY"),
        eq(ledgerAccounts.ownerUserId, ownerUserId),
        eq(ledgerAccounts.currency, currency),
      ),
    )
    .limit(1);
  if (!raced[0]) throw new Error(`salary ledger account for user ${ownerUserId} could not be provisioned`);
  return raced[0];
}

/** One wallet (liability) account per wallet. Idempotent. */
export async function getOrCreateWalletAccount(
  executor: DbExecutor,
  walletId: string,
  currency: Currency = DEFAULT_CURRENCY,
): Promise<LedgerAccount> {
  assertUserAccountCurrency(currency);
  const existing = await executor
    .select()
    .from(ledgerAccounts)
    .where(
      and(
        eq(ledgerAccounts.type, "USER_WALLET"),
        eq(ledgerAccounts.walletId, walletId),
        eq(ledgerAccounts.currency, currency),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0];

  const inserted = await executor
    .insert(ledgerAccounts)
    .values({ type: "USER_WALLET", walletId, currency })
    .onConflictDoNothing()
    .returning();
  if (inserted[0]) return inserted[0];

  const raced = await executor
    .select()
    .from(ledgerAccounts)
    .where(
      and(
        eq(ledgerAccounts.type, "USER_WALLET"),
        eq(ledgerAccounts.walletId, walletId),
        eq(ledgerAccounts.currency, currency),
      ),
    )
    .limit(1);
  if (!raced[0]) throw new Error(`wallet ledger account for wallet ${walletId} could not be provisioned`);
  return raced[0];
}
