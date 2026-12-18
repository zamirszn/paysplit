import "server-only";

import { and, asc, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";

import { writeAuditLog } from "@/server/audit/log";
import { kycEvents, kycVerifications } from "@/server/db/schema/kyc";
import { virtualAccounts } from "@/server/db/schema/payments";
import type { AppDb } from "@/server/db/types";
import { redactMetadata } from "@/server/security/redact";

/**
 * Retention window for the encrypted BVN/NIN held after KYC approval so the
 * payment provider can reserve a virtual account. Approved users who have not
 * provisioned a salary account within this many days lose the ciphertext; the
 * HMAC, last4, status and history are preserved so they can re-verify later.
 */
export const KYC_CIPHERTEXT_RETENTION_DAYS = 30;

export const KYC_PURGE_EVENT_TYPE = "identity_ciphertext_purged";
export const KYC_PURGE_REASON = "UNPROVISIONED_RETENTION_EXPIRED";

const DEFAULT_BATCH_SIZE = 100;
const MAX_BATCH_SIZE = 500;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface KycPurgeOptions {
  /** Clock override for deterministic tests. */
  now?: Date;
  retentionDays?: number;
  limit?: number;
}

export interface KycPurgeResult {
  purged: number;
}

/**
 * Purge the encrypted BVN/NIN ciphertext for stale approved users who have no
 * virtual account. Runs inside a DB transaction and locks candidate rows with
 * `FOR UPDATE SKIP LOCKED` so concurrent ticks/provisioning cannot double-write.
 * Idempotent: only rows with a non-null `id_enc` are updated, and each actual
 * purge appends exactly one KYC event and one audit log row.
 */
export async function purgeUnprovisionedKycCiphertexts(
  db: AppDb,
  options: KycPurgeOptions = {},
): Promise<KycPurgeResult> {
  const now = options.now ?? new Date();
  const retentionDays = options.retentionDays ?? KYC_CIPHERTEXT_RETENTION_DAYS;
  const limit = Math.min(
    Math.max(Math.trunc(options.limit ?? DEFAULT_BATCH_SIZE), 1),
    MAX_BATCH_SIZE,
  );
  const cutoff = new Date(now.getTime() - retentionDays * MS_PER_DAY);

  return db.transaction(async (tx) => {
    const stale = await tx
      .select({
        userId: kycVerifications.userId,
        idType: kycVerifications.idType,
      })
      .from(kycVerifications)
      .where(
        and(
          eq(kycVerifications.status, "APPROVED"),
          isNotNull(kycVerifications.idEnc),
          lte(kycVerifications.updatedAt, cutoff),
          // Any virtual account row (pending/active/failed) means provisioning
          // was attempted; only never-provisioned users are purged.
          sql`NOT EXISTS (
            SELECT 1 FROM ${virtualAccounts}
            WHERE ${virtualAccounts.userId} = ${kycVerifications.userId}
          )`,
        ),
      )
      .orderBy(asc(kycVerifications.updatedAt), asc(kycVerifications.userId))
      .limit(limit)
      .for("update", { of: kycVerifications, skipLocked: true });

    if (stale.length === 0) return { purged: 0 };

    const idTypeByUser = new Map(stale.map((row) => [row.userId, row.idType]));

    const cleared = await tx
      .update(kycVerifications)
      .set({ idEnc: null, updatedAt: now })
      .where(
        and(
          inArray(
            kycVerifications.userId,
            stale.map((row) => row.userId),
          ),
          isNotNull(kycVerifications.idEnc),
        ),
      )
      .returning({ userId: kycVerifications.userId });

    for (const row of cleared) {
      const idType = idTypeByUser.get(row.userId) ?? null;
      const metadata = {
        reason: KYC_PURGE_REASON,
        retentionDays,
        idType,
      };

      await tx.insert(kycEvents).values({
        userId: row.userId,
        provider: "dojah",
        eventType: KYC_PURGE_EVENT_TYPE,
        status: "PURGED",
        providerReference: null,
        payload: redactMetadata(metadata),
      });

      await writeAuditLog(tx, {
        action: "kyc.ciphertext.purged",
        actorRole: "system",
        entityType: "kyc_verification",
        entityId: row.userId,
        metadata,
      });
    }

    return { purged: cleared.length };
  });
}
