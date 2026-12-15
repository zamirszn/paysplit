import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { formatMinor, formatMinorAscii } from "@/core/money";
import { lagosDateKey, previousLagosMonth } from "@/core/time";
import { closeDb, getDb } from "@/server/db/client";
import {
  kycVerifications,
  notifications,
  salaryCredits,
  transfers,
  virtualAccounts,
} from "@/server/db/schema";
import type { EmailMessage, EmailProvider } from "@/server/ports/email";
import type { PaymentProvider } from "@/server/ports/payment";
import { createBeneficiaryService } from "@/server/services/beneficiaries";
import { createDashboardService } from "@/server/services/dashboard";
import { NotFoundError } from "@/server/services/errors";
import {
  createNotificationService,
  emitKycOutcome,
  emitSalaryReceived,
} from "@/server/services/notifications";
import { createRuleService } from "@/server/services/rules";
import { recordSalaryCredit } from "@/server/services/salary-credits";
import { planSplitForCredit } from "@/server/services/splits";
import { createStatementService } from "@/server/services/statements";
import { createTransactionService } from "@/server/services/transactions";
import { createTransferService } from "@/server/services/transfers";
import { createWalletService } from "@/server/services/wallets";
import { TEST_ENCRYPTION_KEY, createTestUser } from "./helpers/auth";
import { resetAllTables } from "./helpers/db";

const db = getDb();
const walletService = createWalletService({ db });
const ruleService = createRuleService({ db });
const transactionService = createTransactionService({ db });
const dashboardService = createDashboardService({ db });
const statementService = createStatementService({ db });

function fakePayment(
  options: {
    transfer?: (input: Parameters<PaymentProvider["transfer"]>[0]) =>
      | Awaited<ReturnType<PaymentProvider["transfer"]>>
      | Promise<Awaited<ReturnType<PaymentProvider["transfer"]>>>;
  } = {},
): PaymentProvider {
  return {
    async createVirtualAccount() {
      throw new Error("not used");
    },
    async getVirtualAccount() {
      throw new Error("not used");
    },
    async listBanks() {
      return [];
    },
    async resolveBankAccount(input) {
      return {
        bankCode: input.bankCode,
        bankName: "GTBank",
        accountNumber: input.accountNumber,
        accountName: "CHUKWU EMEKA JOHN",
      };
    },
    async transfer(input) {
      const result = options.transfer?.(input);
      return (
        (result ? await result : undefined) ?? {
          reference: input.reference,
          status: "SUCCEEDED",
          feeMinor: 0n,
        }
      );
    },
    async getTransfer(reference) {
      return { reference, status: "SUCCEEDED" };
    },
  };
}

function fakeEmail(): { messages: EmailMessage[]; provider: EmailProvider } {
  const messages: EmailMessage[] = [];
  return {
    messages,
    provider: {
      async send(message) {
        messages.push(message);
        return { messageId: `mail-${messages.length}` };
      },
    },
  };
}

async function approvedUser() {
  const user = await createTestUser();
  await db.insert(kycVerifications).values({
    userId: user.id,
    idType: "BVN",
    idHash: "hash",
    idLast4: "2222",
    status: "APPROVED",
    identityStatus: "PASSED",
    livenessStatus: "PASSED",
  });
  return user;
}

async function seedVirtualAccount(userId: string) {
  const [account] = await db
    .insert(virtualAccounts)
    .values({
      userId,
      provider: "hepaid",
      reference: `user_${userId}`,
      providerRef: `va_${userId}`,
      currency: "NGN",
      bankCode: "035",
      bankName: "Wema Bank",
      accountNumber: "8012345678",
      accountName: "PAYSPLIT / ADA",
      status: "active",
    })
    .returning();
  if (!account) throw new Error("failed to seed virtual account");
  return account;
}

async function creditAndPlan(
  userId: string,
  virtualAccountId: string,
  amountMinor: bigint,
  providerReference = `txn_${randomUUID()}`,
) {
  return db.transaction(async (tx) => {
    const credit = await recordSalaryCredit(tx, {
      userId,
      virtualAccountId,
      amountMinor,
      providerReference,
    });
    const execution = await planSplitForCredit(tx, {
      creditId: credit.creditId,
      trigger: "AUTO",
    });
    return { credit, execution };
  });
}

async function addWalletRule(
  userId: string,
  input: { percentBps: number; priority: number; name?: string },
) {
  const wallet = await walletService.create(userId, {
    name: input.name ?? "Savings",
    category: "SAVINGS",
  });
  const rule = await ruleService.create(userId, {
    name: `${wallet.name} rule`,
    destinationType: "WALLET",
    walletId: wallet.id,
    method: "PERCENT",
    percentBps: input.percentBps,
    priority: input.priority,
  });
  await ruleService.activate(userId, rule.id);
  return wallet;
}

async function addBeneficiaryRule(
  userId: string,
  input: { fixedMinor: bigint; priority: number },
) {
  const beneficiaryService = createBeneficiaryService({
    db,
    provider: fakePayment(),
    encryptionKey: TEST_ENCRYPTION_KEY,
  });
  const beneficiary = await beneficiaryService.create(userId, {
    name: "Chukwu",
    category: "FAMILY",
    bankCode: "058",
    accountNumber: "0123456789",
  });
  const rule = await ruleService.create(userId, {
    name: "Family support",
    destinationType: "BENEFICIARY",
    beneficiaryId: beneficiary.id,
    method: "FIXED",
    fixedMinor: input.fixedMinor,
    priority: input.priority,
  });
  await ruleService.activate(userId, rule.id);
  return { beneficiary, rule };
}

async function settlePendingTransfers() {
  const service = createTransferService({
    db,
    provider: fakePayment(),
    encryptionKey: TEST_ENCRYPTION_KEY,
  });
  const [held] = await db.select().from(transfers).where(eq(transfers.state, "HELD"));
  if (held) await service.submit(held);
}

beforeEach(async () => {
  await resetAllTables();
});

afterAll(async () => {
  await closeDb();
});

describe("transaction feed (FR-22)", () => {
  async function seededActivity() {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const wallet = await addWalletRule(user.id, { percentBps: 2_000, priority: 2 });
    await addBeneficiaryRule(user.id, { fixedMinor: 40_000n, priority: 1 });
    await creditAndPlan(user.id, account.id, 100_000n);
    await settlePendingTransfers();
    return { user, wallet };
  }

  it("lists salary, internal wallet and outgoing transfer rows with correct signed direction", async () => {
    const { user, wallet } = await seededActivity();

    const list = await transactionService.list(user.id);
    expect(list.transactions).toHaveLength(3);

    const salary = list.transactions.find((row) => row.type === "SALARY_RECEIVED");
    const allocation = list.transactions.find((row) => row.type === "WALLET_ALLOCATION");
    const payout = list.transactions.find((row) => row.type === "BENEFICIARY_TRANSFER");

    expect(salary).toMatchObject({
      direction: "IN",
      amountMinor: "100000",
      status: "SUCCESS",
      receiptAvailable: true,
    });
    expect(allocation).toMatchObject({
      direction: "INTERNAL",
      amountMinor: "20000",
      walletId: wallet.id,
      receiptAvailable: false,
    });
    expect(payout).toMatchObject({
      direction: "OUT",
      amountMinor: "40000",
      status: "SUCCESS",
      receiptAvailable: true,
    });
    expect(payout?.destination.label).toBe("Chukwu");
    expect(payout?.destination.accountLast4).toBe("6789");
  });

  it("filters by type, wallet, beneficiary and free-text search", async () => {
    const { user, wallet } = await seededActivity();

    await expect(
      transactionService.list(user.id, { type: "WALLET_ALLOCATION" }),
    ).resolves.toMatchObject({
      transactions: [expect.objectContaining({ walletId: wallet.id })],
    });

    await expect(
      transactionService.list(user.id, { walletId: wallet.id }),
    ).resolves.toMatchObject({
      transactions: [expect.objectContaining({ type: "WALLET_ALLOCATION" })],
    });

    const byName = await transactionService.list(user.id, { q: "Chukwu" });
    expect(byName.transactions).toHaveLength(1);
    expect(byName.transactions[0]?.type).toBe("BENEFICIARY_TRANSFER");

    const byStatus = await transactionService.list(user.id, { status: "SUCCESS" });
    expect(byStatus.transactions).toHaveLength(3);
  });

  it("pages with an opaque cursor without dropping or repeating rows", async () => {
    const { user } = await seededActivity();
    const seen: string[] = [];
    let cursor: string | undefined;

    for (let page = 0; page < 4; page += 1) {
      const result = await transactionService.list(user.id, {
        limit: 1,
        ...(cursor ? { cursor } : {}),
      });
      seen.push(...result.transactions.map((row) => row.id));
      cursor = result.nextCursor ?? undefined;
      if (!cursor) break;
    }

    expect(seen).toHaveLength(3);
    expect(new Set(seen).size).toBe(3);
  });

  it("never exposes another user's transactions", async () => {
    const { user } = await seededActivity();
    const other = await createTestUser();

    const [first] = (await transactionService.list(user.id)).transactions;
    expect(first).toBeDefined();

    await expect(transactionService.list(other.id)).resolves.toMatchObject({
      transactions: [],
      nextCursor: null,
    });
    await expect(transactionService.get(other.id, first!.id)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("reports a failure reason for a failed payout", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    await addBeneficiaryRule(user.id, { fixedMinor: 30_000n, priority: 1 });
    await creditAndPlan(user.id, account.id, 100_000n);

    const service = createTransferService({
      db,
      provider: fakePayment({
        transfer: (input) => ({
          reference: input.reference,
          status: "FAILED",
          failureReason: "ACCOUNT_NOT_FOUND",
        }),
      }),
      encryptionKey: TEST_ENCRYPTION_KEY,
    });
    const [held] = await db.select().from(transfers).where(eq(transfers.state, "HELD"));
    await service.submit(held!);

    const list = await transactionService.list(user.id);
    const hold = list.transactions.find((row) => row.type === "BENEFICIARY_TRANSFER");
    expect(hold).toMatchObject({ status: "FAILED", direction: "OUT" });
    expect(hold?.failureReason).toBe("ACCOUNT_NOT_FOUND");

    const refund = list.transactions.find((row) => row.type === "REFUND_OR_REVERSAL");
    expect(refund).toMatchObject({ status: "SUCCESS", direction: "IN", amountMinor: "30000" });
  });
});

describe("dashboard read model (FR-21)", () => {
  it("emits one unique setup prompt per outstanding step", async () => {
    // A brand-new user has neither a profile nor KYC. The profile prompt and the
    // KYC prompt both resolve to COMPLETE_PROFILE when the profile is unfinished,
    // so the prompt list must not carry duplicates (it is rendered with keys).
    const user = await createTestUser({ emailVerified: false, country: null, phone: null });

    const dashboard = await dashboardService.get(user.id);
    const codes = dashboard.setup.prompts.map((prompt) => prompt.code);

    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toContain("COMPLETE_PROFILE");
    expect(codes.filter((code) => code === "COMPLETE_PROFILE")).toHaveLength(1);
  });

  it("derives balances and period activity from the ledger", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    await addWalletRule(user.id, { percentBps: 2_000, priority: 2 });
    await addBeneficiaryRule(user.id, { fixedMinor: 40_000n, priority: 1 });
    await creditAndPlan(user.id, account.id, 100_000n);
    await settlePendingTransfers();

    const dashboard = await dashboardService.get(user.id);

    // 100,000 credit = 40,000 held for the beneficiary + 20,000 wallet + 40,000 salary.
    expect(dashboard.balances).toEqual({
      currency: "NGN",
      salaryMinor: "40000",
      walletsTotalMinor: "20000",
      totalMinor: "60000",
    });
    expect(dashboard.periodActivity).toMatchObject({
      salaryReceivedMinor: "100000",
      allocatedMinor: "60000",
      walletAllocatedMinor: "20000",
      beneficiaryAllocatedMinor: "40000",
      transferredMinor: "40000",
      splitCount: 1,
    });
    expect(dashboard.setup.activeRules).toBe(2);
    expect(dashboard.setup.walletCount).toBe(1);
    expect(dashboard.salaryAccount).toMatchObject({ status: "active", bankName: "Wema Bank" });
    expect(dashboard.recentTransactions).toHaveLength(3);
    expect(dashboard.recentSplits).toHaveLength(1);
    // The credit is fully executed, so there is nothing left to run manually.
    expect(dashboard.runNow).toMatchObject({ available: false, reason: "NO_UNALLOCATED_SALARY" });
  });
});

describe("statements and receipts (FR-23)", () => {
  it("reconciles statement totals with the ledger activity shown", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    await addWalletRule(user.id, { percentBps: 2_000, priority: 2 });
    await addBeneficiaryRule(user.id, { fixedMinor: 40_000n, priority: 1 });
    await creditAndPlan(user.id, account.id, 100_000n);
    await settlePendingTransfers();

    const today = lagosDateKey(new Date());
    const data = await statementService.build(user.id, { from: today, to: today });

    expect(data.summary.count).toBe(3);
    expect(data.summary.moneyInMinor).toBe(100_000n);
    expect(data.summary.moneyOutMinor).toBe(40_000n);
    expect(data.summary.internalMinor).toBe(20_000n);
    expect(data.summary.netMinor).toBe(60_000n);

    const csv = await statementService.generate(user.id, {
      from: today,
      to: today,
      format: "csv",
    });
    expect(csv.contentType).toContain("text/csv");
    expect(csv.body).toContain("Money in (external credits and refunds)");
    expect(csv.body).toContain("Money out (beneficiary transfers and fees)");
    expect(csv.body).toContain("Internal movements (salary and wallets)");
    expect(csv.body).toContain(formatMinorAscii(100_000n));
    expect(csv.body).toContain(formatMinorAscii(40_000n));
    expect(csv.body).toContain(formatMinorAscii(20_000n));
    expect(csv.body).toContain("Net movement");

    const pdf = await statementService.generate(user.id, {
      from: today,
      to: today,
      format: "pdf",
    });
    const bytes = pdf.body as Uint8Array;
    expect(Buffer.from(bytes.slice(0, 5)).toString("latin1")).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(500);
  });

  it("is empty (but valid) for a period with no activity", async () => {
    const user = await approvedUser();
    const data = await statementService.build(user.id, {
      from: "2020-01-01",
      to: "2020-12-31",
    });
    expect(data.rows).toHaveLength(0);
    expect(data.summary.count).toBe(0);
    expect(data.summary.moneyInMinor).toBe(0n);
    expect(data.summary.moneyOutMinor).toBe(0n);
  });
});

describe("notifications (FR-24)", () => {
  it("emits one in-app and one queued email for a salary credit, even if the webhook repeats", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const reference = `txn_${randomUUID()}`;

    const first = await creditAndPlan(user.id, account.id, 50_000n, reference);
    await creditAndPlan(user.id, account.id, 50_000n, reference);

    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.dedupeKey, `salary:${first.credit.creditId}`));

    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.channel === "IN_APP")).toMatchObject({
      type: "SALARY_RECEIVED",
      deliveryStatus: "SENT",
      readAt: null,
    });
    expect(rows.find((row) => row.channel === "EMAIL")).toMatchObject({
      deliveryStatus: "PENDING",
    });
  });

  it("honours optional email preferences while keeping in-app records", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const service = createNotificationService({ db, emailProvider: fakeEmail().provider });

    await service.updatePreferences(user.id, { emailSalaryReceived: false });
    const { credit } = await creditAndPlan(user.id, account.id, 10_000n);

    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.dedupeKey, `salary:${credit.creditId}`));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.channel).toBe("IN_APP");
  });

  it("always delivers mandatory KYC notices, ignoring preferences", async () => {
    const user = await approvedUser();
    const service = createNotificationService({ db, emailProvider: fakeEmail().provider });
    await service.updatePreferences(user.id, {
      emailSalaryReceived: false,
      emailTransferSucceeded: false,
      emailTransferFailed: false,
      emailMonthlySummary: false,
    });

    await db.transaction((tx) =>
      emitKycOutcome(tx, { userId: user.id, approved: true, attempt: 1 }),
    );
    await db.transaction((tx) =>
      emitKycOutcome(tx, { userId: user.id, approved: true, attempt: 1 }),
    );

    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.dedupeKey, "kyc:approved:1"));
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.mandatory)).toBe(true);
    expect(rows.some((row) => row.channel === "EMAIL")).toBe(true);
  });

  it("sends queued emails through the port and retries failures", async () => {
    const user = await approvedUser();
    const email = fakeEmail();
    const service = createNotificationService({ db, emailProvider: email.provider });

    const account = await seedVirtualAccount(user.id);
    const { credit } = await creditAndPlan(user.id, account.id, 1_000n);

    const sent = await service.processEmails(10);
    expect(sent).toEqual({ sent: 1, failed: 0 });
    expect(email.messages).toHaveLength(1);

    const [row] = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.dedupeKey, `salary:${credit.creditId}`),
          eq(notifications.channel, "EMAIL"),
        ),
      );
    expect(row).toMatchObject({ deliveryStatus: "SENT", attempts: 1 });
    expect(row?.sentAt).not.toBeNull();

    // A failing provider leaves the email FAILED with the error class, then the
    // next tick can retry it.
    const failing = createNotificationService({
      db,
      emailProvider: {
        async send() {
          throw new TypeError("smtp unavailable");
        },
      },
    });
    await db.transaction((tx) =>
      emitSalaryReceived(tx, {
        userId: user.id,
        creditId: "second-credit",
        ledgerTransactionId: randomUUID(),
        amountMinor: 2_000n,
      }),
    );
    expect(await failing.processEmails(10)).toEqual({ sent: 0, failed: 1 });

    const retried = await service.processEmails(10);
    expect(retried).toEqual({ sent: 1, failed: 0 });
    const [second] = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.dedupeKey, "salary:second-credit"),
          eq(notifications.channel, "EMAIL"),
        ),
      );
    expect(second).toMatchObject({ deliveryStatus: "SENT", attempts: 2, lastError: null });
  });

  it("emits exactly one monthly summary for the previous Lagos month", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    await creditAndPlan(user.id, account.id, 250_000n);

    const window = previousLagosMonth(new Date());
    await db
      .update(salaryCredits)
      .set({ confirmedAt: new Date(window.from.getTime() + 60 * 60 * 1_000) })
      .where(eq(salaryCredits.userId, user.id));

    const service = createNotificationService({ db, emailProvider: fakeEmail().provider });
    const now = new Date();

    expect(await service.runMonthlySummaries(now)).toEqual({ created: 1 });
    expect(await service.runMonthlySummaries(now)).toEqual({ created: 0 });

    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.dedupeKey, `monthly-summary:${window.key}`));
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.channel === "IN_APP")?.body).toContain(
      formatMinor(250_000n),
    );
  });

  it("pages the inbox without skipping notifications that share a timestamp", async () => {
    const user = await approvedUser();

    // One business transaction emits several rows with the same `now()`
    // timestamp; the keyset cursor must still walk every row exactly once.
    await db.transaction(async (tx) => {
      for (let index = 0; index < 3; index += 1) {
        await emitSalaryReceived(tx, {
          userId: user.id,
          creditId: `credit-${index}`,
          ledgerTransactionId: randomUUID(),
          amountMinor: BigInt(index + 1),
        });
      }
    });

    const service = createNotificationService({ db, emailProvider: fakeEmail().provider });
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page += 1) {
      const result = await service.list(user.id, {
        limit: 1,
        ...(cursor ? { cursor } : {}),
      });
      seen.push(...result.notifications.map((row) => row.id));
      cursor = result.nextCursor ?? undefined;
      if (!cursor) break;
    }

    expect(seen).toHaveLength(3);
    expect(new Set(seen).size).toBe(3);
  });

  it("lists and marks in-app notifications read, scoped to the owner", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    await creditAndPlan(user.id, account.id, 5_000n);
    const other = await createTestUser();

    const service = createNotificationService({ db, emailProvider: fakeEmail().provider });
    const inbox = await service.list(user.id);
    expect(inbox.notifications).toHaveLength(1);
    expect(inbox.unreadCount).toBe(1);
    expect(inbox.notifications[0]).toMatchObject({ type: "SALARY_RECEIVED", data: {} });
    expect(inbox.notifications[0]?.data).toMatchObject({
      amountMinor: "5000",
      link: expect.stringMatching(/^\/transactions\//),
    });

    await expect(service.markRead(other.id, inbox.notifications[0]!.id)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    const marked = await service.markRead(user.id, inbox.notifications[0]!.id);
    expect(marked.readAt).not.toBeNull();
    expect((await service.list(user.id)).unreadCount).toBe(0);

    // Marking an already-read notification is idempotent.
    await expect(service.markRead(user.id, marked.id)).resolves.toMatchObject({ id: marked.id });
    await expect(service.markAllRead(user.id)).resolves.toEqual({ updated: 0 });
  });
});
