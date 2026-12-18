import { randomUUID } from "node:crypto";

import { and, eq, sql, type SQL } from "drizzle-orm";

import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema/auth";
import { virtualAccounts } from "@/server/db/schema/payments";
import type { AppDb } from "@/server/db/types";
import { writeAuditLog } from "@/server/audit/log";
import { getEligibility } from "@/server/services/eligibility";
import { getBeneficiaryService, type BeneficiaryView } from "@/server/services/beneficiaries";
import { NotFoundError, KycRequiredError, ValidationError } from "@/server/services/errors";
import { getRuleService, type SplitRuleView } from "@/server/services/rules";
import { recordSalaryCredit } from "@/server/services/salary-credits";
import {
  getSplitService,
  planSplitForCredit,
  prelockSalaryCreditAccounts,
  type SplitExecutionView,
} from "@/server/services/splits";
import { getTransactionService, type TransactionView } from "@/server/services/transactions";
import { getWalletService, type WalletView } from "@/server/services/wallets";
import { consumeRateLimit } from "@/server/security/rate-limit";
import { RateLimitError } from "@/server/services/errors";

export interface AdminOverview {
  totals: {
    users: number;
    kycApproved: number;
    kycPending: number;
    emailVerified: number;
    salaryPaidMinor: string;
    adminTestPaidMinor: string;
    salaryCredits: number;
    wallets: number;
    beneficiaries: number;
    activeRules: number;
  };
  recentUsers: AdminUserRow[];
  recentSalaries: AdminSalaryCreditRow[];
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
  emailVerified: boolean;
  kycStatus: string;
  salaryAccountStatus: string | null;
  salaryAccountMasked: string | null;
  totalPaidMinor: string;
  wallets: number;
  beneficiaries: number;
  activeRules: number;
  eligibleForPayIn: boolean;
  ineligibleReason: string | null;
}

export interface AdminSalaryCreditRow {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  amountMinor: string;
  currency: string;
  providerReference: string;
  source: string;
  confirmedAt: string;
  executionId: string | null;
  executionStatus: string | null;
  adminUserId: string | null;
}

export interface AdminUserList {
  users: AdminUserRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminUserDetail {
  user: AdminUserRow & {
    firstName: string;
    lastName: string;
    country: string | null;
    phone: string | null;
    expectedSalaryDay: number | null;
  };
  eligibility: Awaited<ReturnType<typeof getEligibility>>;
  salaryAccount: {
    status: string;
    bankName: string | null;
    accountNumberMasked: string | null;
    accountName: string | null;
    balanceMinor: string;
  } | null;
  wallets: WalletView[];
  beneficiaries: BeneficiaryView[];
  rules: SplitRuleView[];
  executions: SplitExecutionView[];
  salaryCredits: AdminSalaryCreditRow[];
  transactions: TransactionView[];
}

const PAY_IN_RATE_LIMIT = { limit: 10, windowSeconds: 60 * 60 };
const PAY_IN_MAX_MINOR = 10_000_000_000n; // ₦100,000,000.00

function ineligibleReason(row: {
  emailVerified: boolean;
  kycStatus: string | null;
  vaStatus: string | null;
  accountNumber: string | null;
}): string | null {
  if (!row.emailVerified) return "Email is not verified.";
  if (row.kycStatus !== "APPROVED") return "KYC is not approved.";
  if (row.vaStatus !== "active" || !row.accountNumber) return "Salary account is not active.";
  return null;
}

function maskAccount(accountNumber: string | null): string | null {
  if (!accountNumber) return null;
  return `****${accountNumber.slice(-4)}`;
}

function escapeLike(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

export interface AdminServiceDeps {
  db: AppDb;
}

export function createAdminService({ db }: AdminServiceDeps) {
  const wallets = getWalletService();
  const beneficiaries = getBeneficiaryService();
  const rules = getRuleService();
  const splits = getSplitService();
  const transactions = getTransactionService();

  const USER_ROW_SELECT = sql`
    SELECT
      u.id::text AS id,
      u.name,
      u.email,
      u.role,
      u.email_verified,
      u.created_at,
      kv.status::text AS kyc_status,
      va.status::text AS va_status,
      va.account_number,
      COALESCE((SELECT SUM(sc.amount_minor) FROM salary_credits sc
        WHERE sc.user_id = u.id AND sc.source = 'provider'), 0)::text AS total_paid,
      (SELECT COUNT(*) FROM wallets w WHERE w.user_id = u.id AND w.archived_at IS NULL)::int AS wallets,
      (SELECT COUNT(*) FROM beneficiaries b WHERE b.user_id = u.id AND b.archived_at IS NULL)::int AS beneficiaries,
      (SELECT COUNT(*) FROM split_rules sr WHERE sr.user_id = u.id
        AND sr.deleted_at IS NULL AND sr.status = 'active')::int AS active_rules
    FROM users u
    LEFT JOIN kyc_verifications kv ON kv.user_id = u.id
    LEFT JOIN virtual_accounts va ON va.user_id = u.id
  `;

  interface UserRow extends Record<string, unknown> {
    id: string;
    name: string;
    email: string;
    role: string;
    email_verified: boolean;
    created_at: string | Date;
    kyc_status: string | null;
    va_status: string | null;
    account_number: string | null;
    total_paid: string;
    wallets: number;
    beneficiaries: number;
    active_rules: number;
  }

  function mapUserRow(row: UserRow): AdminUserRow {
    const reason = ineligibleReason({
      emailVerified: row.email_verified,
      kycStatus: row.kyc_status,
      vaStatus: row.va_status,
      accountNumber: row.account_number,
    });
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      createdAt: new Date(row.created_at).toISOString(),
      emailVerified: row.email_verified,
      kycStatus: row.kyc_status ?? "NOT_STARTED",
      salaryAccountStatus: row.va_status,
      salaryAccountMasked: maskAccount(row.account_number),
      totalPaidMinor: row.total_paid,
      wallets: row.wallets,
      beneficiaries: row.beneficiaries,
      activeRules: row.active_rules,
      eligibleForPayIn: reason === null,
      ineligibleReason: reason,
    };
  }

  async function findUserRow(userId: string): Promise<AdminUserRow | null> {
    const rows = await db.execute<UserRow>(sql`
      ${USER_ROW_SELECT}
      WHERE u.id = ${userId}::uuid
    `);
    const row = rows.rows[0];
    return row ? mapUserRow(row) : null;
  }

  async function queryUsers(input: {
    q?: string;
    page?: number;
    pageSize?: number;
  }): Promise<AdminUserList> {
    const pageSize = Math.min(Math.max(input.pageSize ?? 25, 1), 100);
    const page = Math.max(input.page ?? 1, 1);
    const offset = (page - 1) * pageSize;
    const q = input.q?.trim();
    const like = q ? `%${escapeLike(q)}%` : null;

    const where = like
      ? sql`WHERE u.name ILIKE ${like} OR u.email ILIKE ${like}`
      : sql.empty();

    const rows = await db.execute<UserRow>(sql`
      ${USER_ROW_SELECT}
      ${where}
      ORDER BY u.created_at DESC, u.id DESC
      LIMIT ${pageSize} OFFSET ${offset}
    `);

    const [count] = await db.execute<{ total: number }>(sql`
      SELECT COUNT(*)::int AS total FROM users u ${where}
    `).then((result) => result.rows);

    return {
      users: rows.rows.map(mapUserRow),
      total: count?.total ?? 0,
      page,
      pageSize,
    };
  }

  async function querySalaryCredits(input: {
    q?: string;
    userId?: string;
    from?: Date;
    to?: Date;
    page?: number;
    pageSize?: number;
  }): Promise<{ salaries: AdminSalaryCreditRow[]; total: number; page: number; pageSize: number }> {
    const pageSize = Math.min(Math.max(input.pageSize ?? 25, 1), 100);
    const page = Math.max(input.page ?? 1, 1);
    const offset = (page - 1) * pageSize;

    const conditions: SQL[] = [];
    if (input.userId) conditions.push(sql`sc.user_id = ${input.userId}::uuid`);
    if (input.from) conditions.push(sql`sc.confirmed_at >= ${input.from}`);
    if (input.to) conditions.push(sql`sc.confirmed_at < ${input.to}`);
    if (input.q?.trim()) {
      const like = `%${escapeLike(input.q.trim())}%`;
      conditions.push(sql`(
        u.name ILIKE ${like} OR u.email ILIKE ${like} OR sc.provider_reference ILIKE ${like}
      )`);
    }
    const where = conditions.length
      ? sql`WHERE ${sql.join(conditions, sql` AND `)}`
      : sql.empty();

    const rows = await db.execute<{
      id: string;
      user_id: string;
      user_name: string;
      user_email: string;
      amount_minor: string;
      currency: string;
      provider_reference: string;
      source: string;
      confirmed_at: string | Date;
      execution_id: string | null;
      execution_status: string | null;
      admin_user_id: string | null;
    }>(sql`
      SELECT
        sc.id::text AS id,
        sc.user_id::text AS user_id,
        u.name AS user_name,
        u.email AS user_email,
        sc.amount_minor::text AS amount_minor,
        sc.currency,
        sc.provider_reference,
        sc.source::text AS source,
        sc.confirmed_at,
        se.id::text AS execution_id,
        se.status::text AS execution_status,
        sc.admin_user_id::text AS admin_user_id
      FROM salary_credits sc
      JOIN users u ON u.id = sc.user_id
      LEFT JOIN split_executions se ON se.salary_credit_id = sc.id
      ${where}
      ORDER BY sc.confirmed_at DESC, sc.id DESC
      LIMIT ${pageSize} OFFSET ${offset}
    `);

    const [count] = await db.execute<{ total: number }>(sql`
      SELECT COUNT(*)::int AS total
      FROM salary_credits sc
      JOIN users u ON u.id = sc.user_id
      ${where}
    `).then((result) => result.rows);

    return {
      salaries: rows.rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        userName: row.user_name,
        userEmail: row.user_email,
        amountMinor: row.amount_minor,
        currency: row.currency,
        providerReference: row.provider_reference,
        source: row.source,
        confirmedAt: new Date(row.confirmed_at).toISOString(),
        executionId: row.execution_id,
        executionStatus: row.execution_status,
        adminUserId: row.admin_user_id,
      })),
      total: count?.total ?? 0,
      page,
      pageSize,
    };
  }

  return {
    async overview(): Promise<AdminOverview> {
      const [userStats] = await db.execute<{
        users: number;
        email_verified: number;
        kyc_approved: number;
      }>(sql`
        SELECT
          COUNT(*)::int AS users,
          COUNT(*) FILTER (WHERE u.email_verified)::int AS email_verified,
          COUNT(*) FILTER (WHERE kv.status = 'APPROVED')::int AS kyc_approved
        FROM users u
        LEFT JOIN kyc_verifications kv ON kv.user_id = u.id
      `).then((result) => result.rows);

      const [salaryStats] = await db.execute<{
        provider_total: string;
        admin_test_total: string;
        credits: number;
      }>(sql`
        SELECT
          COALESCE(SUM(amount_minor) FILTER (WHERE source = 'provider'), 0)::text AS provider_total,
          COALESCE(SUM(amount_minor) FILTER (WHERE source = 'admin_test'), 0)::text AS admin_test_total,
          COUNT(*)::int AS credits
        FROM salary_credits
      `).then((result) => result.rows);

      const [destinationStats] = await db.execute<{
        wallets: number;
        beneficiaries: number;
        active_rules: number;
      }>(sql`
        SELECT
          (SELECT COUNT(*) FROM wallets WHERE archived_at IS NULL)::int AS wallets,
          (SELECT COUNT(*) FROM beneficiaries WHERE archived_at IS NULL)::int AS beneficiaries,
          (SELECT COUNT(*) FROM split_rules WHERE deleted_at IS NULL AND status = 'active')::int AS active_rules
      `).then((result) => result.rows);

      const [recentUsers, recentSalaries] = await Promise.all([
        queryUsers({ pageSize: 5 }),
        querySalaryCredits({ pageSize: 5 }),
      ]);

      const totalUsers = userStats?.users ?? 0;
      const approved = userStats?.kyc_approved ?? 0;

      return {
        totals: {
          users: totalUsers,
          kycApproved: approved,
          kycPending: totalUsers - approved,
          emailVerified: userStats?.email_verified ?? 0,
          salaryPaidMinor: salaryStats?.provider_total ?? "0",
          adminTestPaidMinor: salaryStats?.admin_test_total ?? "0",
          salaryCredits: salaryStats?.credits ?? 0,
          wallets: destinationStats?.wallets ?? 0,
          beneficiaries: destinationStats?.beneficiaries ?? 0,
          activeRules: destinationStats?.active_rules ?? 0,
        },
        recentUsers: recentUsers.users,
        recentSalaries: recentSalaries.salaries,
      };
    },

    listUsers: queryUsers,
    listSalaryCredits: querySalaryCredits,

    async getUserDetail(userId: string): Promise<AdminUserDetail> {
      if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new NotFoundError("User not found.");
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) throw new NotFoundError("User not found.");

      const [eligibility, row] = await Promise.all([
        getEligibility(db, userId),
        findUserRow(userId),
      ]);
      if (!row) throw new NotFoundError("User not found.");

      const [walletViews, beneficiaryViews, ruleViews, executionViews, credits, tx] =
        await Promise.all([
          wallets.list(userId, { includeArchived: true }),
          beneficiaries.list(userId, { includeArchived: true }),
          rules.list(userId),
          splits.listExecutions(userId, 20).then(async (executions) =>
            Promise.all(executions.map((execution) => splits.getExecution(userId, execution.id))),
          ),
          querySalaryCredits({ userId, pageSize: 50 }),
          transactions.list(userId, { limit: 50 }),
        ]);

      const [va] = await db
        .select()
        .from(virtualAccounts)
        .where(eq(virtualAccounts.userId, userId))
        .limit(1);

      let balanceMinor = "0";
      if (va) {
        const [balance] = await db.execute<{ total: string }>(sql`
          SELECT COALESCE(SUM(CASE WHEN le.direction = 'C' THEN le.amount_minor ELSE -le.amount_minor END), 0)::text AS total
          FROM ledger_entries le
          JOIN ledger_accounts la ON la.id = le.account_id
          WHERE la.type = 'USER_SALARY' AND la.owner_user_id = ${userId}::uuid
        `).then((result) => result.rows);
        balanceMinor = balance?.total ?? "0";
      }

      return {
        user: {
          ...row,
          firstName: user.firstName,
          lastName: user.lastName,
          country: user.country,
          phone: user.phone,
          expectedSalaryDay: user.expectedSalaryDay,
        },
        eligibility,
        salaryAccount: va
          ? {
              status: va.status,
              bankName: va.bankName,
              accountNumberMasked: maskAccount(va.accountNumber),
              accountName: va.accountName,
              balanceMinor,
            }
          : null,
        wallets: walletViews,
        beneficiaries: beneficiaryViews,
        rules: ruleViews,
        executions: executionViews,
        salaryCredits: credits.salaries,
        transactions: tx.transactions,
      };
    },

    /**
     * Record an **admin test** salary credit for an eligible user and run the
     * same split planner as the customer flow.
     *
     * The HePaid sandbox has no pay-in API (ADR-011), so this is not a provider
     * receipt: it is stored with `source = 'admin_test'`, the admin's id and a
     * unique admin run id, and must be presented as test activity.
     */
    async recordTestCredit(input: {
      adminUserId: string;
      userId: string;
      amountMinor: bigint;
      ip?: string;
      userAgent?: string;
    }): Promise<{ creditId: string; execution: SplitExecutionView | null; source: "admin_test" }> {
      if (typeof input.amountMinor !== "bigint" || input.amountMinor <= 0n) {
        throw new ValidationError("Enter a salary amount greater than zero.");
      }
      if (input.amountMinor > PAY_IN_MAX_MINOR) {
        throw new ValidationError("Test credits are limited to ₦100,000,000.");
      }

      const rate = await consumeRateLimit(db, `admin:payin:${input.adminUserId}`, PAY_IN_RATE_LIMIT);
      if (!rate.allowed) throw new RateLimitError(rate.retryAfterSeconds);

      const [user] = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
      if (!user) throw new NotFoundError("User not found.");
      const eligibility = await getEligibility(db, input.userId);
      if (!eligibility.canUseFinancialFeatures) throw new KycRequiredError();

      const [va] = await db
        .select()
        .from(virtualAccounts)
        .where(eq(virtualAccounts.userId, input.userId))
        .limit(1);
      if (!va || va.status !== "active" || !va.accountNumber) {
        throw new ValidationError("This user does not have an active salary account.");
      }

      const runId = randomUUID();
      const providerReference = `admin_test:${runId}`;

      const result = await db.transaction(async (tx) => {
        // Pre-lock the same ordered account set as the provider webhook path
        // (salary, system accounts, every active rule wallet) BEFORE posting
        // SALARY_IN, so admin test credits cannot deadlock with wallet moves.
        await prelockSalaryCreditAccounts(tx, input.userId);

        const credit = await recordSalaryCredit(tx, {
          userId: input.userId,
          virtualAccountId: va.id,
          amountMinor: input.amountMinor,
          providerReference,
          source: "admin_test",
          adminRunId: runId,
          adminUserId: input.adminUserId,
        });

        const execution = await planSplitForCredit(tx, {
          creditId: credit.creditId,
          trigger: "ADMIN_TEST",
        });

        await writeAuditLog(tx, {
          action: "admin.salary_test_credit",
          actorUserId: input.adminUserId,
          actorRole: "admin",
          entityType: "salary_credit",
          entityId: credit.creditId,
          ip: input.ip,
          userAgent: input.userAgent,
          metadata: {
            userId: input.userId,
            amountMinor: input.amountMinor.toString(),
            providerReference,
            runId,
            executionId: execution?.id ?? null,
          },
        });

        return { credit, execution };
      });

      return {
        creditId: result.credit.creditId,
        execution: result.execution
          ? await splits.getExecution(input.userId, result.execution.id)
          : null,
        source: "admin_test",
      };
    },

    async updateProfile(
      adminUserId: string,
      input: { firstName: string; lastName: string; phone: string | null },
      context: { ip?: string; userAgent?: string } = {},
    ) {
      const firstName = input.firstName.trim();
      const lastName = input.lastName.trim();
      if (!firstName || !lastName) {
        throw new ValidationError("First and last name are required.");
      }
      const phone = input.phone?.trim() || null;

      const [updated] = await db
        .update(users)
        .set({
          firstName,
          lastName,
          name: `${firstName} ${lastName}`,
          phone,
          updatedAt: new Date(),
        })
        .where(and(eq(users.id, adminUserId), eq(users.role, "admin")))
        .returning();
      if (!updated) throw new NotFoundError("Admin profile not found.");

      await writeAuditLog(db, {
        action: "admin.profile.updated",
        actorUserId: adminUserId,
        actorRole: "admin",
        entityType: "user",
        entityId: adminUserId,
        ip: context.ip,
        userAgent: context.userAgent,
        metadata: { fields: ["firstName", "lastName", "phone"] },
      });

      return {
        firstName: updated.firstName,
        lastName: updated.lastName,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
      };
    },
  };
}

export type AdminService = ReturnType<typeof createAdminService>;

let defaultService: AdminService | undefined;

export function getAdminService(): AdminService {
  defaultService ??= createAdminService({ db: getDb() });
  return defaultService;
}
