import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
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

import { ledgerTransactions } from "@/server/db/schema/ledger";
import { users } from "@/server/db/schema/auth";

export const virtualAccountStatusEnum = pgEnum("virtual_account_status", [
  "pending",
  "active",
  "failed",
]);

export const salaryCreditSourceEnum = pgEnum("salary_credit_source", [
  "provider",
  "admin_test",
]);

/**
 * The dedicated salary collection account reserved per user. `provider_ref` is
 * the provider's own reference (stable, unique). Account details are safe to
 * show to the owner; the provider secret is never stored here.
 */
export const virtualAccounts = pgTable(
  "virtual_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("hepaid"),
    /** Reference sent to the provider, e.g. `user_<uuid>`. */
    reference: text("reference").notNull().unique(),
    providerRef: text("provider_ref").notNull().unique(),
    currency: char("currency", { length: 3 }).notNull().default("NGN"),
    bankCode: text("bank_code"),
    bankName: text("bank_name"),
    accountNumber: text("account_number"),
    accountName: text("account_name"),
    status: virtualAccountStatusEnum("status").notNull().default("pending"),
    failureReason: text("failure_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "virtual_accounts_active_has_details",
      sql`${table.status} <> 'active' OR (
        ${table.bankCode} IS NOT NULL AND ${table.bankName} IS NOT NULL
        AND ${table.accountNumber} IS NOT NULL AND ${table.accountName} IS NOT NULL
      )`,
    ),
    index("virtual_accounts_status_idx").on(table.status),
  ],
);

/**
 * One row per confirmed pay-in. `provider_reference` is the provider's
 * transaction id, unique across the table, so duplicate webhooks cannot create
 * a second credit. `ledger_tx_id` points at the single SALARY_IN posting.
 */
export const salaryCredits = pgTable(
  "salary_credits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    virtualAccountId: uuid("virtual_account_id")
      .notNull()
      .references(() => virtualAccounts.id, { onDelete: "restrict" }),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("NGN"),
    provider: text("provider").notNull().default("hepaid"),
    providerReference: text("provider_reference").notNull().unique(),
    providerEventId: text("provider_event_id"),
    cycleKey: text("cycle_key").notNull(),
    source: salaryCreditSourceEnum("source").notNull().default("provider"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }).notNull().defaultNow(),
    ledgerTxId: uuid("ledger_tx_id").references(() => ledgerTransactions.id, {
      onDelete: "restrict",
    }),
    adminRunId: uuid("admin_run_id"),
    /** Set only for `admin_test` credits; identifies the administrator who ran it. */
    adminUserId: uuid("admin_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("salary_credits_amount_positive", sql`${table.amountMinor} > 0`),
    index("salary_credits_user_created_idx").on(table.userId, table.createdAt),
    index("salary_credits_ledger_tx_idx").on(table.ledgerTxId),
    index("salary_credits_admin_run_idx").on(table.adminUserId, table.createdAt),
  ],
);

/**
 * Raw provider webhook deliveries. The raw body is preserved for audit and
 * replay; UNIQUE(provider, provider_event_id) makes delivery dedupe exact.
 * Processing is idempotent and can be retried while `processed_at` is null.
 */
export const providerEvents = pgTable(
  "provider_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    providerEventId: text("provider_event_id").notNull(),
    eventType: text("event_type").notNull(),
    rawBody: text("raw_body").notNull(),
    signatureValid: boolean("signature_valid").notNull().default(false),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    processingError: text("processing_error"),
  },
  (table) => [
    uniqueIndex("provider_events_provider_event_unique").on(
      table.provider,
      table.providerEventId,
    ),
    index("provider_events_processed_idx").on(table.processedAt),
  ],
);

export type VirtualAccount = typeof virtualAccounts.$inferSelect;
export type NewVirtualAccount = typeof virtualAccounts.$inferInsert;
export type SalaryCredit = typeof salaryCredits.$inferSelect;
export type NewSalaryCredit = typeof salaryCredits.$inferInsert;
export type ProviderEvent = typeof providerEvents.$inferSelect;
export type NewProviderEvent = typeof providerEvents.$inferInsert;
