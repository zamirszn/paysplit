import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "@/server/db/schema/auth";
import { beneficiaries, splitRules } from "@/server/db/schema/destinations";
import { ledgerTransactions } from "@/server/db/schema/ledger";
import { salaryCredits } from "@/server/db/schema/payments";

export const splitTriggerEnum = pgEnum("split_trigger", ["AUTO", "MANUAL", "ADMIN_TEST"]);

export const splitExecutionStatusEnum = pgEnum("split_execution_status", [
  "PENDING",
  "SUCCESSFUL",
  "PARTIALLY_COMPLETED",
  "FAILED",
  "BLOCKED",
]);

export const splitItemStatusEnum = pgEnum("split_item_status", [
  "SUCCESS",
  "PENDING",
  "FAILED",
  "SKIPPED_INSUFFICIENT_FUNDS",
  "SKIPPED_ZERO",
]);

export const transferStateEnum = pgEnum("transfer_state", [
  "HELD",
  "SUBMITTED",
  "PENDING",
  "SUCCESS",
  "FAILED",
  "REVERSED",
  "UNCERTAIN",
]);

export const transferAttemptOutcomeEnum = pgEnum("transfer_attempt_outcome", [
  "SUBMITTED",
  "PENDING",
  "SUCCEEDED",
  "FAILED",
  "UNCERTAIN",
  "RECONCILED",
]);

/**
 * One split run per confirmed salary credit (UNIQUE salary_credit_id). The
 * percentage base is `original_minor`; spendable funds are `available_minor`
 * = min(credit, salary balance) computed under lock. `allocated_minor` counts
 * successful + pending allocations (failed/skipped are excluded), matching
 * ADR-016.
 */
export const splitExecutions = pgTable(
  "split_executions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    salaryCreditId: uuid("salary_credit_id")
      .notNull()
      .unique()
      .references(() => salaryCredits.id, { onDelete: "restrict" }),
    trigger: splitTriggerEnum("trigger").notNull(),
    status: splitExecutionStatusEnum("status").notNull().default("PENDING"),
    originalMinor: bigint("original_minor", { mode: "bigint" }).notNull(),
    availableMinor: bigint("available_minor", { mode: "bigint" }).notNull(),
    allocatedMinor: bigint("allocated_minor", { mode: "bigint" }).notNull(),
    remainderMinor: bigint("remainder_minor", { mode: "bigint" }).notNull(),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("split_executions_original_non_negative", sql`${table.originalMinor} >= 0`),
    check("split_executions_available_non_negative", sql`${table.availableMinor} >= 0`),
    check("split_executions_allocated_non_negative", sql`${table.allocatedMinor} >= 0`),
    check("split_executions_allocated_within_available", sql`${table.allocatedMinor} <= ${table.availableMinor}`),
    check("split_executions_remainder_non_negative", sql`${table.remainderMinor} >= 0`),
    index("split_executions_user_created_idx").on(table.userId, table.createdAt),
    index("split_executions_status_idx").on(table.status),
  ],
);

export const splitExecutionItems = pgTable(
  "split_execution_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    executionId: uuid("execution_id")
      .notNull()
      .references(() => splitExecutions.id, { onDelete: "cascade" }),
    ruleId: uuid("rule_id")
      .notNull()
      .references(() => splitRules.id, { onDelete: "restrict" }),
    destinationType: text("destination_type").notNull(),
    destinationId: uuid("destination_id").notNull(),
    ruleSnapshot: jsonb("rule_snapshot").notNull(),
    destinationSnapshot: jsonb("destination_snapshot").notNull(),
    priority: smallint("priority").notNull(),
    requestedMinor: bigint("requested_minor", { mode: "bigint" }).notNull(),
    allocatedMinor: bigint("allocated_minor", { mode: "bigint" }).notNull(),
    status: splitItemStatusEnum("status").notNull(),
    skipReason: text("skip_reason"),
    ledgerTxId: uuid("ledger_tx_id").references(() => ledgerTransactions.id, {
      onDelete: "restrict",
    }),
    transferId: uuid("transfer_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("split_items_destination_type_check", sql`${table.destinationType} IN ('WALLET', 'BENEFICIARY')`),
    check("split_items_requested_non_negative", sql`${table.requestedMinor} >= 0`),
    check("split_items_allocated_non_negative", sql`${table.allocatedMinor} >= 0`),
    uniqueIndex("split_items_execution_rule_unique").on(table.executionId, table.ruleId),
    index("split_items_execution_idx").on(table.executionId),
    index("split_items_transfer_idx").on(table.transferId),
  ],
);

/**
 * External payout instruction. `reference` doubles as the provider idempotency
 * key and satisfies `^[A-Za-z0-9_.:-]+$`. Terminal states never regress.
 */
export const transfers = pgTable(
  "transfers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    executionItemId: uuid("execution_item_id")
      .notNull()
      .unique()
      .references(() => splitExecutionItems.id, { onDelete: "restrict" }),
    beneficiaryId: uuid("beneficiary_id")
      .notNull()
      .references(() => beneficiaries.id, { onDelete: "restrict" }),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("NGN"),
    state: transferStateEnum("state").notNull().default("HELD"),
    provider: text("provider").notNull().default("hepaid"),
    providerReference: text("provider_reference").unique(),
    attempts: integer("attempts").notNull().default(0),
    feeMinor: bigint("fee_minor", { mode: "bigint" }).notNull(),
    lastError: text("last_error"),
    holdTxId: uuid("hold_tx_id").references(() => ledgerTransactions.id, {
      onDelete: "restrict",
    }),
    finalTxId: uuid("final_tx_id").references(() => ledgerTransactions.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("transfers_amount_positive", sql`${table.amountMinor} > 0`),
    check("transfers_attempts_non_negative", sql`${table.attempts} >= 0`),
    check("transfers_fee_non_negative", sql`${table.feeMinor} >= 0`),
    index("transfers_state_idx").on(table.state),
    index("transfers_item_idx").on(table.executionItemId),
  ],
);

export const transferAttempts = pgTable(
  "transfer_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transferId: uuid("transfer_id")
      .notNull()
      .references(() => transfers.id, { onDelete: "cascade" }),
    outcome: transferAttemptOutcomeEnum("outcome").notNull(),
    httpStatus: integer("http_status"),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("transfer_attempts_transfer_idx").on(table.transferId, table.createdAt)],
);

export type SplitExecution = typeof splitExecutions.$inferSelect;
export type NewSplitExecution = typeof splitExecutions.$inferInsert;
export type SplitExecutionItem = typeof splitExecutionItems.$inferSelect;
export type NewSplitExecutionItem = typeof splitExecutionItems.$inferInsert;
export type Transfer = typeof transfers.$inferSelect;
export type NewTransfer = typeof transfers.$inferInsert;
export type TransferState = Transfer["state"];
export type SplitExecutionStatus = SplitExecution["status"];
export type SplitItemStatus = SplitExecutionItem["status"];
