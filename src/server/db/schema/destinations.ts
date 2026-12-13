import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  index,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "@/server/db/schema/auth";

export const walletCategoryEnum = pgEnum("wallet_category", [
  "SAVINGS",
  "EMERGENCY",
  "RENT",
  "BILLS",
  "EDUCATION",
  "TRAVEL",
  "INVESTMENT",
  "OTHER",
]);

export const beneficiaryCategoryEnum = pgEnum("beneficiary_category", [
  "FAMILY",
  "PERSONAL",
  "RENT",
  "UTILITIES",
  "EDUCATION",
  "BILLS",
  "OTHER",
]);

export const splitDestinationTypeEnum = pgEnum("split_destination_type", [
  "WALLET",
  "BENEFICIARY",
]);

export const splitMethodEnum = pgEnum("split_method", ["FIXED", "PERCENT"]);

export const splitRuleStatusEnum = pgEnum("split_rule_status", [
  "draft",
  "active",
  "paused",
]);

/**
 * Internal purpose-based bucket. `target_minor` is informational (it never
 * locks funds). Deletion is a soft archive; historical transactions remain.
 */
export const wallets = pgTable(
  "wallets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: walletCategoryEnum("category").notNull(),
    targetMinor: bigint("target_minor", { mode: "bigint" }),
    description: text("description"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "wallets_target_positive",
      sql`${table.targetMinor} IS NULL OR ${table.targetMinor} > 0`,
    ),
    index("wallets_user_idx").on(table.userId),
    index("wallets_user_archived_idx").on(table.userId, table.archivedAt),
  ],
);

/**
 * External payee. The account number is stored encrypted (AES-256-GCM) with a
 * plaintext last4 for masking; the full number is never returned to clients.
 */
export const beneficiaries = pgTable(
  "beneficiaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: beneficiaryCategoryEnum("category").notNull(),
    bankCode: text("bank_code").notNull(),
    bankName: text("bank_name").notNull(),
    accountNumberEnc: text("account_number_enc").notNull(),
    accountLast4: char("account_last4", { length: 4 }).notNull(),
    accountName: text("account_name").notNull(),
    narration: text("narration"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("beneficiaries_user_idx").on(table.userId),
    index("beneficiaries_user_archived_idx").on(table.userId, table.archivedAt),
  ],
);

/**
 * One split instruction per destination. `percent_bps` is basis points of the
 * ORIGINAL salary credit (10000 = 100%). Partial unique indexes enforce one
 * live rule per wallet/beneficiary; soft-deleted rules free the destination.
 */
export const splitRules = pgTable(
  "split_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    destinationType: splitDestinationTypeEnum("destination_type").notNull(),
    walletId: uuid("wallet_id").references(() => wallets.id, { onDelete: "restrict" }),
    beneficiaryId: uuid("beneficiary_id").references(() => beneficiaries.id, {
      onDelete: "restrict",
    }),
    method: splitMethodEnum("method").notNull(),
    fixedMinor: bigint("fixed_minor", { mode: "bigint" }),
    percentBps: smallint("percent_bps"),
    priority: smallint("priority").notNull(),
    status: splitRuleStatusEnum("status").notNull().default("draft"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "split_rules_destination_shape",
      sql`(
        (${table.destinationType} = 'WALLET' AND ${table.walletId} IS NOT NULL AND ${table.beneficiaryId} IS NULL)
        OR (${table.destinationType} = 'BENEFICIARY' AND ${table.beneficiaryId} IS NOT NULL AND ${table.walletId} IS NULL)
      )`,
    ),
    check(
      "split_rules_value_shape",
      sql`(
        (${table.method} = 'FIXED' AND ${table.fixedMinor} IS NOT NULL AND ${table.fixedMinor} > 0 AND ${table.percentBps} IS NULL)
        OR (${table.method} = 'PERCENT' AND ${table.percentBps} IS NOT NULL AND ${table.percentBps} BETWEEN 1 AND 10000 AND ${table.fixedMinor} IS NULL)
      )`,
    ),
    check("split_rules_priority_check", sql`${table.priority} BETWEEN 1 AND 10`),
    uniqueIndex("split_rules_one_per_wallet")
      .on(table.walletId)
      .where(sql`${table.walletId} IS NOT NULL AND ${table.deletedAt} IS NULL`),
    uniqueIndex("split_rules_one_per_beneficiary")
      .on(table.beneficiaryId)
      .where(sql`${table.beneficiaryId} IS NOT NULL AND ${table.deletedAt} IS NULL`),
    index("split_rules_user_status_idx").on(table.userId, table.status),
    index("split_rules_user_priority_idx").on(table.userId, table.priority),
  ],
);

export type Wallet = typeof wallets.$inferSelect;
export type NewWallet = typeof wallets.$inferInsert;
export type Beneficiary = typeof beneficiaries.$inferSelect;
export type NewBeneficiary = typeof beneficiaries.$inferInsert;
export type SplitRule = typeof splitRules.$inferSelect;
export type NewSplitRule = typeof splitRules.$inferInsert;
export type WalletCategory = Wallet["category"];
export type BeneficiaryCategory = Beneficiary["category"];
export type SplitMethod = SplitRule["method"];
export type SplitRuleStatus = SplitRule["status"];
