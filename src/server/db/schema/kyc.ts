import { sql } from "drizzle-orm";
import {
  char,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { KYC_STATUSES, KYC_STEP_STATUSES } from "@/core/kyc/status";
import { users } from "@/server/db/schema/auth";

export const kycStatusEnum = pgEnum("kyc_status", KYC_STATUSES);
export const kycStepStatusEnum = pgEnum("kyc_step_status", KYC_STEP_STATUSES);
export const kycIdTypeEnum = pgEnum("kyc_id_type", ["NIN", "BVN"]);

/**
 * Current KYC state per user (one row). History lives in `kyc_events`.
 * Raw BVN/NIN is never stored: `id_hash` (keyed HMAC) + `id_last4` only.
 * `id_enc` holds the AES-256-GCM ciphertext between the identity and liveness
 * steps, and remains until the salary account has been reserved with the
 * payment provider (which requires the number); it is cleared on terminal
 * rejection or once provisioning is accepted.
 */
export const kycVerifications = pgTable(
  "kyc_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("dojah"),
    region: text("region").notNull().default("NG"),
    idType: kycIdTypeEnum("id_type"),
    idHash: text("id_hash"),
    idLast4: char("id_last4", { length: 4 }),
    idEnc: text("id_enc"),
    status: kycStatusEnum("status").notNull().default("NOT_STARTED"),
    identityStatus: kycStepStatusEnum("identity_status").notNull().default("NOT_STARTED"),
    livenessStatus: kycStepStatusEnum("liveness_status").notNull().default("NOT_STARTED"),
    livenessAttempts: integer("liveness_attempts").notNull().default(0),
    providerReference: text("provider_reference"),
    failureReason: text("failure_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("kyc_liveness_attempts_check", sql`${table.livenessAttempts} >= 0`),
    check(
      "kyc_approved_requires_both_steps",
      sql`${table.status} <> 'APPROVED' OR (${table.identityStatus} = 'PASSED' AND ${table.livenessStatus} = 'PASSED')`,
    ),
    index("kyc_verifications_status_idx").on(table.status),
  ],
);

/**
 * Append-only normalised KYC events (identity lookup, liveness result, status
 * change, webhook). Payloads are redacted before insert.
 */
export const kycEvents = pgTable(
  "kyc_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("dojah"),
    eventType: text("event_type").notNull(),
    status: text("status").notNull(),
    providerReference: text("provider_reference"),
    providerEventId: text("provider_event_id"),
    payload: jsonb("payload").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("kyc_events_user_created_idx").on(table.userId, table.createdAt),
    uniqueIndex("kyc_events_provider_event_unique")
      .on(table.provider, table.providerEventId)
      .where(sql`${table.providerEventId} IS NOT NULL`),
  ],
);

export type KycVerification = typeof kycVerifications.$inferSelect;
export type NewKycVerification = typeof kycVerifications.$inferInsert;
export type KycEvent = typeof kycEvents.$inferSelect;
export type KycIdType = NonNullable<KycVerification["idType"]>;
