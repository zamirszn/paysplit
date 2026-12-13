import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "@/server/db/schema/auth";

/**
 * Append-only audit trail for sensitive actions. UPDATE/DELETE are blocked by
 * triggers added in the migration (same discipline as the ledger).
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorRole: text("actor_role").notNull().default("system"),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("audit_logs_actor_created_idx").on(table.actorUserId, table.createdAt),
    index("audit_logs_action_created_idx").on(table.action, table.createdAt),
    check("audit_logs_actor_role_check", sql`${table.actorRole} IN ('user', 'admin', 'system')`),
  ],
);

/**
 * Fixed-window rate limiting backed by Postgres so it holds across serverless
 * instances. Rows are keyed by a non-PII identifier (e.g. `kyc:identity:<uuid>`).
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [check("rate_limits_count_check", sql`${table.count} >= 0`)],
);

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;
