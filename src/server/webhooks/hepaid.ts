import { and, eq, or } from "drizzle-orm";
import { z } from "zod";

import { writeAuditLog } from "@/server/audit/log";
import type { AppDb, DbTransaction } from "@/server/db/types";
import {
  providerEvents,
  virtualAccounts,
  type ProviderEvent,
} from "@/server/db/schema/payments";
import { recordSalaryCredit } from "@/server/services/salary-credits";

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
      amount: z.number().int().nonnegative(),
      amountPaid: z.number().int().nonnegative().optional(),
      currency: z.string().optional(),
      paidAt: z.string().optional(),
    }),
    virtualAccount: z.object({
      id: z.string().min(1),
      reference: z.string().optional(),
    }),
  }),
});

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

  // Only a completed credit moves money. Other statuses are acknowledged and
  // ignored; the reconciler (Phase 5) handles contradictions.
  if (transaction.status && transaction.status !== "Succeeded") return;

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
    case "ping":
      return;
    default:
      // Unknown and not-yet-used events (transfers, payments, wallets, batches)
      // are acknowledged and ignored so HePaid stops retrying them.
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
