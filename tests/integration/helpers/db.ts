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
