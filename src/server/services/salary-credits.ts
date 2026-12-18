import { and, eq } from "drizzle-orm";

import { assertCurrency, DEFAULT_CURRENCY, type Currency } from "@/core/money";
import { lagosMonthKey } from "@/core/time";
import type { DbExecutor, DbTransaction } from "@/server/db/types";
import { getOrCreateSalaryAccount, ensureSystemAccounts } from "@/server/ledger/accounts";
import { postWithinTransaction } from "@/server/ledger/post";
import { salaryCredits } from "@/server/db/schema/payments";
import { emitSalaryReceived } from "@/server/services/notifications";

export class SalaryCreditConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SalaryCreditConflictError";
  }
}

export interface SalaryCreditInput {
  userId: string;
  virtualAccountId: string;
  amountMinor: bigint;
  providerReference: string;
  providerEventId?: string | null;
  paidAt?: Date | null;
  source?: "provider" | "admin_test";
  adminRunId?: string | null;
  adminUserId?: string | null;
  currency?: Currency;
}

export interface SalaryCreditResult {
  creditId: string;
  ledgerTransactionId: string;
  created: boolean;
}

function cycleKeyFor(date: Date): string {
  // Cycle boundaries are Lagos calendar months (ADR-004), not UTC months.
  return lagosMonthKey(date);
}

/**
 * Record one confirmed salary credit and its single SALARY_IN posting. Must be
 * called inside a caller-owned transaction. Idempotent on the provider
 * transaction id: a duplicate webhook returns the original credit and posting.
 */
export async function recordSalaryCredit(
  tx: DbTransaction,
  input: SalaryCreditInput,
): Promise<SalaryCreditResult> {
  if (typeof input.amountMinor !== "bigint" || input.amountMinor <= 0n) {
    throw new RangeError("salary credit amount must be a positive bigint of minor units");
  }
  const currency = assertCurrency(input.currency ?? DEFAULT_CURRENCY);
  const paidAt = input.paidAt ?? new Date();

  const [inserted] = await tx
    .insert(salaryCredits)
    .values({
      userId: input.userId,
      virtualAccountId: input.virtualAccountId,
      amountMinor: input.amountMinor,
      currency,
      providerReference: input.providerReference,
      providerEventId: input.providerEventId ?? null,
      cycleKey: cycleKeyFor(paidAt),
      source: input.source ?? "provider",
      paidAt,
      adminRunId: input.adminRunId ?? null,
      adminUserId: input.adminUserId ?? null,
    })
    .onConflictDoNothing({ target: salaryCredits.providerReference })
    .returning();

  let credit = inserted;

  if (!credit) {
    const [existing] = await tx
      .select()
      .from(salaryCredits)
      .where(eq(salaryCredits.providerReference, input.providerReference))
      .limit(1);

    if (!existing) {
      throw new SalaryCreditConflictError("salary credit disappeared while recording");
    }
    if (existing.userId !== input.userId || existing.amountMinor !== input.amountMinor) {
      throw new SalaryCreditConflictError(
        "provider transaction id reused with a different user or amount",
      );
    }
    if (existing.ledgerTxId) {
      return {
        creditId: existing.id,
        ledgerTransactionId: existing.ledgerTxId,
        created: false,
      };
    }
    // A previous attempt persisted the credit but not its posting. Repair it
    // with the same deterministic idempotency key.
    credit = existing;
  }

  const system = await ensureSystemAccounts(tx, currency);
  const salary = await getOrCreateSalaryAccount(tx, input.userId, currency);

  const posting = await postWithinTransaction(tx, {
    reference: `salary_credit:${credit.id}`,
    kind: "SALARY_IN",
    idempotencyKey: `salary_credit:${input.providerReference}`,
    description: "Salary credit received",
    currency,
    entries: [
      { accountId: system.PROVIDER_FLOAT.id, direction: "D", amountMinor: input.amountMinor },
      { accountId: salary.id, direction: "C", amountMinor: input.amountMinor },
    ],
  });

  await tx
    .update(salaryCredits)
    .set({ ledgerTxId: posting.transactionId })
    .where(eq(salaryCredits.id, credit.id));

  // In-app + optional email notification. Deduped per credit, so a redelivered
  // webhook cannot notify twice. No network I/O happens here. Admin test
  // credits are operational activity and are not announced as a real salary.
  if ((input.source ?? "provider") !== "admin_test") {
    await emitSalaryReceived(tx, {
      userId: input.userId,
      creditId: credit.id,
      ledgerTransactionId: posting.transactionId,
      amountMinor: input.amountMinor,
    });
  }

  return {
    creditId: credit.id,
    ledgerTransactionId: posting.transactionId,
    created: Boolean(inserted),
  };
}

/** Look up a credit by provider transaction id (tests/admin/reconciliation). */
export async function findSalaryCredit(
  tx: DbExecutor,
  providerReference: string,
) {
  const [row] = await tx
    .select()
    .from(salaryCredits)
    .where(
      and(
        eq(salaryCredits.providerReference, providerReference),
        eq(salaryCredits.provider, "hepaid"),
      ),
    )
    .limit(1);
  return row;
}
