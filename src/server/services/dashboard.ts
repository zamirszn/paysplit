import { and, eq, sql } from "drizzle-orm";

import { currentLagosMonth, lagosDateKey } from "@/core/time";
import { nextSalaryDate, nextSplitDate } from "@/core/schedule";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema/auth";
import { ledgerAccounts } from "@/server/db/schema/ledger";
import { virtualAccounts } from "@/server/db/schema/payments";
import type { AppDb } from "@/server/db/types";
import { getAccountBalance } from "@/server/ledger/balances";
import { getEligibility } from "@/server/services/eligibility";
import { NotFoundError } from "@/server/services/errors";
import { createSplitService, type SplitExecutionView } from "@/server/services/splits";
import {
  createTransactionService,
  type TransactionView,
} from "@/server/services/transactions";
import { createWalletService, type WalletView } from "@/server/services/wallets";

export interface DashboardSalaryAccount {
  status: "pending" | "active" | "failed";
  bankCode: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountName: string | null;
  currency: string;
}

export interface DashboardRunNow {
  available: boolean;
  reason:
    | "READY"
    | "KYC_REQUIRED"
    | "NO_UNALLOCATED_SALARY"
    | "NO_ACTIVE_RULES"
    | "NO_ALLOCATABLE_FUNDS";
  creditId: string | null;
}

export interface DashboardView {
  profile: {
    firstName: string;
    lastName: string;
    email: string;
    emailVerified: boolean;
    timezone: string;
    expectedSalaryDay: number | null;
  };
  setup: {
    nextStep: string;
    kycStatus: string;
    emailVerified: boolean;
    profileComplete: boolean;
    hasSalaryAccount: boolean;
    activeRules: number;
    walletCount: number;
    prompts: Array<{ code: string; message: string }>;
  };
  salaryAccount: DashboardSalaryAccount | null;
  period: { key: string; label: string; fromDate: string; toDate: string };
  balances: {
    currency: "NGN";
    salaryMinor: string;
    walletsTotalMinor: string;
    totalMinor: string;
  };
  periodActivity: {
    salaryReceivedMinor: string;
    allocatedMinor: string;
    walletAllocatedMinor: string;
    beneficiaryAllocatedMinor: string;
    transferredMinor: string;
    splitCount: number;
  };
  nextDates: {
    expected: true;
    salaryDate: string | null;
    splitDate: string | null;
  };
  wallets: WalletView[];
  recentSplits: SplitExecutionView[];
  recentTransactions: TransactionView[];
  transfers: { pending: number; failed: number; uncertain: number };
  runNow: DashboardRunNow;
}

export interface DashboardServiceDeps {
  db: AppDb;
}

function setupPrompts(
  eligibility: Awaited<ReturnType<typeof getEligibility>>,
  hasSalaryAccount: boolean,
  activeRules: number,
): Array<{ code: string; message: string }> {
  const prompts: Array<{ code: string; message: string }> = [];
  if (!eligibility.emailVerified) {
    prompts.push({ code: "VERIFY_EMAIL", message: "Verify your email address to continue." });
  }
  if (!eligibility.profileComplete) {
    prompts.push({ code: "COMPLETE_PROFILE", message: "Add your country and phone number." });
  }
  if (eligibility.kycStatus !== "APPROVED") {
    // `nextStep` is COMPLETE_PROFILE whenever the profile is unfinished, which
    // the prompt above already covers — pushing it again would duplicate the
    // prompt (and its React key). Only surface a KYC step once the profile is done.
    if (eligibility.profileComplete) {
      prompts.push({
        code: eligibility.nextStep === "NONE" ? "KYC_REQUIRED" : eligibility.nextStep,
        message: "Complete identity verification to receive salary splits.",
      });
    }
  }
  if (!hasSalaryAccount && eligibility.kycStatus === "APPROVED") {
    prompts.push({
      code: "PROVISION_SALARY_ACCOUNT",
      message: "Create your dedicated salary account.",
    });
  }
  if (activeRules === 0) {
    prompts.push({
      code: "ADD_SPLIT_RULE",
      message: "Add a split rule so your next salary is allocated automatically.",
    });
  }
  return prompts;
}

export function createDashboardService({ db }: DashboardServiceDeps) {
  const wallets = createWalletService({ db });
  const transactions = createTransactionService({ db });
  const splits = createSplitService({ db });

  return {
    async get(userId: string, now: Date = new Date()): Promise<DashboardView> {
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) throw new NotFoundError("Profile not found.");

      const period = currentLagosMonth(now);
      const fromDate = lagosDateKey(period.from);
      const toDate = lagosDateKey(new Date(period.to.getTime() - 1));

      const eligibility = await getEligibility(db, userId);

      const [salaryAccountLedger] = await db
        .select()
        .from(ledgerAccounts)
        .where(
          and(
            eq(ledgerAccounts.type, "USER_SALARY"),
            eq(ledgerAccounts.ownerUserId, userId),
          ),
        )
        .limit(1);
      const salaryBalance = salaryAccountLedger
        ? ((await getAccountBalance(db, salaryAccountLedger.id))?.balanceMinor ?? 0n)
        : 0n;

      const [virtualAccount] = await db
        .select()
        .from(virtualAccounts)
        .where(eq(virtualAccounts.userId, userId))
        .limit(1);

      const walletViews = await wallets.list(userId);
      const walletsTotal = walletViews.reduce(
        (total, wallet) => total + BigInt(wallet.balanceMinor),
        0n,
      );

      const [salaryResult] = await db.execute<{ total: string }>(sql`
        SELECT COALESCE(SUM(amount_minor), 0)::text AS total
        FROM salary_credits
        WHERE user_id = ${userId}::uuid
          AND source = 'provider'
          AND confirmed_at >= ${period.from}
          AND confirmed_at < ${period.to}
      `).then((result) => result.rows);

      // Attribute executions/items to the owning salary credit's month so a
      // delayed Run Now across a month boundary stays in the credit's cycle.
      const [executionResult] = await db.execute<{
        allocated: string;
        runs: number;
      }>(sql`
        SELECT
          COALESCE(SUM(se.allocated_minor), 0)::text AS allocated,
          COUNT(*)::int AS runs
        FROM split_executions se
        JOIN salary_credits sc ON sc.id = se.salary_credit_id
        WHERE se.user_id = ${userId}::uuid
          AND sc.source = 'provider'
          AND sc.confirmed_at >= ${period.from}
          AND sc.confirmed_at < ${period.to}
      `).then((result) => result.rows);

      const [itemResult] = await db.execute<{
        wallet: string;
        beneficiary: string;
      }>(sql`
        SELECT
          COALESCE(SUM(CASE WHEN sei.destination_type = 'WALLET' AND sei.status = 'SUCCESS'
            THEN sei.allocated_minor ELSE 0 END), 0)::text AS wallet,
          COALESCE(SUM(CASE WHEN sei.destination_type = 'BENEFICIARY'
            AND sei.status IN ('SUCCESS', 'PENDING')
            THEN sei.allocated_minor ELSE 0 END), 0)::text AS beneficiary
        FROM split_execution_items sei
        JOIN split_executions se ON se.id = sei.execution_id
        JOIN salary_credits sc ON sc.id = se.salary_credit_id
        WHERE se.user_id = ${userId}::uuid
          AND sc.source = 'provider'
          AND sc.confirmed_at >= ${period.from}
          AND sc.confirmed_at < ${period.to}
      `).then((result) => result.rows);

      const [transferResult] = await db.execute<{
        transferred: string;
        pending: number;
        failed: number;
        uncertain: number;
      }>(sql`
        SELECT
          COALESCE(SUM(CASE WHEN t.state = 'SUCCESS' AND sc.source = 'provider'
            AND sc.confirmed_at >= ${period.from}
            AND sc.confirmed_at < ${period.to} THEN t.amount_minor ELSE 0 END), 0)::text AS transferred,
          COUNT(*) FILTER (WHERE t.state IN ('HELD', 'SUBMITTED', 'PENDING'))::int AS pending,
          COUNT(*) FILTER (WHERE t.state = 'FAILED')::int AS failed,
          COUNT(*) FILTER (WHERE t.state = 'UNCERTAIN')::int AS uncertain
        FROM transfers t
        JOIN split_execution_items sei ON sei.id = t.execution_item_id
        JOIN split_executions se ON se.id = sei.execution_id
        JOIN salary_credits sc ON sc.id = se.salary_credit_id
        WHERE se.user_id = ${userId}::uuid
      `).then((result) => result.rows);

      const [ruleResult] = await db.execute<{ active: number }>(sql`
        SELECT COUNT(*)::int AS active
        FROM split_rules
        WHERE user_id = ${userId}::uuid
          AND status = 'active'
          AND deleted_at IS NULL
      `).then((result) => result.rows);

      const [recentSplits, recentTransactions, preview] = await Promise.all([
        splits.listExecutions(userId, 5),
        transactions.list(userId, { limit: 8 }),
        splits.preview(userId),
      ]);

      const activeRules = ruleResult?.active ?? 0;
      let runNow: DashboardRunNow;
      if (!eligibility.canUseFinancialFeatures) {
        runNow = { available: false, reason: "KYC_REQUIRED", creditId: preview.credit?.id ?? null };
      } else if (!preview.credit) {
        runNow = { available: false, reason: "NO_UNALLOCATED_SALARY", creditId: null };
      } else if (activeRules === 0) {
        runNow = { available: false, reason: "NO_ACTIVE_RULES", creditId: preview.credit.id };
      } else if (BigInt(preview.allocatedTotalMinor) === 0n) {
        runNow = { available: false, reason: "NO_ALLOCATABLE_FUNDS", creditId: preview.credit.id };
      } else {
        runNow = { available: true, reason: "READY", creditId: preview.credit.id };
      }

      const salaryReceivedMinor = BigInt(salaryResult?.total ?? "0");
      const allocatedMinor = BigInt(executionResult?.allocated ?? "0");
      const walletAllocatedMinor = BigInt(itemResult?.wallet ?? "0");
      const beneficiaryAllocatedMinor = BigInt(itemResult?.beneficiary ?? "0");
      const transferredMinor = BigInt(transferResult?.transferred ?? "0");

      return {
        profile: {
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          emailVerified: user.emailVerified,
          timezone: user.timezone,
          expectedSalaryDay: user.expectedSalaryDay,
        },
        setup: {
          nextStep: eligibility.nextStep,
          kycStatus: eligibility.kycStatus,
          emailVerified: eligibility.emailVerified,
          profileComplete: eligibility.profileComplete,
          hasSalaryAccount: Boolean(virtualAccount),
          activeRules,
          walletCount: walletViews.length,
          prompts: setupPrompts(eligibility, Boolean(virtualAccount), activeRules),
        },
        salaryAccount: virtualAccount
          ? {
              status: virtualAccount.status,
              bankCode: virtualAccount.bankCode,
              bankName: virtualAccount.bankName,
              accountNumber: virtualAccount.accountNumber,
              accountName: virtualAccount.accountName,
              currency: virtualAccount.currency,
            }
          : null,
        period: {
          key: period.key,
          label: period.label,
          fromDate,
          toDate,
        },
        balances: {
          currency: "NGN",
          salaryMinor: salaryBalance.toString(),
          walletsTotalMinor: walletsTotal.toString(),
          totalMinor: (salaryBalance + walletsTotal).toString(),
        },
        periodActivity: {
          salaryReceivedMinor: salaryReceivedMinor.toString(),
          allocatedMinor: allocatedMinor.toString(),
          walletAllocatedMinor: walletAllocatedMinor.toString(),
          beneficiaryAllocatedMinor: beneficiaryAllocatedMinor.toString(),
          transferredMinor: transferredMinor.toString(),
          splitCount: executionResult?.runs ?? 0,
        },
        nextDates: {
          expected: true,
          salaryDate:
            user.expectedSalaryDay === null
              ? null
              : nextSalaryDate(user.expectedSalaryDay, now),
          splitDate:
            user.expectedSalaryDay === null
              ? null
              : nextSplitDate(user.expectedSalaryDay, now),
        },
        wallets: walletViews,
        recentSplits,
        recentTransactions: recentTransactions.transactions,
        transfers: {
          pending: transferResult?.pending ?? 0,
          failed: transferResult?.failed ?? 0,
          uncertain: transferResult?.uncertain ?? 0,
        },
        runNow,
      };
    },
  };
}

export type DashboardService = ReturnType<typeof createDashboardService>;

let defaultService: DashboardService | undefined;

export function getDashboardService(): DashboardService {
  defaultService ??= createDashboardService({ db: getDb() });
  return defaultService;
}
