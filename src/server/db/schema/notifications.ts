import { sql } from "drizzle-orm";
import {
  boolean,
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

import { users } from "@/server/db/schema/auth";

export const notificationTypeEnum = pgEnum("notification_type", [
  "SALARY_RECEIVED",
  "TRANSFER_SUCCEEDED",
  "TRANSFER_FAILED",
  "TRANSFER_REVERSED",
  "SPLIT_SUMMARY",
  "KYC_APPROVED",
  "KYC_REJECTED",
  "SECURITY_NOTICE",
]);

export const notificationChannelEnum = pgEnum("notification_channel", ["IN_APP", "EMAIL"]);

export const notificationDeliveryStatusEnum = pgEnum("notification_delivery_status", [
  "PENDING",
  "SENT",
  "FAILED",
]);

/**
 * One notification per event and channel. `dedupe_key` is deterministic per
 * source event (e.g. `salary:<creditId>`), and the unique index makes webhook
 * redelivery/reconciliation produce at most one in-app row and one email.
 * In-app rows are delivered immediately (`SENT`); email rows are queued and
 * sent by the tick through the EmailProvider port. `mandatory` notices ignore
 * optional email preferences (security/compliance/account status).
 */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: notificationTypeEnum("type").notNull(),
    channel: notificationChannelEnum("channel").notNull(),
    mandatory: boolean("mandatory").notNull().default(false),
    dedupeKey: text("dedupe_key").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    deliveryStatus: notificationDeliveryStatusEnum("delivery_status")
      .notNull()
      .default("PENDING"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    readAt: timestamp("read_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("notifications_event_channel_unique").on(
      table.userId,
      table.dedupeKey,
      table.channel,
    ),
    index("notifications_inbox_idx").on(table.userId, table.channel, table.createdAt),
    index("notifications_email_queue_idx").on(table.channel, table.deliveryStatus, table.createdAt),
    check("notifications_attempts_non_negative", sql`${table.attempts} >= 0`),
  ],
);

/** Optional email toggles. In-app notifications are always retained. */
export const notificationPreferences = pgTable("notification_preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  emailSalaryReceived: boolean("email_salary_received").notNull().default(true),
  emailTransferSucceeded: boolean("email_transfer_succeeded").notNull().default(true),
  emailTransferFailed: boolean("email_transfer_failed").notNull().default(true),
  emailMonthlySummary: boolean("email_monthly_summary").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
export type NotificationPreferences = typeof notificationPreferences.$inferSelect;
export type NotificationType = Notification["type"];
export type NotificationChannel = Notification["channel"];
export type NotificationDeliveryStatus = Notification["deliveryStatus"];
