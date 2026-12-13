import { and, asc, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";

import { writeAuditLog } from "@/server/audit/log";
import type { AppDb, DbTransaction } from "@/server/db/types";
import {
  providerEvents,
  virtualAccounts,
  type ProviderEvent,
} from "@/server/db/schema/payments";
import { recordSalaryCredit } from "@/server/services/salary-credits";
import { planSplitForCredit, prelockSalaryCreditAccounts } from "@/server/services/splits";
import { applyTransferProviderStatus } from "@/server/services/transfers";
import type { ProviderTransferStatus } from "@/server/ports/payment";

export const HEPAID_PROVIDER = "hepaid";

const envelopeSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  createdAt: z.string().optional(),
  mode: z.string().optional(),
  data: z.unknown(),
});

const creditedSchema = envelopeSchema.extend({
  data: z.object({
    transaction: z.object({
      id: z.string().min(1),
      reference: z.string().optional(),
      status: z.string().optional(),
      amount: z.number().int().nonnegative().safe(),
      amountPaid: z.number().int().nonnegative().safe().optional(),
      currency: z.string().optional(),
      paidAt: z.string().optional(),
    }),
    virtualAccount: z.object({
      id: z.string().min(1),
      reference: z.string().optional(),
    }),
  }),
});

const transferEventSchema = envelopeSchema.extend({
  data: z.object({
    id: z.string().optional(),
    reference: z.string().min(1),
    status: z.string().min(1),
    fee: z.number().int().nonnegative().safe().optional(),
    failureReason: z.string().nullable().optional(),
  }),
});

function transferStatus(value: string): ProviderTransferStatus | null {
  switch (value.toLowerCase()) {
    case "succeeded":
      return "SUCCEEDED";
    case "failed":
      return "FAILED";
    case "reversed":
      return "REVERSED";
    case "processing":
      return "PROCESSING";
    case "pending":
      return "PENDING";
    default:
      return null;
  }
}

export interface PersistEventInput {
  providerEventId: string;
  eventType: string;
  rawBody: string;
  signatureValid: boolean;
}

export interface PersistEventResult {
  event: ProviderEvent;
  duplicate: boolean;
}

/** Persist a verified delivery exactly once. UNIQUE(provider, event_id) is the arbiter. */
export async function persistProviderEvent(
  db: AppDb,
  input: PersistEventInput,
): Promise<PersistEventResult> {
  const [inserted] = await db
    .insert(providerEvents)
    .values({
      provider: HEPAID_PROVIDER,
      providerEventId: input.providerEventId,
      eventType: input.eventType,
      rawBody: input.rawBody,
      signatureValid: input.signatureValid,
    })
    .onConflictDoNothing({
      target: [providerEvents.provider, providerEvents.providerEventId],
    })
    .returning();

  if (inserted) return { event: inserted, duplicate: false };

  const [existing] = await db
    .select()
    .from(providerEvents)
    .where(
      and(
        eq(providerEvents.provider, HEPAID_PROVIDER),
        eq(providerEvents.providerEventId, input.providerEventId),
      ),
    )
    .limit(1);

  if (!existing) throw new Error("provider event vanished after conflict");
  return { event: existing, duplicate: true };
}

function parseJson(rawBody: string): unknown {
  try {
    return JSON.parse(rawBody);
  } catch {
    throw new Error("provider event body is not valid JSON");
  }
}

async function handleVirtualAccountCredited(
  tx: DbTransaction,
  payload: z.infer<typeof creditedSchema>,
): Promise<void> {
  const { transaction, virtualAccount } = payload.data;

  const status = (transaction.status ?? "Succeeded").toLowerCase();
  if (status === "pending" || status === "processing") {
    // Not final: keep the event unprocessed and let the provider/tick retry.
    throw new Error("salary credit is not final yet");
  }
  // Failed/refunded credits move no money.
  if (status !== "succeeded") return;

  const received =
    transaction.amountPaid && transaction.amountPaid > 0
      ? transaction.amountPaid
      : transaction.amount;
  if (received <= 0) return;

  const currency = transaction.currency ?? "NGN";
  if (currency !== "NGN") {
    throw new Error(`unsupported salary currency ${currency}`);
  }

  const referenceFilter = virtualAccount.reference
    ? or(
        eq(virtualAccounts.providerRef, virtualAccount.id),
        eq(virtualAccounts.reference, virtualAccount.reference),
      )
    : eq(virtualAccounts.providerRef, virtualAccount.id);

  const [account] = await tx
    .select()
    .from(virtualAccounts)
    .where(referenceFilter)
    .limit(1);

  if (!account) {
    // Could be a delivery race with provisioning; returning an error lets the
    // provider retry. Once processed, a missing account is an operational issue.
    throw new Error("virtual account for salary credit was not found");
  }

  const paidAt = transaction.paidAt ? new Date(transaction.paidAt) : new Date();

  // Lock the whole account set this transaction may touch in one sorted batch
  // before the SALARY_IN posting, so the composite credit+split transaction
  // follows the same global lock order as every other ledger writer.
  await prelockSalaryCreditAccounts(tx, account.userId);

  const result = await recordSalaryCredit(tx, {
    userId: account.userId,
    virtualAccountId: account.id,
    amountMinor: BigInt(received),
    providerReference: transaction.id,
    providerEventId: payload.id,
    paidAt: Number.isNaN(paidAt.getTime()) ? new Date() : paidAt,
    currency: "NGN",
  });

  if (result.created) {
    await writeAuditLog(tx, {
      action: "salary.credit.confirmed",
      actorUserId: account.userId,
      actorRole: "system",
      entityType: "salary_credit",
      entityId: result.creditId,
      metadata: {
        amountMinor: BigInt(received).toString(),
        currency,
        providerReference: transaction.id,
        ledgerTransactionId: result.ledgerTransactionId,
      },
    });
  }

  // Auto-split in the same transaction: wallet allocations and transfer holds
  // commit atomically with the credit. Provider calls happen later (tick).
  await planSplitForCredit(tx, { creditId: result.creditId, trigger: "AUTO" });
}

async function handleTransferEvent(
  tx: DbTransaction,
  payload: z.infer<typeof transferEventSchema>,
): Promise<void> {
  const status = transferStatus(payload.data.status);
  if (!status) return;

  await applyTransferProviderStatus(tx, {
    reference: payload.data.reference,
    status,
    providerReference: payload.data.id,
    feeMinor:
      typeof payload.data.fee === "number" ? BigInt(Math.trunc(payload.data.fee)) : undefined,
    failureReason: payload.data.failureReason ?? undefined,
    attemptOutcome: "RECONCILED",
  });
}

async function dispatch(tx: DbTransaction, event: ProviderEvent): Promise<void> {
  const payload = parseJson(event.rawBody);

  switch (event.eventType) {
    case "virtual_account.credited": {
      const parsed = creditedSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error("virtual_account.credited payload is invalid");
      }
      await handleVirtualAccountCredited(tx, parsed.data);
      return;
    }
    case "transfer.succeeded":
    case "transfer.failed":
    case "transfer.reversed": {
      const parsed = transferEventSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(`${event.eventType} payload is invalid`);
      }
      await handleTransferEvent(tx, parsed.data);
      return;
    }
    case "ping":
      return;
    default:
      // Unknown and not-yet-used events (payments, wallets, batches) are
      // acknowledged and ignored so HePaid stops retrying them.
      return;
  }
}

function safeError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`.slice(0, 500);
  }
  return "UnknownError";
}

/**
 * Process a persisted delivery. Idempotent: the event row is locked, a
 * processed event returns immediately, and all financial writes use their own
 * deterministic idempotency keys. Throwing asks the provider to retry.
 */
export async function processProviderEvent(db: AppDb, eventId: string): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(providerEvents)
        .where(eq(providerEvents.id, eventId))
        .for("update");

      if (!event) throw new Error("provider event not found");
      if (event.processedAt) return;

      await dispatch(tx, event);

      await tx
        .update(providerEvents)
        .set({ processedAt: new Date(), processingError: null })
        .where(eq(providerEvents.id, event.id));
    });
  } catch (error) {
    await db
      .update(providerEvents)
      .set({ processingError: safeError(error) })
      .where(eq(providerEvents.id, eventId));
    throw error;
  }
}

/**
 * Retry deliveries that were persisted but not processed (e.g. a credit that
 * arrived as Pending, or a crash mid-processing). The tick calls this so a
 * missed webhook redelivery cannot strand money.
 */
export async function reprocessPendingEvents(db: AppDb, limit = 20): Promise<number> {
  const rows = await db
    .select({ id: providerEvents.id })
    .from(providerEvents)
    .where(isNull(providerEvents.processedAt))
    .orderBy(asc(providerEvents.receivedAt))
    .limit(Math.min(Math.max(limit, 1), 50));

  let processed = 0;
  for (const row of rows) {
    try {
      await processProviderEvent(db, row.id);
      processed += 1;
    } catch {
      // Still failing (e.g. provider not final); leave for the next tick.
    }
  }
  return processed;
}
