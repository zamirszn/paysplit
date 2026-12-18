import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import { POST as hePaidWebhook } from "@/app/api/webhooks/hepaid/route";
import { formatMinor } from "@/core/money";
import { previousLagosMonth } from "@/core/time";
import {
  setPaymentProviderForTests,
} from "@/server/adapters/hepaid/provider";
import { resetEnvCache } from "@/server/config/env";
import { closeDb, getDb, getPool } from "@/server/db/client";
import {
  auditLogs,
  kycVerifications,
  ledgerAccounts,
  ledgerTransactions,
  notifications,
  providerEvents,
  salaryCredits,
  splitExecutionItems,
  splitExecutions,
  transfers,
  virtualAccounts,
  wallets,
} from "@/server/db/schema";
import {
  ensureSystemAccounts,
  getOrCreateSalaryAccount,
} from "@/server/ledger/accounts";
import { getAccountBalance } from "@/server/ledger/balances";
import {
  type PaymentProvider,
  PaymentRejectedError,
  PaymentUnavailableError,
} from "@/server/ports/payment";
import { createAdminService } from "@/server/services/admin";
import { createBeneficiaryService } from "@/server/services/beneficiaries";
import { createDashboardService } from "@/server/services/dashboard";
import { ValidationError } from "@/server/services/errors";
import { createNotificationService } from "@/server/services/notifications";
import { createRuleService } from "@/server/services/rules";
import { recordSalaryCredit } from "@/server/services/salary-credits";
import {
  planSplitForCredit,
} from "@/server/services/splits";
import { createTransferService } from "@/server/services/transfers";
import { createWalletService } from "@/server/services/wallets";
import { reprocessPendingEvents } from "@/server/webhooks/hepaid";
import { TEST_ENCRYPTION_KEY, createTestUser, fakeEmailProvider } from "./helpers/auth";
import { resetAllTables } from "./helpers/db";
import { signHePaidPayload } from "./helpers/webhook";

const SECRET = "whsec_test_example";
const db = getDb();
const walletService = createWalletService({ db });
const ruleService = createRuleService({ db });
const adminService = createAdminService({ db });
const dashboardService = createDashboardService({ db });
const notificationService = createNotificationService({
  db,
  emailProvider: fakeEmailProvider().provider,
});

function fakeProvider(
  options: {
    transfer?: (input: Parameters<PaymentProvider["transfer"]>[0]) =>
      | Awaited<ReturnType<PaymentProvider["transfer"]>>
      | Promise<Awaited<ReturnType<PaymentProvider["transfer"]>>>;
    getTransfer?: (reference: string) =>
      | Awaited<ReturnType<PaymentProvider["getTransfer"]>>
      | Promise<Awaited<ReturnType<PaymentProvider["getTransfer"]>>>;
  } = {},
): PaymentProvider & { getCalls: number; transferCalls: number } {
  const provider: PaymentProvider & { getCalls: number; transferCalls: number } = {
    getCalls: 0,
    transferCalls: 0,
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
      provider.transferCalls += 1;
      return (
        (await options.transfer?.(input)) ?? {
          reference: input.reference,
          status: "SUCCEEDED",
          feeMinor: 0n,
        }
      );
    },
    async getTransfer(reference) {
      provider.getCalls += 1;
      return (await options.getTransfer?.(reference)) ?? { reference, status: "SUCCEEDED" };
    },
  };
  return provider;
}

function transferService(provider: PaymentProvider) {
  return createTransferService({ db, provider, encryptionKey: TEST_ENCRYPTION_KEY });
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

async function seedVirtualAccount(userId: string, label = userSlug(userId)) {
  const [account] = await db
    .insert(virtualAccounts)
    .values({
      userId,
      provider: "hepaid",
      reference: `user_${label}_${randomUUID()}`,
      providerRef: `va_${label}_${randomUUID()}`,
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

function userSlug(userId: string): string {
  return userId.slice(0, 8);
}

async function createActiveWalletRule(
  userId: string,
  input: {
    name: string;
    method: "FIXED" | "PERCENT";
    fixedMinor?: bigint;
    percentBps?: number;
    priority: number;
  },
) {
  const wallet = await walletService.create(userId, {
    name: input.name,
    category: "SAVINGS",
  });
  const rule = await ruleService.create(userId, {
    name: `${input.name} rule`,
    destinationType: "WALLET",
    walletId: wallet.id,
    method: input.method,
    fixedMinor: input.fixedMinor,
    percentBps: input.percentBps,
    priority: input.priority,
  });
  const active = await ruleService.activate(userId, rule.id);
  return { wallet, rule: active };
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

async function salaryBalance(userId: string): Promise<bigint> {
  const account = await getOrCreateSalaryAccount(db, userId);
  return (await getAccountBalance(db, account.id))?.balanceMinor ?? 0n;
}

async function beneficiarySetup(userId: string) {
  const service = createBeneficiaryService({
    db,
    provider: fakeProvider(),
    encryptionKey: TEST_ENCRYPTION_KEY,
  });
  return service.create(userId, {
    name: "Chukwu",
    category: "FAMILY",
    bankCode: "058",
    accountNumber: "0123456789",
  });
}

async function transferSetup(amountMinor = 20_000n, fixedMinor = 10_000n) {
  const user = await approvedUser();
  const account = await seedVirtualAccount(user.id);
  const beneficiary = await beneficiarySetup(user.id);
  const rule = await ruleService.create(user.id, {
    name: "Family",
    destinationType: "BENEFICIARY",
    beneficiaryId: beneficiary.id,
    method: "FIXED",
    fixedMinor,
    priority: 1,
  });
  await ruleService.activate(user.id, rule.id);
  await creditAndPlan(user.id, account.id, amountMinor);
  const [transfer] = await db.select().from(transfers);
  if (!transfer) throw new Error("transfer was not created");
  return { user, account, beneficiary, rule, transfer };
}

function creditedPayload(input: {
  eventId?: string;
  transactionId?: string;
  providerRef: string;
  reference: string;
  amount?: number;
  amountPaid?: number | null;
  status?: string;
}) {
  return {
    id: input.eventId ?? `evt_${randomUUID()}`,
    type: "virtual_account.credited",
    createdAt: new Date().toISOString(),
    mode: "Test",
    data: {
      transaction: {
        id: input.transactionId ?? `txn_${randomUUID()}`,
        reference: "va-MNFY-97-20261101163134-000033",
        status: input.status ?? "Succeeded",
        amount: input.amount ?? 2_300_000,
        ...(input.amountPaid === null
          ? {}
          : { amountPaid: input.amountPaid ?? input.amount ?? 2_300_000 }),
        currency: "NGN",
        paidAt: new Date().toISOString(),
      },
      virtualAccount: {
        id: input.providerRef,
        reference: input.reference,
      },
    },
  };
}

function transferWebhookPayload(input: {
  eventId?: string;
  type: "transfer.succeeded" | "transfer.failed" | "transfer.reversed";
  reference: string;
  status: string;
  fee?: number;
  providerId?: string;
  failureReason?: string | null;
}) {
  return {
    id: input.eventId ?? `evt_${randomUUID()}`,
    type: input.type,
    createdAt: new Date().toISOString(),
    mode: "Test",
    data: {
      id: input.providerId ?? `provider_${randomUUID()}`,
      reference: input.reference,
      status: input.status,
      amount: 10_000,
      currency: "NGN",
      fee: input.fee ?? 0,
      failureReason: input.failureReason ?? null,
    },
  };
}

async function sendWebhook(payload: unknown): Promise<Response> {
  const raw = JSON.stringify(payload);
  return hePaidWebhook(
    new Request("http://localhost:3000/api/webhooks/hepaid", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "hepaid-signature": signHePaidPayload(raw, SECRET),
      },
      body: raw,
    }),
  );
}

beforeEach(async () => {
  resetEnvCache();
  process.env.HEPAID_WEBHOOK_SECRET = SECRET;
  await resetAllTables();
});

afterEach(() => {
  setPaymentProviderForTests(undefined);
});

afterAll(async () => {
  await closeDb();
});

describe("money audit regressions", () => {
  it("1. reconcile 404 leaves an UNCERTAIN transfer and hold intact", async () => {
    const { user, transfer } = await transferSetup(50_000n, 25_000n);
    const system = await ensureSystemAccounts(db);

    const uncertain = transferService(
      fakeProvider({
        transfer: async () => {
          throw new PaymentUnavailableError("timeout");
        },
      }),
    );
    const afterSubmit = await uncertain.submit(transfer);
    expect(afterSubmit.state).toBe("UNCERTAIN");
    expect(await salaryBalance(user.id)).toBe(25_000n);

    const reconciler = transferService(
      fakeProvider({
        getTransfer: () => {
          throw new PaymentRejectedError("not_found", "no such transfer");
        },
      }),
    );
    const result = await reconciler.reconcile(transfer.id);

    expect(result.state).toBe("UNCERTAIN");
    expect(await salaryBalance(user.id)).toBe(25_000n);
    expect((await getAccountBalance(db, system.PAYOUT_IN_FLIGHT.id))?.balanceMinor).toBe(25_000n);
    const reversals = await db
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.kind, "TRANSFER_REVERSE"));
    expect(reversals).toHaveLength(0);
  });

  it("2. admin test credit acquires the ordered pre-lock before posting SALARY_IN", async () => {
    const admin = await createTestUser({ role: "admin" });
    const user = await approvedUser();
    await seedVirtualAccount(user.id);

    const system = await ensureSystemAccounts(db);
    const salary = await getOrCreateSalaryAccount(db, user.id);
    const fixedIds = [salary.id, system.PROVIDER_FLOAT.id, system.PAYOUT_IN_FLIGHT.id];
    const minFixed = [...fixedIds].sort()[0]!;

    // The old code posted SALARY_IN (locking float + salary) before touching
    // the rule wallet. Make the active rule's wallet account sort first so a
    // correct pre-lock blocks on it while holding no other account lock. Pick a
    // fixed low UUID deterministically; random draws made this flaky (~5.7%).
    const walletId = randomUUID();
    const chosenAccountId = "00000000-0000-4000-8000-000000000001";
    await db.transaction(async (tx) => {
      await tx.insert(wallets).values({
        id: walletId,
        userId: user.id,
        name: "Sorted wallet",
        category: "SAVINGS",
      });
      await tx.insert(ledgerAccounts).values({
        id: chosenAccountId,
        type: "USER_WALLET",
        walletId,
        currency: "NGN",
      });
    });
    expect(chosenAccountId < minFixed).toBe(true);
    const rule = await ruleService.create(user.id, {
      name: "Sorted wallet",
      destinationType: "WALLET",
      walletId,
      method: "FIXED",
      fixedMinor: 1_000n,
      priority: 1,
    });
    await ruleService.activate(user.id, rule.id);

    const holder = await getPool().connect();
    const observer = await getPool().connect();
    try {
      await holder.query("BEGIN");
      await holder.query("SELECT 1 FROM ledger_accounts WHERE id = $1::uuid FOR UPDATE", [
        chosenAccountId,
      ]);

      const pendingCredit = adminService.recordTestCredit({
        adminUserId: admin.id,
        userId: user.id,
        amountMinor: 10_000n,
      });

      let waiting = 0;
      const deadline = Date.now() + 5_000;
      while (Date.now() < deadline) {
        const result = await observer.query<{ n: number }>(
          `SELECT COUNT(*)::int AS n FROM pg_stat_activity
           WHERE datname = current_database()
             AND wait_event_type = 'Lock'
             AND pid <> pg_backend_pid()`,
        );
        waiting = result.rows[0]?.n ?? 0;
        if (waiting > 0) break;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      expect(waiting).toBeGreaterThan(0);

      // If admin had posted SALARY_IN first it would already hold row locks on
      // float/salary; NOWAIT would then fail. With the ordered pre-lock it
      // holds none of them while blocked on the lowest account.
      await observer.query("BEGIN");
      try {
        for (const accountId of fixedIds) {
          await observer.query(
            "SELECT 1 FROM ledger_accounts WHERE id = $1::uuid FOR UPDATE NOWAIT",
            [accountId],
          );
        }
      } finally {
        await observer.query("ROLLBACK");
      }

      await holder.query("ROLLBACK");
      const created = await pendingCredit;
      expect(created.creditId).toBeTruthy();
    } finally {
      holder.release();
      observer.release();
    }
  });

  it("2b. concurrent admin test credits and wallet moves do not deadlock", async () => {
    const admin = await createTestUser({ role: "admin" });
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const { wallet } = await createActiveWalletRule(user.id, {
      name: "Savings",
      method: "FIXED",
      fixedMinor: 30_000n,
      priority: 1,
    });
    await creditAndPlan(user.id, account.id, 30_000n);

    for (let index = 0; index < 3; index += 1) {
      const [creditResult, moveResult] = await Promise.all([
        adminService.recordTestCredit({
          adminUserId: admin.id,
          userId: user.id,
          amountMinor: 10_000n,
        }),
        walletService.moveToSalary(
          user.id,
          wallet.id,
          1_000n,
          `concurrent-move-${index}`,
        ),
      ]);
      expect(creditResult.creditId).toBeTruthy();
      expect(moveResult.transactionId).toBeTruthy();
    }
  });

  it("3. reprocessPendingEvents is not starved by 20 permanently pending credits", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const base = Date.now() - 60_000;

    for (let index = 0; index < 20; index += 1) {
      const payload = creditedPayload({
        eventId: `evt_pending_${index}`,
        transactionId: `txn_pending_${index}`,
        providerRef: account.providerRef,
        reference: account.reference,
        amount: 1_000,
        status: "Pending",
      });
      await db.insert(providerEvents).values({
        provider: "hepaid",
        providerEventId: payload.id,
        eventType: payload.type,
        rawBody: JSON.stringify(payload),
        signatureValid: true,
        receivedAt: new Date(base + index * 1_000),
      });
    }

    const finalPayload = creditedPayload({
      eventId: "evt_final_later",
      transactionId: "txn_final_later",
      providerRef: account.providerRef,
      reference: account.reference,
      amount: 5_000,
      status: "Succeeded",
    });
    await db.insert(providerEvents).values({
      provider: "hepaid",
      providerEventId: finalPayload.id,
      eventType: finalPayload.type,
      rawBody: JSON.stringify(finalPayload),
      signatureValid: true,
      receivedAt: new Date(base + 30_000),
    });

    const processed = await reprocessPendingEvents(db, 20);
    expect(processed).toBeGreaterThanOrEqual(1);

    const [finalEvent] = await db
      .select()
      .from(providerEvents)
      .where(eq(providerEvents.providerEventId, "evt_final_later"));
    expect(finalEvent?.processedAt).not.toBeNull();

    const credits = await db.select().from(salaryCredits);
    expect(credits).toHaveLength(1);
    expect(credits[0]?.providerReference).toBe("txn_final_later");
    expect(credits[0]?.amountMinor).toBe(5_000n);
    expect(await salaryBalance(user.id)).toBe(5_000n);
  });

  it("3b. transient errors still retry, invalid-signature events stay untouched", async () => {
    const missingUser = await approvedUser();

    const transient = creditedPayload({
      eventId: "evt_transient",
      transactionId: "txn_transient",
      providerRef: "va_missing_later",
      reference: "user_missing_later",
      amount: 4_000,
    });
    await db.insert(providerEvents).values([
      {
        provider: "hepaid",
        providerEventId: transient.id,
        eventType: transient.type,
        rawBody: JSON.stringify(transient),
        signatureValid: true,
      },
      {
        provider: "hepaid",
        providerEventId: "evt_bad_sig",
        eventType: transient.type,
        rawBody: JSON.stringify({ ...transient, id: "evt_bad_sig" }),
        signatureValid: false,
      },
    ]);

    expect(await reprocessPendingEvents(db, 20)).toBe(0);
    const [stillPending] = await db
      .select()
      .from(providerEvents)
      .where(eq(providerEvents.providerEventId, "evt_transient"));
    expect(stillPending?.processedAt).toBeNull();
    expect(stillPending?.processingError).toContain("not found");
    const [badSig] = await db
      .select()
      .from(providerEvents)
      .where(eq(providerEvents.providerEventId, "evt_bad_sig"));
    expect(badSig?.processedAt).toBeNull();

    await db.insert(virtualAccounts).values({
      userId: missingUser.id,
      provider: "hepaid",
      reference: "user_missing_later",
      providerRef: "va_missing_later",
      currency: "NGN",
      bankCode: "035",
      bankName: "Wema Bank",
      accountNumber: "8012345678",
      accountName: "PAYSPLIT / ADA",
      status: "active",
    });

    expect(await reprocessPendingEvents(db, 20)).toBe(1);
    const [nowProcessed] = await db
      .select()
      .from(providerEvents)
      .where(eq(providerEvents.providerEventId, "evt_transient"));
    expect(nowProcessed?.processedAt).not.toBeNull();
    expect(await salaryBalance(missingUser.id)).toBe(4_000n);
  });

  it("4. wallet move replays after emptying, scopes keys per user, and does not duplicate audit", async () => {
    async function fundedUser() {
      const user = await approvedUser();
      const account = await seedVirtualAccount(user.id);
      const { wallet } = await createActiveWalletRule(user.id, {
        name: "Savings",
        method: "FIXED",
        fixedMinor: 30_000n,
        priority: 1,
      });
      await creditAndPlan(user.id, account.id, 30_000n);
      return { user, wallet };
    }

    const first = await fundedUser();
    const moved = await walletService.moveToSalary(first.user.id, first.wallet.id, 30_000n, "move-all");
    expect((await walletService.get(first.user.id, first.wallet.id)).balanceMinor).toBe("0");

    const replay = await walletService.moveToSalary(first.user.id, first.wallet.id, 30_000n, "move-all");
    expect(replay.transactionId).toBe(moved.transactionId);
    expect(await salaryBalance(first.user.id)).toBe(30_000n);

    const audits = await db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.action, "wallet.moved_to_salary"),
          eq(auditLogs.entityId, first.wallet.id),
        ),
      );
    expect(audits).toHaveLength(1);

    const second = await fundedUser();
    const other = await walletService.moveToSalary(second.user.id, second.wallet.id, 30_000n, "move-all");
    expect(other.transactionId).not.toBe(moved.transactionId);
    expect(await walletService.get(second.user.id, second.wallet.id)).toMatchObject({
      balanceMinor: "0",
    });

    await expect(
      walletService.moveToSalary(first.user.id, first.wallet.id, 1n, "bad key!"),
    ).rejects.toBeInstanceOf(ValidationError);

    const secondMove = await fundedUser();
    await walletService.moveToSalary(secondMove.user.id, secondMove.wallet.id, 1_000n, "conflict-key");
    await expect(
      walletService.moveToSalary(secondMove.user.id, secondMove.wallet.id, 2_000n, "conflict-key"),
    ).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_KEY_REUSED" });
  });

  it("5. out-of-order failed then succeeded webhook reconciles to provider truth", async () => {
    const { user, transfer } = await transferSetup(20_000n, 10_000n);
    const system = await ensureSystemAccounts(db);

    let truth: "FAILED" | "SUCCEEDED" = "FAILED";
    const provider = fakeProvider({
      getTransfer: (reference) => ({ reference, status: truth, feeMinor: 0n }),
    });
    setPaymentProviderForTests(provider);

    const failed = await sendWebhook(
      transferWebhookPayload({
        type: "transfer.failed",
        reference: transfer.reference,
        status: "Failed",
        failureReason: "declined",
      }),
    );
    expect(failed.status).toBe(200);
    const [afterFailure] = await db.select().from(transfers);
    expect(afterFailure?.state).toBe("FAILED");
    expect(await salaryBalance(user.id)).toBe(20_000n);
    expect((await getAccountBalance(db, system.PAYOUT_IN_FLIGHT.id))?.balanceMinor).toBe(0n);

    truth = "SUCCEEDED";
    const succeeded = await sendWebhook(
      transferWebhookPayload({
        type: "transfer.succeeded",
        reference: transfer.reference,
        status: "Succeeded",
      }),
    );
    expect(succeeded.status).toBe(200);

    const [reconciled] = await db.select().from(transfers);
    expect(reconciled?.state).toBe("SUCCESS");
    expect(reconciled?.finalTxId).not.toBeNull();
    // Corrective move: the refund is reversed, so money stays paid out.
    expect(await salaryBalance(user.id)).toBe(10_000n);
    expect((await getAccountBalance(db, system.PROVIDER_FLOAT.id))?.balanceMinor).toBe(10_000n);
    expect((await getAccountBalance(db, system.PAYOUT_IN_FLIGHT.id))?.balanceMinor).toBe(0n);

    const [item] = await db.select().from(splitExecutionItems);
    expect(item?.status).toBe("SUCCESS");
    const [execution] = await db.select().from(splitExecutions);
    expect(execution?.status).toBe("SUCCESSFUL");
    expect(execution?.allocatedMinor).toBe(10_000n);
  });

  it("5b. provider saying still pending blocks a stale terminal webhook", async () => {
    const { user, transfer } = await transferSetup(20_000n, 10_000n);
    const system = await ensureSystemAccounts(db);
    const provider = fakeProvider({
      getTransfer: (reference) => ({ reference, status: "PENDING" }),
    });
    setPaymentProviderForTests(provider);

    const response = await sendWebhook(
      transferWebhookPayload({
        type: "transfer.failed",
        reference: transfer.reference,
        status: "Failed",
        failureReason: "stale",
      }),
    );
    expect(response.status).toBe(200);
    expect(provider.getCalls).toBe(1);

    const [row] = await db.select().from(transfers);
    expect(row?.state).toBe("PENDING");
    expect(await salaryBalance(user.id)).toBe(10_000n);
    expect((await getAccountBalance(db, system.PAYOUT_IN_FLIGHT.id))?.balanceMinor).toBe(10_000n);
  });

  it("5c. normal single-terminal webhook still settles without a provider GET", async () => {
    const { user, transfer } = await transferSetup(20_000n, 10_000n);
    const system = await ensureSystemAccounts(db);

    // No test provider configured: fall back to the signed event directly.
    const response = await sendWebhook(
      transferWebhookPayload({
        type: "transfer.succeeded",
        reference: transfer.reference,
        status: "Succeeded",
      }),
    );
    expect(response.status).toBe(200);
    const [settled] = await db.select().from(transfers);
    expect(settled?.state).toBe("SUCCESS");
    expect(await salaryBalance(user.id)).toBe(10_000n);
    expect((await getAccountBalance(db, system.PROVIDER_FLOAT.id))?.balanceMinor).toBe(10_000n);
  });

  it("6. amountPaid 0 or negative posts no salary credit", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);

    const zero = creditedPayload({
      providerRef: account.providerRef,
      reference: account.reference,
      amount: 2_300_000,
      amountPaid: 0,
    });
    expect((await sendWebhook(zero)).status).toBe(200);

    const negative = creditedPayload({
      providerRef: account.providerRef,
      reference: account.reference,
      amount: 2_300_000,
      amountPaid: -50,
    });
    expect((await sendWebhook(negative)).status).toBe(200);

    expect(await db.select().from(salaryCredits)).toHaveLength(0);
    expect(await salaryBalance(user.id)).toBe(0n);
    const postings = await db
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.kind, "SALARY_IN"));
    expect(postings).toHaveLength(0);
  });

  it("7. admin_test credits do not leak into dashboard salary or monthly summaries", async () => {
    const admin = await createTestUser({ role: "admin" });
    const user = await approvedUser();
    await seedVirtualAccount(user.id);
    await createActiveWalletRule(user.id, {
      name: "Savings",
      method: "PERCENT",
      percentBps: 5_000,
      priority: 1,
    });

    await adminService.recordTestCredit({
      adminUserId: admin.id,
      userId: user.id,
      amountMinor: 100_000n,
    });

    const dashboard = await dashboardService.get(user.id, new Date());
    expect(dashboard.periodActivity.salaryReceivedMinor).toBe("0");
    expect(dashboard.periodActivity.allocatedMinor).toBe("0");

    const window = previousLagosMonth(new Date());
    await db
      .update(salaryCredits)
      .set({ confirmedAt: new Date(window.from.getTime() + 60 * 60 * 1_000) })
      .where(eq(salaryCredits.userId, user.id));

    expect(await notificationService.runMonthlySummaries(new Date())).toEqual({ created: 0 });
    expect(
      await db
        .select()
        .from(notifications)
        .where(eq(notifications.type, "SPLIT_SUMMARY")),
    ).toHaveLength(0);
  });

  it("7b. monthly summary excludes admin_test credits while keeping provider totals", async () => {
    const admin = await createTestUser({ role: "admin" });
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    await creditAndPlan(user.id, account.id, 50_000n);
    await adminService.recordTestCredit({
      adminUserId: admin.id,
      userId: user.id,
      amountMinor: 100_000n,
    });

    const window = previousLagosMonth(new Date());
    const confirmedAt = new Date(window.from.getTime() + 60 * 60 * 1_000);
    await db
      .update(salaryCredits)
      .set({ confirmedAt })
      .where(eq(salaryCredits.userId, user.id));

    expect(await notificationService.runMonthlySummaries(new Date())).toEqual({ created: 1 });
    const [summary] = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.type, "SPLIT_SUMMARY"),
          eq(notifications.channel, "IN_APP"),
        ),
      );
    expect(summary?.body).toContain(formatMinor(50_000n));
    expect(summary?.body).not.toContain(formatMinor(100_000n));
    expect(summary?.data).toMatchObject({
      salaryMinor: "50000",
      allocatedMinor: "0",
    });
  });

  it("8. concurrent 60% rule activations never exceed 100% active percent", async () => {
    const user = await approvedUser();
    const firstWallet = await walletService.create(user.id, { name: "A", category: "SAVINGS" });
    const secondWallet = await walletService.create(user.id, { name: "B", category: "SAVINGS" });
    const first = await ruleService.create(user.id, {
      name: "A 60",
      destinationType: "WALLET",
      walletId: firstWallet.id,
      method: "PERCENT",
      percentBps: 6_000,
      priority: 1,
    });
    const second = await ruleService.create(user.id, {
      name: "B 60",
      destinationType: "WALLET",
      walletId: secondWallet.id,
      method: "PERCENT",
      percentBps: 6_000,
      priority: 2,
    });

    const results = await Promise.allSettled([
      ruleService.activate(user.id, first.id),
      ruleService.activate(user.id, second.id),
    ]);
    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const active = await ruleService.list(user.id, { status: "active" });
    const totalBps = active.reduce((sum, rule) => sum + (rule.percentBps ?? 0), 0);
    expect(totalBps).toBeLessThanOrEqual(10_000);
    expect(totalBps).toBe(6_000);
  });

  it("9. delayed split is attributed to the salary credit's month", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    await createActiveWalletRule(user.id, {
      name: "Savings",
      method: "PERCENT",
      percentBps: 5_000,
      priority: 1,
    });

    const window = previousLagosMonth(new Date());
    const credit = await db.transaction((tx) =>
      recordSalaryCredit(tx, {
        userId: user.id,
        virtualAccountId: account.id,
        amountMinor: 100_000n,
        providerReference: `txn_delayed_${randomUUID()}`,
      }),
    );
    await db
      .update(salaryCredits)
      .set({ confirmedAt: new Date(window.from.getTime() + 60 * 60 * 1_000) })
      .where(eq(salaryCredits.id, credit.creditId));

    // The split runs now (started_at = this month), not in the credit month.
    const execution = await db.transaction((tx) =>
      planSplitForCredit(tx, { creditId: credit.creditId, trigger: "MANUAL" }),
    );
    expect(execution?.allocatedMinor).toBe(50_000n);

    const inCreditMonth = await dashboardService.get(
      user.id,
      new Date(window.to.getTime() - 60_000),
    );
    expect(inCreditMonth.periodActivity).toMatchObject({
      salaryReceivedMinor: "100000",
      allocatedMinor: "50000",
      walletAllocatedMinor: "50000",
      splitCount: 1,
    });
    expect(BigInt(inCreditMonth.periodActivity.allocatedMinor)).toBeLessThanOrEqual(
      BigInt(inCreditMonth.periodActivity.salaryReceivedMinor),
    );

    const inCurrentMonth = await dashboardService.get(user.id, new Date());
    expect(inCurrentMonth.periodActivity.salaryReceivedMinor).toBe("0");
    expect(inCurrentMonth.periodActivity.allocatedMinor).toBe("0");
    expect(inCurrentMonth.periodActivity.splitCount).toBe(0);

    expect(await notificationService.runMonthlySummaries(new Date())).toEqual({ created: 1 });
    const [summary] = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.type, "SPLIT_SUMMARY"),
          eq(notifications.channel, "IN_APP"),
        ),
      );
    expect(summary?.data).toMatchObject({
      salaryMinor: "100000",
      allocatedMinor: "50000",
      walletMinor: "50000",
    });
  });

  it("10. duplicate success webhook backfills missing fee and provider reference", async () => {
    const { user, transfer } = await transferSetup(20_000n, 10_000n);
    const service = transferService(
      fakeProvider({
        transfer: (input) => ({ reference: input.reference, status: "SUCCEEDED" }),
      }),
    );
    const settled = await service.submit(transfer);
    expect(settled.state).toBe("SUCCESS");
    expect(settled.feeMinor).toBe(0n);

    const response = await sendWebhook(
      transferWebhookPayload({
        type: "transfer.succeeded",
        reference: transfer.reference,
        status: "Succeeded",
        fee: 50,
        providerId: "provider_fee_backfill",
      }),
    );
    expect(response.status).toBe(200);

    const [row] = await db.select().from(transfers);
    expect(row?.state).toBe("SUCCESS");
    expect(row?.feeMinor).toBe(50n);
    expect(row?.providerReference).toBe("provider_fee_backfill");
    const settlePostings = await db
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.kind, "TRANSFER_SETTLE"));
    expect(settlePostings).toHaveLength(1);
    expect(await salaryBalance(user.id)).toBe(10_000n);
  });

  it("11. cycleKey uses the Africa/Lagos month boundary", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const result = await db.transaction((tx) =>
      recordSalaryCredit(tx, {
        userId: user.id,
        virtualAccountId: account.id,
        amountMinor: 10_000n,
        providerReference: `txn_lagos_${randomUUID()}`,
        paidAt: new Date("2025-12-31T23:30:00.000Z"),
      }),
    );
    const [credit] = await db
      .select()
      .from(salaryCredits)
      .where(eq(salaryCredits.id, result.creditId));
    expect(credit?.cycleKey).toBe("2026-01");
  });
});
