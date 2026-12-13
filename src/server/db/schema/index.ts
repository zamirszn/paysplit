import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export * from "./audit";
export * from "./auth";
export * from "./kyc";

export const ledgerAccountType = pgEnum("ledger_account_type", [
  "PROVIDER_FLOAT",
  "USER_SALARY",
  "USER_WALLET",
  "PAYOUT_IN_FLIGHT",
  "FEES_REVENUE",
  "PROVIDER_FEES",
]);

export const ledgerTransactionKind = pgEnum("ledger_transaction_kind", [
  "SALARY_IN",
  "WALLET_ALLOCATION",
  "WALLET_TO_SALARY",
  "TRANSFER_HOLD",
  "TRANSFER_SETTLE",
  "TRANSFER_REVERSE",
  "FEE",
  "ADJUSTMENT",
]);

export const ledgerTransactionStatus = pgEnum("ledger_transaction_status", ["posted"]);

export const ledgerEntryDirection = pgEnum("ledger_entry_direction", ["D", "C"]);

/**
 * Chart of accounts. USER_SALARY is one per user, USER_WALLET is one per
 * wallet, and the four system accounts are singletons per currency.
 * Balances are never stored here — they are derived from ledger_entries.
 * `owner_user_id` / `wallet_id` FKs are added in the phase that introduces
 * the users and wallets tables (this migration lands first).
 */
export const ledgerAccounts = pgTable(
  "ledger_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: ledgerAccountType("type").notNull(),
    ownerUserId: uuid("owner_user_id"),
    walletId: uuid("wallet_id"),
    currency: char("currency", { length: 3 }).notNull().default("NGN"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ledger_accounts_one_salary_per_user")
      .on(table.ownerUserId)
      .where(sql`${table.type} = 'USER_SALARY'`),
    uniqueIndex("ledger_accounts_one_per_wallet")
      .on(table.walletId)
      .where(sql`${table.type} = 'USER_WALLET'`),
    uniqueIndex("ledger_accounts_one_system_account")
      .on(table.type, table.currency)
      .where(sql`${table.ownerUserId} IS NULL AND ${table.walletId} IS NULL`),
    check(
      "ledger_accounts_owner_shape",
      sql`(
        (${table.type} = 'USER_SALARY' AND ${table.ownerUserId} IS NOT NULL AND ${table.walletId} IS NULL)
        OR (${table.type} = 'USER_WALLET' AND ${table.walletId} IS NOT NULL AND ${table.ownerUserId} IS NULL)
        OR (${table.type} IN ('PROVIDER_FLOAT', 'PAYOUT_IN_FLIGHT', 'FEES_REVENUE', 'PROVIDER_FEES')
            AND ${table.ownerUserId} IS NULL AND ${table.walletId} IS NULL)
      )`,
    ),
    index("ledger_accounts_owner_idx").on(table.ownerUserId),
    index("ledger_accounts_wallet_idx").on(table.walletId),
  ],
);

/**
 * Append-only transaction header. `idempotency_key` is the single
 * deterministic key for the posting; a replay returns the existing row.
 * `execution_id` / `transfer_id` FKs are added when those tables land.
 */
export const ledgerTransactions = pgTable(
  "ledger_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    kind: ledgerTransactionKind("kind").notNull(),
    status: ledgerTransactionStatus("status").notNull().default("posted"),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    executionId: uuid("execution_id"),
    transferId: uuid("transfer_id"),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ledger_transactions_created_idx").on(table.createdAt),
    index("ledger_transactions_execution_idx").on(table.executionId),
    index("ledger_transactions_transfer_idx").on(table.transferId),
  ],
);

/**
 * Double-entry lines. Immutability and balance are enforced by database
 * triggers added in the migration; the service never relies on app code alone.
 */
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => ledgerTransactions.id, { onDelete: "restrict" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: "restrict" }),
    direction: ledgerEntryDirection("direction").notNull(),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("ledger_entries_amount_positive", sql`${table.amountMinor} > 0`),
    index("ledger_entries_account_created_idx").on(table.accountId, table.createdAt),
    index("ledger_entries_transaction_idx").on(table.transactionId),
  ],
);

export type LedgerAccount = typeof ledgerAccounts.$inferSelect;
export type NewLedgerAccount = typeof ledgerAccounts.$inferInsert;
export type LedgerTransaction = typeof ledgerTransactions.$inferSelect;
export type NewLedgerTransaction = typeof ledgerTransactions.$inferInsert;
export type LedgerEntry = typeof ledgerEntries.$inferSelect;
export type NewLedgerEntry = typeof ledgerEntries.$inferInsert;
export type LedgerAccountType = LedgerAccount["type"];
export type LedgerTransactionKind = LedgerTransaction["kind"];
export type LedgerEntryDirection = LedgerEntry["direction"];
