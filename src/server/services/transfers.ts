import { and, eq, inArray, lt, notInArray, sql } from "drizzle-orm";

import { writeAuditLog } from "@/server/audit/log";
import { getDb } from "@/server/db/client";
import { beneficiaries } from "@/server/db/schema/destinations";
import {
  splitExecutionItems,
  splitExecutions,
  transferAttempts,
  transfers,
  type Transfer,
  type TransferState,
} from "@/server/db/schema/execution";
import { getOrCreateSalaryAccount } from "@/server/ledger/accounts";
import { ensureSystemAccounts } from "@/server/ledger/accounts";
import { postWithinTransaction } from "@/server/ledger/post";
import type { AppDb, DbTransaction } from "@/server/db/types";
import { env } from "@/server/config/env";
import { getPaymentProvider } from "@/server/adapters/hepaid/provider";
import { decryptSecret } from "@/server/security/crypto";
import { getLogger } from "@/server/logging/logger";
import { NotFoundError } from "@/server/services/errors";
import { emitTransferOutcome } from "@/server/services/notifications";
import {
  type PaymentProvider,
  type ProviderTransferStatus,
  PaymentConfigurationError,
  PaymentRejectedError,
  PaymentUnavailableError,
} from "@/server/ports/payment";
import { refreshExecutionForTransfer } from "@/server/services/splits";

export type TransferStatus = TransferState;

export interface TransferView {
  id: string;
  reference: string;
  beneficiaryId: string;
  amountMinor: string;
  currency: string;
  state: TransferStatus;
  attempts: number;
  feeMinor: string;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransferServiceDeps {
  db: AppDb;
  provider: PaymentProvider;
  encryptionKey: string;
}

const TERMINAL: TransferState[] = ["SUCCESS", "FAILED", "REVERSED"];

export function toTransferView(row: Transfer): TransferView {
  return {
    id: row.id,
    reference: row.reference,
    beneficiaryId: row.beneficiaryId,
    amountMinor: row.amountMinor.toString(),
    currency: row.currency,
    state: row.state,
    attempts: row.attempts,
    feeMinor: row.feeMinor.toString(),
    lastError: row.lastError,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function recordAttempt(
  tx: DbTransaction,
  transferId: string,
  outcome: (typeof transferAttempts.$inferSelect)["outcome"],
  errorCode?: string | null,
  httpStatus?: number | null,
): Promise<void> {
  await tx.insert(transferAttempts).values({
    transferId,
    outcome,
    errorCode: errorCode?.slice(0, 100) ?? null,
    httpStatus: httpStatus ?? null,
  });
}

async function markItem(
  tx: DbTransaction,
  transfer: Transfer,
  status: "SUCCESS" | "FAILED" | "PENDING",
): Promise<void> {
  await tx
    .update(splitExecutionItems)
    .set({ status })
    .where(eq(splitExecutionItems.id, transfer.executionItemId));
  await refreshExecutionForTransfer(tx, transfer.id);
}

/**
 * Notify the owner about a terminal payout outcome. Deduped on (user, event,
 * channel), so duplicate provider events cannot notify twice.
 */
async function notifyTransferOutcome(
  tx: DbTransaction,
  transfer: Transfer,
  state: "SUCCESS" | "FAILED" | "REVERSED",
): Promise<void> {
  const [beneficiary] = await tx
    .select({
      name: beneficiaries.name,
      bankName: beneficiaries.bankName,
      accountLast4: beneficiaries.accountLast4,
    })
    .from(beneficiaries)
    .where(eq(beneficiaries.id, transfer.beneficiaryId))
    .limit(1);

  await emitTransferOutcome(tx, {
    userId: await userIdForTransfer(tx, transfer),
    transferId: transfer.id,
    state,
    amountMinor: transfer.amountMinor,
    beneficiaryName: beneficiary?.name ?? "your beneficiary",
    bankName: beneficiary?.bankName ?? "bank",
    accountLast4: beneficiary?.accountLast4 ?? "****",
    holdTransactionId: transfer.holdTxId,
  });
}

/**
 * Apply a provider state. MUST run inside a DB transaction. Idempotent and
 * terminal-state safe: SUCCESS can only move to REVERSED; FAILED/REVERSED never
 * regress. Ledger postings use deterministic keys.
 */
export async function applyTransferProviderStatus(
  tx: DbTransaction,
  input: {
    reference: string;
    status: ProviderTransferStatus;
    providerReference?: string;
    feeMinor?: bigint;
    failureReason?: string;
    attemptOutcome?: "RECONCILED" | "SUCCEEDED" | "FAILED" | "PENDING";
    /**
     * True when the status came from a provider GET (not a webhook payload).
     * Only then may a terminal state be corrected (e.g. FAILED -> SUCCESS)
     * because the provider's current record is authoritative.
     */
    authoritative?: boolean;
  },
): Promise<Transfer | null> {
  const [transfer] = await tx
    .select()
    .from(transfers)
    .where(eq(transfers.reference, input.reference))
    .for("update")
    .limit(1);
  if (!transfer) return null;

  await recordAttempt(
    tx,
    transfer.id,
    input.attemptOutcome ?? "RECONCILED",
    input.failureReason ?? null,
  );

  if (input.status === "SUCCEEDED") {
    if (transfer.state === "SUCCESS") {
      // A later success delivery may carry the fee / provider reference that
      // was missing when we settled. Backfill metadata only — never move money
      // again for an already-settled transfer.
      const nextFee =
        transfer.feeMinor === 0n && input.feeMinor !== undefined
          ? input.feeMinor
          : transfer.feeMinor;
      const nextProviderReference = transfer.providerReference ?? input.providerReference ?? null;
      if (
        nextFee !== transfer.feeMinor ||
        nextProviderReference !== transfer.providerReference
      ) {
        const [updated] = await tx
          .update(transfers)
          .set({
            feeMinor: nextFee,
            providerReference: nextProviderReference,
            updatedAt: new Date(),
          })
          .where(eq(transfers.id, transfer.id))
          .returning();
        return updated ?? transfer;
      }
      return transfer;
    }
    if (transfer.state === "FAILED" || transfer.state === "REVERSED") {
      if (!input.authoritative) {
        // Provider says paid, we already refunded. Terminal states never
        // regress; record the contradiction for reconciliation/alerting
        // instead of silently moving money a second time.
        await writeAuditLog(tx, {
          action: "transfer.contradictory_event",
          actorUserId: null,
          actorRole: "system",
          entityType: "transfer",
          entityId: transfer.id,
          metadata: { incoming: "SUCCEEDED", local: transfer.state },
        });
        return transfer;
      }

      // Provider GET confirms the payout actually settled after we had
      // released/refunded the hold. Correct the ledger: user salary bears the
      // payout and provider float is reduced (the release credited salary, so
      // debit salary back out and credit provider float).
      const system = await ensureSystemAccounts(tx);
      const salary = await getOrCreateSalaryAccount(tx, await userIdForTransfer(tx, transfer));
      const posting = await postWithinTransaction(tx, {
        reference: `transfer_settle_correct:${transfer.id}`,
        kind: "TRANSFER_SETTLE",
        idempotencyKey: `transfer_settle_correct:${transfer.id}`,
        description: "Beneficiary transfer settled after provider reconciliation",
        transferId: transfer.id,
        entries: [
          { accountId: salary.id, direction: "D", amountMinor: transfer.amountMinor },
          { accountId: system.PROVIDER_FLOAT.id, direction: "C", amountMinor: transfer.amountMinor },
        ],
      });

      const fee = input.feeMinor ?? transfer.feeMinor;
      const [updated] = await tx
        .update(transfers)
        .set({
          state: "SUCCESS",
          providerReference: input.providerReference ?? transfer.providerReference,
          feeMinor: fee,
          lastError: null,
          finalTxId: posting.transactionId,
          updatedAt: new Date(),
        })
        .where(eq(transfers.id, transfer.id))
        .returning();

      await markItem(tx, transfer, "SUCCESS");
      await notifyTransferOutcome(tx, transfer, "SUCCESS");
      await writeAuditLog(tx, {
        action: "transfer.reconciled_success",
        actorUserId: null,
        actorRole: "system",
        entityType: "transfer",
        entityId: transfer.id,
        metadata: {
          previousState: transfer.state,
          amountMinor: transfer.amountMinor.toString(),
          feeMinor: fee.toString(),
          providerReference: input.providerReference ?? null,
        },
      });
      return updated ?? transfer;
    }

    const system = await ensureSystemAccounts(tx);
    const posting = await postWithinTransaction(tx, {
      reference: `transfer_settle:${transfer.id}`,
      kind: "TRANSFER_SETTLE",
      idempotencyKey: `transfer_settle:${transfer.id}`,
      description: "Beneficiary transfer settled",
      transferId: transfer.id,
      entries: [
        {
          accountId: system.PAYOUT_IN_FLIGHT.id,
          direction: "D",
          amountMinor: transfer.amountMinor,
        },
        { accountId: system.PROVIDER_FLOAT.id, direction: "C", amountMinor: transfer.amountMinor },
      ],
    });

    // The provider fee is charged to the organisation's own provider balance,
    // not to this user's funds. The user-level ledger models only user money,
    // so the fee is recorded on the transfer but NOT posted here (posting it
    // against PROVIDER_FLOAT would overdraw the derived float when a salary is
    // fully allocated). An organisation-level ledger would carry this expense.
    const fee = input.feeMinor ?? transfer.feeMinor;

    const [updated] = await tx
      .update(transfers)
      .set({
        state: "SUCCESS",
        providerReference: input.providerReference ?? transfer.providerReference,
        feeMinor: fee,
        lastError: null,
        finalTxId: posting.transactionId,
        updatedAt: new Date(),
      })
      .where(eq(transfers.id, transfer.id))
      .returning();

    await markItem(tx, transfer, "SUCCESS");
    await notifyTransferOutcome(tx, transfer, "SUCCESS");
    await writeAuditLog(tx, {
      action: "transfer.succeeded",
      actorUserId: null,
      actorRole: "system",
      entityType: "transfer",
      entityId: transfer.id,
      metadata: {
        amountMinor: transfer.amountMinor.toString(),
        feeMinor: fee.toString(),
        providerReference: input.providerReference ?? null,
      },
    });
    return updated ?? transfer;
  }

  if (input.status === "PENDING" || input.status === "PROCESSING") {
    if (TERMINAL.includes(transfer.state)) return transfer;
    const [updated] = await tx
      .update(transfers)
      .set({
        state: "PENDING",
        providerReference: input.providerReference ?? transfer.providerReference,
        lastError: null,
        updatedAt: new Date(),
      })
      .where(and(eq(transfers.id, transfer.id), eq(transfers.state, transfer.state)))
      .returning();
    return updated ?? transfer;
  }

  // FAILED or REVERSED.
  if (transfer.state === "FAILED" || transfer.state === "REVERSED") return transfer;
  if (transfer.state === "SUCCESS") {
    if (input.status !== "REVERSED" && !(input.authoritative && input.status === "FAILED")) {
      // A stale/out-of-order `failed` after a settled payout must not refund
      // the user while the beneficiary was paid. Only an explicit reversal (or
      // an authoritative provider GET confirming failure) may correct a
      // settled transfer.
      await writeAuditLog(tx, {
        action: "transfer.contradictory_event",
        actorUserId: null,
        actorRole: "system",
        entityType: "transfer",
        entityId: transfer.id,
        metadata: { incoming: input.status, local: transfer.state },
      });
      return transfer;
    }

    // Provider reversed (or authoritatively failed) a settled payout: money
    // returns to the salary account.
    const outcomeState: "REVERSED" | "FAILED" =
      input.status === "REVERSED" ? "REVERSED" : "FAILED";
    const system = await ensureSystemAccounts(tx);
    const salary = await getOrCreateSalaryAccount(tx, await userIdForTransfer(tx, transfer));
    const posting = await postWithinTransaction(tx, {
      reference: `transfer_reverse:${transfer.id}`,
      kind: "TRANSFER_REVERSE",
      idempotencyKey: `transfer_reverse:${transfer.id}`,
      description:
        outcomeState === "REVERSED"
          ? "Payout reversed by provider"
          : "Payout failed after provider reconciliation",
      transferId: transfer.id,
      entries: [
        { accountId: system.PROVIDER_FLOAT.id, direction: "D", amountMinor: transfer.amountMinor },
        { accountId: salary.id, direction: "C", amountMinor: transfer.amountMinor },
      ],
    });

    const [updated] = await tx
      .update(transfers)
      .set({
        state: outcomeState,
        lastError:
          input.failureReason?.slice(0, 200) ?? (outcomeState === "REVERSED" ? "REVERSED" : "FAILED"),
        finalTxId: posting.transactionId,
        updatedAt: new Date(),
      })
      .where(eq(transfers.id, transfer.id))
      .returning();

    await markItem(tx, transfer, "FAILED");
    await notifyTransferOutcome(tx, transfer, outcomeState);
    await writeAuditLog(tx, {
      action: outcomeState === "REVERSED" ? "transfer.reversed" : "transfer.failed",
      actorUserId: null,
      actorRole: "system",
      entityType: "transfer",
      entityId: transfer.id,
      metadata: {
        amountMinor: transfer.amountMinor.toString(),
        ...(outcomeState === "FAILED" ? { reconciledFrom: "SUCCESS" } : {}),
      },
    });
    return updated ?? transfer;
  }

  // HELD / SUBMITTED / PENDING / UNCERTAIN: release the hold back to salary.
  const system = await ensureSystemAccounts(tx);
  const salary = await getOrCreateSalaryAccount(tx, await userIdForTransfer(tx, transfer));
  const posting = await postWithinTransaction(tx, {
    reference: `transfer_release:${transfer.id}`,
    kind: "TRANSFER_REVERSE",
    idempotencyKey: `transfer_release:${transfer.id}`,
    description: "Beneficiary transfer failed; funds returned",
    transferId: transfer.id,
    entries: [
      {
        accountId: system.PAYOUT_IN_FLIGHT.id,
        direction: "D",
        amountMinor: transfer.amountMinor,
      },
      { accountId: salary.id, direction: "C", amountMinor: transfer.amountMinor },
    ],
  });

  const [updated] = await tx
    .update(transfers)
    .set({
      state: input.status === "REVERSED" ? "REVERSED" : "FAILED",
      lastError: input.failureReason?.slice(0, 200) ?? "FAILED",
      finalTxId: posting.transactionId,
      updatedAt: new Date(),
    })
    .where(eq(transfers.id, transfer.id))
    .returning();

  await markItem(tx, transfer, "FAILED");
  await notifyTransferOutcome(tx, transfer, input.status === "REVERSED" ? "REVERSED" : "FAILED");
  await writeAuditLog(tx, {
    action: "transfer.failed",
    actorUserId: null,
    actorRole: "system",
    entityType: "transfer",
    entityId: transfer.id,
    metadata: {
      amountMinor: transfer.amountMinor.toString(),
      reason: input.failureReason?.slice(0, 100) ?? null,
    },
  });
  return updated ?? transfer;
}

async function userIdForTransfer(tx: DbTransaction, transfer: Transfer): Promise<string> {
  const [item] = await tx
    .select({ executionId: splitExecutionItems.executionId })
    .from(splitExecutionItems)
    .where(eq(splitExecutionItems.id, transfer.executionItemId))
    .limit(1);
  if (!item) throw new Error("transfer item not found");

  const [execution] = await tx
    .select({ userId: splitExecutions.userId })
    .from(splitExecutions)
    .where(eq(splitExecutions.id, item.executionId))
    .limit(1);
  if (!execution) throw new Error("transfer execution not found");
  return execution.userId;
}

export function createTransferService({ db, provider, encryptionKey }: TransferServiceDeps) {
  async function loadTransfer(id: string): Promise<Transfer> {
    const [row] = await db.select().from(transfers).where(eq(transfers.id, id)).limit(1);
    if (!row) throw new Error("transfer not found");
    return row;
  }

  async function applyStatus(
    reference: string,
    status: ProviderTransferStatus,
    details: {
      providerReference?: string;
      feeMinor?: bigint;
      failureReason?: string;
      attemptOutcome?: "RECONCILED" | "SUCCEEDED" | "FAILED" | "PENDING";
      authoritative?: boolean;
    } = {},
  ): Promise<Transfer | null> {
    return db.transaction((tx) =>
      applyTransferProviderStatus(tx, {
        reference,
        status,
        providerReference: details.providerReference,
        feeMinor: details.feeMinor,
        failureReason: details.failureReason,
        attemptOutcome: details.attemptOutcome,
        authoritative: details.authoritative,
      }),
    );
  }

  async function submit(transfer: Transfer): Promise<Transfer> {
    const [claimed] = await db
      .update(transfers)
      .set({ state: "SUBMITTED", attempts: sql`${transfers.attempts} + 1`, updatedAt: new Date() })
      .where(and(eq(transfers.id, transfer.id), eq(transfers.state, "HELD")))
      .returning();
    if (!claimed) return loadTransfer(transfer.id);

    const [beneficiary] = await db
      .select()
      .from(beneficiaries)
      .where(eq(beneficiaries.id, transfer.beneficiaryId))
      .limit(1);
    if (!beneficiary) {
      await applyStatus(transfer.reference, "FAILED", {
        failureReason: "BENEFICIARY_MISSING",
        attemptOutcome: "FAILED",
      });
      return loadTransfer(transfer.id);
    }

    try {
      const result = await provider.transfer(
        {
          reference: transfer.reference,
          amountMinor: transfer.amountMinor,
          currency: "NGN",
          recipient: {
            bankCode: beneficiary.bankCode,
            bankName: beneficiary.bankName,
            accountNumber: decryptSecret(beneficiary.accountNumberEnc, encryptionKey),
            accountName: beneficiary.accountName,
          },
          narration: "PaySplit salary split",
          metadata: { transferId: transfer.id },
        },
        transfer.idempotencyKey,
      );

      await applyStatus(transfer.reference, result.status, {
        providerReference: result.providerRef,
        feeMinor: result.feeMinor,
        failureReason: result.failureReason,
        attemptOutcome:
          result.status === "SUCCEEDED"
            ? "SUCCEEDED"
            : result.status === "FAILED" || result.status === "REVERSED"
              ? "FAILED"
              : "PENDING",
      });
    } catch (error) {
      if (error instanceof PaymentConfigurationError) {
        await db
          .update(transfers)
          .set({ state: "HELD", lastError: "PROVIDER_NOT_CONFIGURED", updatedAt: new Date() })
          .where(and(eq(transfers.id, transfer.id), eq(transfers.state, "SUBMITTED")));
        return loadTransfer(transfer.id);
      }

      if (error instanceof PaymentRejectedError) {
        if (error.code === "duplicate_reference") {
          // Never create a second payout; adopt the provider's record.
          try {
            const existing = await provider.getTransfer(transfer.reference);
            await applyStatus(transfer.reference, existing.status, {
              providerReference: existing.providerRef,
              feeMinor: existing.feeMinor,
              failureReason: existing.failureReason,
              attemptOutcome: "RECONCILED",
            });
            return loadTransfer(transfer.id);
          } catch {
            await markUncertain(transfer.id, "DUPLICATE_REFERENCE_UNRESOLVED");
            return loadTransfer(transfer.id);
          }
        }

        await applyStatus(transfer.reference, "FAILED", {
          failureReason: error.code,
          attemptOutcome: "FAILED",
        });
        return loadTransfer(transfer.id);
      }

      if (error instanceof PaymentUnavailableError) {
        await markUncertain(transfer.id, "PROVIDER_UNAVAILABLE");
        return loadTransfer(transfer.id);
      }

      await markUncertain(transfer.id, "UNKNOWN_ERROR");
      return loadTransfer(transfer.id);
    }

    return loadTransfer(transfer.id);
  }

  async function markUncertain(id: string, reason: string): Promise<void> {
    const [updated] = await db
      .update(transfers)
      .set({ state: "UNCERTAIN", lastError: reason, updatedAt: new Date() })
      .where(
        and(eq(transfers.id, id), notInArray(transfers.state, ["SUCCESS", "FAILED", "REVERSED"])),
      )
      .returning();
    // A webhook may have made the transfer terminal while the provider call was
    // in flight; never regress a terminal state.
    if (!updated) return;

    await db.transaction(async (tx) => {
      await recordAttempt(tx, id, "UNCERTAIN", reason);
      await refreshExecutionForTransfer(tx, id);
    });
  }

  async function getOwnedTransfer(userId: string, id: string): Promise<Transfer> {
    const transfer = await loadTransfer(id);
    const [item] = await db
      .select({ executionId: splitExecutionItems.executionId })
      .from(splitExecutionItems)
      .where(eq(splitExecutionItems.id, transfer.executionItemId))
      .limit(1);
    if (!item) throw new NotFoundError("Transfer not found.");
    const [execution] = await db
      .select({ userId: splitExecutions.userId })
      .from(splitExecutions)
      .where(eq(splitExecutions.id, item.executionId))
      .limit(1);
    if (!execution || execution.userId !== userId) {
      throw new NotFoundError("Transfer not found.");
    }
    return transfer;
  }

  async function reconcileTransfer(transferId: string): Promise<TransferView> {
    const transfer = await loadTransfer(transferId);
    if (TERMINAL.includes(transfer.state)) return toTransferView(transfer);

    try {
      const remote = await provider.getTransfer(transfer.reference);
      const updated = await applyStatus(transfer.reference, remote.status, {
        providerReference: remote.providerRef,
        feeMinor: remote.feeMinor,
        failureReason: remote.failureReason,
        attemptOutcome: "RECONCILED",
        authoritative: true,
      });
      return toTransferView(updated ?? transfer);
    } catch (error) {
      if (error instanceof PaymentUnavailableError) {
        // Still unknown; do not retry the payout.
        return toTransferView(transfer);
      }
      if (error instanceof PaymentRejectedError) {
        if (error.code === "not_found" || error.code === "http_404") {
          // 404 only proves a claimed-but-never-delivered POST did not happen.
          // That holds for SUBMITTED (process died after claiming, before the
          // request reached the provider). For UNCERTAIN/PENDING the POST may
          // still settle, so retain the hold and leave the state unchanged.
          const current = await loadTransfer(transferId);
          if (TERMINAL.includes(current.state)) return toTransferView(current);
          if (current.state !== "SUBMITTED") {
            await db
              .update(transfers)
              .set({ lastError: "PROVIDER_NOT_FOUND", updatedAt: new Date() })
              .where(eq(transfers.id, transferId));
            return toTransferView(await loadTransfer(transferId));
          }
          const released = await applyStatus(transfer.reference, "FAILED", {
            failureReason: "PROVIDER_NOT_FOUND",
            attemptOutcome: "RECONCILED",
          });
          return toTransferView(released ?? transfer);
        }

        getLogger().warn(
          { transferId, code: error.code },
          "transfer reconciliation rejected by provider",
        );
        await db
          .update(transfers)
          .set({ lastError: error.code.slice(0, 100), updatedAt: new Date() })
          .where(eq(transfers.id, transferId));
        return toTransferView(await loadTransfer(transferId));
      }
      throw error;
    }
  }

  async function processPending(
    limit = 10,
  ): Promise<{ submitted: number; reconciled: number }> {
    const held = await db
      .select()
      .from(transfers)
      .where(eq(transfers.state, "HELD"))
      .limit(Math.min(Math.max(limit, 1), 25));

    let submitted = 0;
    for (const transfer of held) {
      const result = await submit(transfer);
      if (result.state !== "HELD") submitted += 1;
    }

    const staleCutoff = new Date(Date.now() - 30_000);
    const open = await db
      .select()
      .from(transfers)
      .where(
        and(
          inArray(transfers.state, ["PENDING", "SUBMITTED", "UNCERTAIN"]),
          lt(transfers.updatedAt, staleCutoff),
        ),
      )
      .limit(Math.min(Math.max(limit, 1), 25));

    let reconciled = 0;
    for (const transfer of open) {
      try {
        await reconcileTransfer(transfer.id);
        reconciled += 1;
      } catch {
        // Leave it for the next tick; state stays UNCERTAIN/PENDING.
      }
    }

    return { submitted, reconciled };
  }

  return {
    async getTransfer(userId: string, id: string): Promise<TransferView> {
      return toTransferView(await getOwnedTransfer(userId, id));
    },
    processPending,
    reconcile: reconcileTransfer,
    submit,
  };
}

export type TransferService = ReturnType<typeof createTransferService>;

let defaultService: TransferService | undefined;

export function getTransferService(): TransferService {
  defaultService ??= createTransferService({
    db: getDb(),
    provider: {
      createVirtualAccount: (input, key) =>
        getPaymentProvider().createVirtualAccount(input, key),
      getVirtualAccount: (reference) => getPaymentProvider().getVirtualAccount(reference),
      listBanks: () => getPaymentProvider().listBanks(),
      resolveBankAccount: (input) => getPaymentProvider().resolveBankAccount(input),
      transfer: (input, key) => getPaymentProvider().transfer(input, key),
      getTransfer: (reference) => getPaymentProvider().getTransfer(reference),
    },
    encryptionKey: env().ENCRYPTION_KEY,
  });
  return defaultService;
}
