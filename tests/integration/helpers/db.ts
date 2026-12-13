import { sql } from "drizzle-orm";

import { getDb } from "@/server/db/client";

/**
 * Integration tests share one database. Tests run serially (see
 * vitest.integration.config.ts), so a full truncate between tests is
 * deterministic. TRUNCATE bypasses the append-only row triggers by design;
 * tests that assert immutability use UPDATE/DELETE instead.
 */
export async function resetLedgerTables(): Promise<void> {
  await getDb().execute(
    sql`TRUNCATE TABLE ledger_entries, ledger_transactions, ledger_accounts CASCADE`,
  );
}

/** Removes all Phase 2/3 state, including payments and the ledger. */
export async function resetAllTables(): Promise<void> {
  await getDb().execute(sql`
    TRUNCATE TABLE
      notifications,
      notification_preferences,
      transfer_attempts,
      transfers,
      split_execution_items,
      split_executions,
      provider_events,
      salary_credits,
      virtual_accounts,
      split_rules,
      beneficiaries,
      wallets,
      audit_logs,
      kyc_events,
      kyc_verifications,
      verifications,
      accounts,
      sessions,
      users,
      rate_limits,
      ledger_entries,
      ledger_transactions,
      ledger_accounts
    CASCADE
  `);
}
