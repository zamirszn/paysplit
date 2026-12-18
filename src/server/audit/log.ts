import "server-only";

import { redactMetadata } from "@/server/security/redact";
import { auditLogs } from "@/server/db/schema/audit";
import type { DbExecutor } from "@/server/db/types";

export interface AuditEvent {
  action: string;
  actorUserId?: string | null;
  actorRole?: "user" | "admin" | "system";
  entityType?: string;
  entityId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Write one append-only audit record. Metadata is deep-redacted first, so a
 * caller cannot accidentally persist a BVN/NIN/password/token.
 */
export async function writeAuditLog(
  executor: DbExecutor,
  event: AuditEvent,
): Promise<void> {
  const action = event.action?.trim();
  if (!action) throw new RangeError("audit action is required");

  await executor.insert(auditLogs).values({
    actorUserId: event.actorUserId ?? null,
    actorRole: event.actorRole ?? "system",
    action: action.slice(0, 100),
    entityType: event.entityType?.slice(0, 64) ?? null,
    entityId: event.entityId?.slice(0, 128) ?? null,
    ip: event.ip?.slice(0, 64) ?? null,
    userAgent: event.userAgent?.slice(0, 512) ?? null,
    metadata: redactMetadata(event.metadata),
  });
}
