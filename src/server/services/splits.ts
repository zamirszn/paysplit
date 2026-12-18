import "server-only";

import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { allocate, type AllocationDecision } from "@/core/allocation";
import { writeAuditLog } from "@/server/audit/log";
import { getDb } from "@/server/db/client";
import {
  beneficiaries,
  splitRules,
  wallets,
} from "@/server/db/schema/destinations";
import {
  splitExecutionItems,
  splitExecutions,
  transfers,
  type SplitExecution,
  type SplitExecutionStatus,
  type SplitItemStatus,
} from "@/server/db/schema/execution";
import { kycVerifications } from "@/server/db/schema/kyc";
import { ledgerAccounts } from "@/server/db/schema/ledger";
import { salaryCredits } from "@/server/db/schema/payments";
import type { AppDb, DbExecutor, DbTransaction } from "@/server/db/types";
import {
  ensureSystemAccounts,
  getOrCreateSalaryAccount,
  getOrCreateWalletAccount,
} from "@/server/ledger/accounts";
import { getAccountBalance } from "@/server/ledger/balances";
import { postWithinTransaction, lockLedgerAccounts } from "@/server/ledger/post";
import { ConflictError, KycRequiredError, NotFoundError } from "@/server/services/errors";

export interface SplitDecisionView {
  ruleId: string;
  priority: number;
  requestedMinor: string;
  allocatedMinor: string;
  availableAtTurnMinor: string;
  status: AllocationDecision["status"];
}

export interface SplitPreview {
  credit: { id: string; amountMinor: string; confirmedAt: string } | null;
  availableMinor: string;
  decisions: SplitDecisionView[];
  allocatedTotalMinor: string;
  remainderMinor: string;
}

export interface SplitItemView {
  id: string;
  ruleId: string;
  destinationType: "WALLET" | "BENEFICIARY";
  destination: Record<string, unknown>;
  priority: number;
  requestedMinor: string;
  allocatedMinor: string;
  status: SplitItemStatus;
  skipReason: string | null;
  ledgerTxId: string | null;
  transferId: string | null;
}

export interface SplitExecutionView {
  id: string;
  reference: string;
  salaryCreditId: string;
  trigger: "AUTO" | "MANUAL" | "ADMIN_TEST";
  status: SplitExecutionStatus;
  originalMinor: string;
  availableMinor: string;
  allocatedMinor: string;
  remainderMinor: string;
  startedAt: string;
  finishedAt: string | null;
  items?: SplitItemView[];
}

interface RuleWithDestination {
  rule: typeof splitRules.$inferSelect;
  wallet: typeof wallets.$inferSelect | undefined;
  beneficiary: typeof beneficiaries.$inferSelect | undefined;
}

function toDecisionViews(result: ReturnType<typeof allocate>): SplitDecisionView[] {
  return result.decisions.map((decision) => ({
    ruleId: decision.ruleId,
    priority: decision.priority,
    requestedMinor: decision.requestedMinor.toString(),
    allocatedMinor: decision.allocatedMinor.toString(),
    availableAtTurnMinor: decision.availableAtTurnMinor.toString(),
    status: decision.status,
  }));
}

async function loadActiveRules(
  executor: DbExecutor,
  userId: string,
): Promise<RuleWithDestination[]> {
  const rules = await executor
    .select()
    .from(splitRules)
    .where(
      and(
        eq(splitRules.userId, userId),
        eq(splitRules.status, "active"),
        isNull(splitRules.deletedAt),
      ),
    )
    .orderBy(asc(splitRules.priority), asc(splitRules.createdAt), asc(splitRules.id));

  if (rules.length === 0) return [];

  const walletIds = rules.map((rule) => rule.walletId).filter((id): id is string => Boolean(id));
  const beneficiaryIds = rules
    .map((rule) => rule.beneficiaryId)
    .filter((id): id is string => Boolean(id));

  const walletRows = walletIds.length
    ? await executor.select().from(wallets).where(inArray(wallets.id, walletIds))
    : [];
  const beneficiaryRows = beneficiaryIds.length
    ? await executor
        .select()
        .from(beneficiaries)
        .where(inArray(beneficiaries.id, beneficiaryIds))
    : [];

  const walletMap = new Map(walletRows.map((row) => [row.id, row]));
  const beneficiaryMap = new Map(beneficiaryRows.map((row) => [row.id, row]));

  return rules.map((rule) => ({
    rule,
    wallet: rule.walletId ? walletMap.get(rule.walletId) : undefined,
    beneficiary: rule.beneficiaryId ? beneficiaryMap.get(rule.beneficiaryId) : undefined,
  }));
}

async function isApproved(executor: DbExecutor, userId: string): Promise<boolean> {
  const [row] = await executor
    .select({ status: kycVerifications.status })
    .from(kycVerifications)
    .where(eq(kycVerifications.userId, userId))
    .limit(1);
  return row?.status === "APPROVED";
}

async function recomputeExecution(tx: DbTransaction, executionId: string): Promise<SplitExecution> {
  // Serialise concurrent recomputes (e.g. two transfer webhooks); otherwise a
  // read-modify-write of items + totals can persist a stale status.
  const [execution] = await tx
    .select()
    .from(splitExecutions)
    .where(eq(splitExecutions.id, executionId))
    .for("update")
    .limit(1);
  if (!execution) throw new Error("split execution not found");

  const items = await tx
    .select()
    .from(splitExecutionItems)
    .where(eq(splitExecutionItems.executionId, executionId));

  const allocated = items
    .filter((item) => item.status === "SUCCESS" || item.status === "PENDING")
    .reduce((total, item) => total + item.allocatedMinor, 0n);

  const pending = items.some((item) => item.status === "PENDING");
  const successes = items.filter((item) => item.status === "SUCCESS").length;
  const problems = items.filter(
    (item) =>
      item.status === "FAILED" ||
      item.status === "SKIPPED_INSUFFICIENT_FUNDS" ||
      item.status === "SKIPPED_ZERO",
  ).length;

  let status: SplitExecutionStatus;
  if (pending) status = "PENDING";
  else if (successes === 0) status = "FAILED";
  else if (problems > 0) status = "PARTIALLY_COMPLETED";
  else status = "SUCCESSFUL";

  const [updated] = await tx
    .update(splitExecutions)
    .set({
      status,
      allocatedMinor: allocated,
      remainderMinor: execution.availableMinor - allocated,
      finishedAt: pending ? null : new Date(),
    })
    .where(eq(splitExecutions.id, executionId))
    .returning();

  if (!updated) throw new Error("split execution could not be updated");
  return updated;
}

function toExecutionView(row: SplitExecution, items?: SplitItemView[]): SplitExecutionView {
  return {
    id: row.id,
    reference: row.reference,
    salaryCreditId: row.salaryCreditId,
    trigger: row.trigger,
    status: row.status,
    originalMinor: row.originalMinor.toString(),
    availableMinor: row.availableMinor.toString(),
    allocatedMinor: row.allocatedMinor.toString(),
    remainderMinor: row.remainderMinor.toString(),
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    ...(items ? { items } : {}),
  };
}

/**
 * Lock every account a salary-credit transaction will touch, in one sorted
 * batch, BEFORE any posting. The webhook path composes SALARY_IN and split
 * planning in one transaction; acquiring the union up front keeps the whole
 * transaction in the same global uuid order as every other ledger writer.
 */
export async function prelockSalaryCreditAccounts(
  tx: DbTransaction,
  userId: string,
): Promise<void> {
  const system = await ensureSystemAccounts(tx);
  const salary = await getOrCreateSalaryAccount(tx, userId);
  const activeRules = await loadActiveRules(tx, userId);

  const ids = new Set<string>([salary.id, system.PROVIDER_FLOAT.id, system.PAYOUT_IN_FLIGHT.id]);
  for (const { rule } of activeRules) {
    if (rule.destinationType === "WALLET" && rule.walletId) {
      const account = await getOrCreateWalletAccount(tx, rule.walletId);
      ids.add(account.id);
    }
  }
  await lockLedgerAccounts(tx, [...ids]);
}

/**
 * Plan and post one split for a confirmed salary credit. MUST run inside a DB
 * transaction. Returns null when the user is not KYC-approved or has no active
 * rules (the credit is left unexecuted so a later Run Now/tick can handle it).
 */
export async function planSplitForCredit(
  tx: DbTransaction,
  input: { creditId: string; trigger: "AUTO" | "MANUAL" | "ADMIN_TEST" },
): Promise<SplitExecution | null> {
  const [credit] = await tx
    .select()
    .from(salaryCredits)
    .where(eq(salaryCredits.id, input.creditId))
    .for("update")
    .limit(1);
  if (!credit) throw new Error("salary credit not found");

  const [existing] = await tx
    .select()
    .from(splitExecutions)
    .where(eq(splitExecutions.salaryCreditId, credit.id))
    .limit(1);
  if (existing) return existing;

  if (!(await isApproved(tx, credit.userId))) return null;

  const activeRules = await loadActiveRules(tx, credit.userId);
  if (activeRules.length === 0) return null;

  const salary = await getOrCreateSalaryAccount(tx, credit.userId);
  const system = await ensureSystemAccounts(tx);

  // Pre-lock every account this run may touch in one global order (salary,
  // in-flight payouts and every active wallet account), so reading the balance
  // and then posting cannot race another split or a wallet move.
  const lockIds = new Set<string>([salary.id, system.PAYOUT_IN_FLIGHT.id]);
  for (const { rule } of activeRules) {
    if (rule.destinationType === "WALLET" && rule.walletId) {
      const account = await getOrCreateWalletAccount(tx, rule.walletId);
      lockIds.add(account.id);
    }
  }
  await lockLedgerAccounts(tx, [...lockIds]);

  const balance = (await getAccountBalance(tx, salary.id))?.balanceMinor ?? 0n;
  const availableMinor = credit.amountMinor < balance ? credit.amountMinor : balance;

  const result = allocate({
    originalMinor: credit.amountMinor,
    availableMinor,
    rules: activeRules.map(({ rule }) => ({
      id: rule.id,
      priority: rule.priority,
      createdAt: rule.createdAt,
      method: rule.method,
      ...(rule.method === "FIXED"
        ? { fixedMinor: rule.fixedMinor ?? 0n }
        : { percentBps: rule.percentBps ?? 0 }),
    })),
  });

  const [execution] = await tx
    .insert(splitExecutions)
    .values({
      reference: `split:${credit.id}`,
      userId: credit.userId,
      salaryCreditId: credit.id,
      trigger: input.trigger,
      status: "PENDING",
      originalMinor: credit.amountMinor,
      availableMinor,
      allocatedMinor: 0n,
      remainderMinor: availableMinor,
    })
    .returning();
  if (!execution) throw new Error("split execution could not be created");

  const rulesById = new Map(activeRules.map((entry) => [entry.rule.id, entry]));

  for (const decision of result.decisions) {
    const entry = rulesById.get(decision.ruleId);
    if (!entry) throw new Error("allocation decision references an unknown rule");
    const { rule, wallet, beneficiary } = entry;

    const destinationSnapshot =
      rule.destinationType === "WALLET"
        ? {
            id: wallet?.id ?? rule.walletId,
            type: "WALLET",
            name: wallet?.name ?? "Wallet",
            category: wallet?.category ?? "OTHER",
          }
        : {
            id: beneficiary?.id ?? rule.beneficiaryId,
            type: "BENEFICIARY",
            name: beneficiary?.name ?? "Beneficiary",
            category: beneficiary?.category ?? "OTHER",
            bankCode: beneficiary?.bankCode ?? null,
            bankName: beneficiary?.bankName ?? null,
            accountLast4: beneficiary?.accountLast4 ?? null,
            accountName: beneficiary?.accountName ?? null,
          };

    const [item] = await tx
      .insert(splitExecutionItems)
      .values({
        executionId: execution.id,
        ruleId: rule.id,
        destinationType: rule.destinationType,
        destinationId:
          rule.destinationType === "WALLET"
            ? (rule.walletId ?? "")
            : (rule.beneficiaryId ?? ""),
        ruleSnapshot: {
          id: rule.id,
          name: rule.name,
          method: rule.method,
          fixedMinor: rule.fixedMinor?.toString() ?? null,
          percentBps: rule.percentBps,
          priority: rule.priority,
        },
        destinationSnapshot,
        priority: rule.priority,
        requestedMinor: decision.requestedMinor,
        allocatedMinor: 0n,
        status:
          decision.status === "ALLOCATE"
            ? "PENDING"
            : decision.status === "SKIP_ZERO"
              ? "SKIPPED_ZERO"
              : "SKIPPED_INSUFFICIENT_FUNDS",
        skipReason:
          decision.status === "SKIP_ZERO"
            ? "ZERO_AMOUNT"
            : decision.status === "SKIP_INSUFFICIENT"
              ? "INSUFFICIENT_FUNDS"
              : null,
      })
      .returning();
    if (!item) throw new Error("split item could not be created");

    if (decision.status !== "ALLOCATE") continue;

    if (rule.destinationType === "WALLET" && rule.walletId) {
      const walletAccount = await getOrCreateWalletAccount(tx, rule.walletId);
      const posting = await postWithinTransaction(tx, {
        reference: `wallet_alloc:${execution.id}:${rule.id}`,
        kind: "WALLET_ALLOCATION",
        idempotencyKey: `wallet_alloc:${execution.id}:${rule.id}`,
        description: "Salary allocated to wallet",
        executionId: execution.id,
        entries: [
          { accountId: salary.id, direction: "D", amountMinor: decision.allocatedMinor },
          { accountId: walletAccount.id, direction: "C", amountMinor: decision.allocatedMinor },
        ],
      });

      await tx
        .update(splitExecutionItems)
        .set({
          status: "SUCCESS",
          allocatedMinor: decision.allocatedMinor,
          ledgerTxId: posting.transactionId,
        })
        .where(eq(splitExecutionItems.id, item.id));
      continue;
    }

    if (rule.destinationType === "BENEFICIARY" && rule.beneficiaryId) {
      const hold = await postWithinTransaction(tx, {
        reference: `transfer_hold:${execution.id}:${rule.id}`,
        kind: "TRANSFER_HOLD",
        idempotencyKey: `transfer_hold:${execution.id}:${rule.id}`,
        description: "Funds held for beneficiary transfer",
        executionId: execution.id,
        entries: [
          { accountId: salary.id, direction: "D", amountMinor: decision.allocatedMinor },
          { accountId: system.PAYOUT_IN_FLIGHT.id, direction: "C", amountMinor: decision.allocatedMinor },
        ],
      });

      const [transfer] = await tx
        .insert(transfers)
        .values({
          reference: `${execution.id}_${rule.id}`,
          idempotencyKey: `${execution.id}_${rule.id}`,
          executionItemId: item.id,
          beneficiaryId: rule.beneficiaryId,
          amountMinor: decision.allocatedMinor,
          currency: "NGN",
          state: "HELD",
          feeMinor: 0n,
          holdTxId: hold.transactionId,
        })
        .returning();
      if (!transfer) throw new Error("transfer could not be created");

      await tx
        .update(splitExecutionItems)
        .set({
          status: "PENDING",
          allocatedMinor: decision.allocatedMinor,
          ledgerTxId: hold.transactionId,
          transferId: transfer.id,
        })
        .where(eq(splitExecutionItems.id, item.id));
      continue;
    }

    // Destination vanished between rule validation and execution.
    await tx
      .update(splitExecutionItems)
      .set({ status: "FAILED", skipReason: "DESTINATION_UNAVAILABLE" })
      .where(eq(splitExecutionItems.id, item.id));
  }

  const settled = await recomputeExecution(tx, execution.id);

  await writeAuditLog(tx, {
    action: "split.executed",
    actorUserId: credit.userId,
    actorRole: "system",
    entityType: "split_execution",
    entityId: execution.id,
    metadata: {
      trigger: input.trigger,
      status: settled.status,
      originalMinor: settled.originalMinor.toString(),
      availableMinor: settled.availableMinor.toString(),
      allocatedMinor: settled.allocatedMinor.toString(),
      remainderMinor: settled.remainderMinor.toString(),
      salaryCreditId: credit.id,
    },
  });

  return settled;
}

/** Recompute an execution after a transfer settles/fails. */
export async function refreshExecutionForTransfer(
  tx: DbTransaction,
  transferId: string,
): Promise<void> {
  const [transfer] = await tx
    .select()
    .from(transfers)
    .where(eq(transfers.id, transferId))
    .limit(1);
  if (!transfer) return;

  const [item] = await tx
    .select()
    .from(splitExecutionItems)
    .where(eq(splitExecutionItems.id, transfer.executionItemId))
    .limit(1);
  if (!item) return;

  await recomputeExecution(tx, item.executionId);
}

async function latestUnexecutedCredit(executor: DbExecutor, userId: string) {
  const [credit] = await executor
    .select()
    .from(salaryCredits)
    .where(
      and(
        eq(salaryCredits.userId, userId),
        sql`NOT EXISTS (
          SELECT 1 FROM ${splitExecutions}
          WHERE ${splitExecutions.salaryCreditId} = ${salaryCredits.id}
        )`,
      ),
    )
    .orderBy(desc(salaryCredits.confirmedAt))
    .limit(1);
  return credit ?? null;
}

export interface SplitServiceDeps {
  db: AppDb;
}

export function createSplitService({ db }: SplitServiceDeps) {
  return {
    async listExecutions(userId: string, limit = 50): Promise<SplitExecutionView[]> {
      const rows = await db
        .select()
        .from(splitExecutions)
        .where(eq(splitExecutions.userId, userId))
        .orderBy(desc(splitExecutions.startedAt))
        .limit(Math.min(Math.max(limit, 1), 100));
      return rows.map((row) => toExecutionView(row));
    },

    async getExecution(userId: string, id: string): Promise<SplitExecutionView> {
      const [row] = await db
        .select()
        .from(splitExecutions)
        .where(and(eq(splitExecutions.id, id), eq(splitExecutions.userId, userId)))
        .limit(1);
      if (!row) throw new NotFoundError("Split execution not found.");

      const items = await db
        .select()
        .from(splitExecutionItems)
        .where(eq(splitExecutionItems.executionId, row.id))
        .orderBy(asc(splitExecutionItems.priority));

      return toExecutionView(
        row,
        items.map((item) => ({
          id: item.id,
          ruleId: item.ruleId,
          destinationType: item.destinationType as "WALLET" | "BENEFICIARY",
          destination: item.destinationSnapshot as Record<string, unknown>,
          priority: item.priority,
          requestedMinor: item.requestedMinor.toString(),
          allocatedMinor: item.allocatedMinor.toString(),
          status: item.status,
          skipReason: item.skipReason,
          ledgerTxId: item.ledgerTxId,
          transferId: item.transferId,
        })),
      );
    },

    /** What Run Now would do, without writing anything. */
    async preview(userId: string): Promise<SplitPreview> {
      const credit = await latestUnexecutedCredit(db, userId);
      if (!credit) {
        return {
          credit: null,
          availableMinor: "0",
          decisions: [],
          allocatedTotalMinor: "0",
          remainderMinor: "0",
        };
      }

      const [salary] = await db
        .select()
        .from(ledgerAccounts)
        .where(
          and(
            eq(ledgerAccounts.type, "USER_SALARY"),
            eq(ledgerAccounts.ownerUserId, userId),
          ),
        )
        .limit(1);

      const balance = salary
        ? ((await getAccountBalance(db, salary.id))?.balanceMinor ?? 0n)
        : 0n;
      const availableMinor = credit.amountMinor < balance ? credit.amountMinor : balance;

      const rules = await loadActiveRules(db, userId);
      const result = allocate({
        originalMinor: credit.amountMinor,
        availableMinor,
        rules: rules.map(({ rule }) => ({
          id: rule.id,
          priority: rule.priority,
          createdAt: rule.createdAt,
          method: rule.method,
          ...(rule.method === "FIXED"
            ? { fixedMinor: rule.fixedMinor ?? 0n }
            : { percentBps: rule.percentBps ?? 0 }),
        })),
      });

      return {
        credit: {
          id: credit.id,
          amountMinor: credit.amountMinor.toString(),
          confirmedAt: credit.confirmedAt.toISOString(),
        },
        availableMinor: availableMinor.toString(),
        decisions: toDecisionViews(result),
        allocatedTotalMinor: result.allocatedTotalMinor.toString(),
        remainderMinor: result.remainderMinor.toString(),
      };
    },

    async runNow(userId: string): Promise<SplitExecutionView> {
      const [kyc] = await db
        .select({ status: kycVerifications.status })
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, userId))
        .limit(1);
      if (kyc?.status !== "APPROVED") throw new KycRequiredError();

      return db.transaction(async (tx) => {
        const credit = await latestUnexecutedCredit(tx, userId);

        if (!credit) {
          throw new ConflictError(
            "NO_ELIGIBLE_SALARY",
            "There is no unallocated salary available to split.",
          );
        }

        const execution = await planSplitForCredit(tx, {
          creditId: credit.id,
          trigger: "MANUAL",
        });

        if (!execution) {
          throw new ConflictError(
            "NO_ACTIVE_RULES",
            "Activate at least one split rule before running a split.",
          );
        }

        return toExecutionView(execution);
      });
    },

    /** Tick helper: split credits that were left unexecuted (no rules/KYC at the time). */
    async runEligibleAutoSplits(limit = 20): Promise<number> {
      const credits = await db
        .select({ id: salaryCredits.id })
        .from(salaryCredits)
        .where(
          sql`NOT EXISTS (
            SELECT 1 FROM ${splitExecutions}
            WHERE ${splitExecutions.salaryCreditId} = ${salaryCredits.id}
          )
          AND EXISTS (
            SELECT 1 FROM ${kycVerifications}
            WHERE ${kycVerifications.userId} = ${salaryCredits.userId}
              AND ${kycVerifications.status} = 'APPROVED'
          )
          AND EXISTS (
            SELECT 1 FROM ${splitRules}
            WHERE ${splitRules.userId} = ${salaryCredits.userId}
              AND ${splitRules.status} = 'active'
              AND ${splitRules.deletedAt} IS NULL
          )`,
        )
        .orderBy(asc(salaryCredits.confirmedAt))
        .limit(Math.min(Math.max(limit, 1), 50));

      let executed = 0;
      for (const credit of credits) {
        try {
          const result = await db.transaction((tx) =>
            planSplitForCredit(tx, { creditId: credit.id, trigger: "AUTO" }),
          );
          if (result) executed += 1;
        } catch {
          // Leave it for the next tick; the credit remains unexecuted.
        }
      }
      return executed;
    },
  };
}

export type SplitService = ReturnType<typeof createSplitService>;

let defaultService: SplitService | undefined;

export function getSplitService(): SplitService {
  defaultService ??= createSplitService({ db: getDb() });
  return defaultService;
}
