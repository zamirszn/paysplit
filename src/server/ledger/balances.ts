import { sql } from "drizzle-orm";

import { assertCurrency, type Currency } from "@/core/money";
import type { LedgerAccountType } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

export interface AccountBalance {
  accountId: string;
  type: LedgerAccountType;
  currency: Currency;
  /** Balance on the account's normal side, derived from immutable entries. */
  balanceMinor: bigint;
  /** Signed debit-minus-credit total (audit view). */
  netDebitMinor: bigint;
}

interface BalanceRow extends Record<string, unknown> {
  account_id: string;
  type: LedgerAccountType;
  currency: string;
  balance_minor: string;
  net_debit_minor: string;
}

function toBalance(row: BalanceRow): AccountBalance {
  return {
    accountId: row.account_id,
    type: row.type,
    currency: assertCurrency(row.currency),
    balanceMinor: BigInt(row.balance_minor),
    netDebitMinor: BigInt(row.net_debit_minor),
  };
}

/**
 * Read one account's balance from the `account_balances` view. Balances are
 * never stored or updated; this is always an aggregate of ledger entries.
 */
export async function getAccountBalance(
  executor: DbExecutor,
  accountId: string,
): Promise<AccountBalance | null> {
  const result = await executor.execute<BalanceRow>(sql`
    SELECT
      account_id::text AS account_id,
      type::text AS type,
      currency::text AS currency,
      balance_minor::text AS balance_minor,
      net_debit_minor::text AS net_debit_minor
    FROM account_balances
    WHERE account_id = ${accountId}::uuid
  `);
  const row = result.rows[0];
  return row ? toBalance(row) : null;
}

/** All account balances. Small dataset in tests/admin; filter at the caller. */
export async function listAccountBalances(executor: DbExecutor): Promise<AccountBalance[]> {
  const result = await executor.execute<BalanceRow>(sql`
    SELECT
      account_id::text AS account_id,
      type::text AS type,
      currency::text AS currency,
      balance_minor::text AS balance_minor,
      net_debit_minor::text AS net_debit_minor
    FROM account_balances
    ORDER BY account_id
  `);
  return result.rows.map(toBalance);
}
