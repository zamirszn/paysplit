import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { POST as hePaidWebhook } from "@/app/api/webhooks/hepaid/route";
import { resetEnvCache } from "@/server/config/env";
import { closeDb, getDb } from "@/server/db/client";
import {
  kycVerifications,
  splitExecutionItems,
  splitExecutions,
  transferAttempts,
  transfers,
  virtualAccounts,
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
import { createBeneficiaryService } from "@/server/services/beneficiaries";
import { createRuleService } from "@/server/services/rules";
import { recordSalaryCredit } from "@/server/services/salary-credits";
import {
  createSplitService,
  planSplitForCredit,
} from "@/server/services/splits";
import { createTransferService } from "@/server/services/transfers";
import { createWalletService } from "@/server/services/wallets";
import { ConflictError, KycRequiredError } from "@/server/services/errors";
import { signHePaidPayload } from "./helpers/webhook";
import { TEST_ENCRYPTION_KEY, createTestUser } from "./helpers/auth";
import { resetAllTables } from "./helpers/db";

const db = getDb();
const walletService = createWalletService({ db });
const ruleService = createRuleService({ db });
const splitService = createSplitService({ db });

interface FakePayments extends PaymentProvider {
  transferCalls: number;
  getCalls: number;
}

function fakeProvider(options: {
  transfer?: (input: Parameters<PaymentProvider["transfer"]>[0]) =>
    | Awaited<ReturnType<PaymentProvider["transfer"]>>
    | Promise<Awaited<ReturnType<PaymentProvider["transfer"]>>>;
  getTransfer?: (reference: string) =>
    | Awaited<ReturnType<PaymentProvider["getTransfer"]>>
    | Promise<Awaited<ReturnType<PaymentProvider["getTransfer"]>>>;
} = {}): FakePayments {
  const provider: FakePayments = {
    transferCalls: 0,
    getCalls: 0,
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
      provider.getCalls += 1;
      const result = options.getTransfer?.(reference);
      return (result ? await result : undefined) ?? { reference, status: "SUCCEEDED" };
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

/** Credit + plan in one transaction, exactly like the webhook path. */
async function creditAndPlan(
  userId: string,
  virtualAccountId: string,
  amountMinor: bigint,
  trigger: "AUTO" | "MANUAL" = "AUTO",
) {
  return db.transaction(async (tx) => {
    const credit = await recordSalaryCredit(tx, {
      userId,
      virtualAccountId,
      amountMinor,
      providerReference: `txn_${randomUUID()}`,
    });
    const execution = await planSplitForCredit(tx, {
      creditId: credit.creditId,
      trigger,
    });
    return { credit, execution };
  });
}

async function createActiveWalletRule(
  userId: string,
  input: { name: string; category?: "SAVINGS" | "RENT" | "BILLS"; method: "FIXED" | "PERCENT"; fixedMinor?: bigint; percentBps?: number; priority: number },
) {
  const wallet = await walletService.create(userId, {
    name: input.name,
    category: input.category ?? "SAVINGS",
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

async function salaryBalance(userId: string): Promise<bigint> {
  const account = await getOrCreateSalaryAccount(db, userId);
  return (await getAccountBalance(db, account.id))?.balanceMinor ?? 0n;
}

beforeEach(async () => {
  resetEnvCache();
  process.env.HEPAID_WEBHOOK_SECRET = "whsec_test_example";
  process.env.CRON_SECRET = "test-cron-secret-0123456789";
  await resetAllTables();
});

afterAll(async () => {
  await closeDb();
});

describe("split execution", () => {
  it("allocates a percentage of the original credit to a wallet", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const { wallet } = await createActiveWalletRule(user.id, {
      name: "Savings",
      method: "PERCENT",
      percentBps: 5_000,
      priority: 1,
    });

    const { execution } = await creditAndPlan(user.id, account.id, 100_000n);

    expect(execution?.status).toBe("SUCCESSFUL");
    expect(execution?.allocatedMinor).toBe(50_000n);
    expect(execution?.remainderMinor).toBe(50_000n);
    expect((await walletService.get(user.id, wallet.id)).balanceMinor).toBe("50000");
    expect(await salaryBalance(user.id)).toBe(50_000n);

    const [item] = await db.select().from(splitExecutionItems);
    expect(item?.status).toBe("SUCCESS");
    expect(item?.ledgerTxId).not.toBeNull();
  });

  it("skips an unaffordable fixed rule and keeps the remainder in salary", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);

    const first = await createActiveWalletRule(user.id, {
      name: "Rent",
      method: "PERCENT",
      percentBps: 1_000,
      priority: 1,
    });
    const second = await createActiveWalletRule(user.id, {
      name: "Bills",
      method: "FIXED",
      fixedMinor: 100_000n,
      category: "BILLS",
      priority: 2,
    });
    const third = await createActiveWalletRule(user.id, {
      name: "Savings",
      method: "FIXED",
      fixedMinor: 200_000n,
      category: "SAVINGS",
      priority: 3,
    });

    const { execution } = await creditAndPlan(user.id, account.id, 300_000n);

    expect(execution?.status).toBe("PARTIALLY_COMPLETED");
    expect(execution?.allocatedMinor).toBe(130_000n);
    expect(execution?.remainderMinor).toBe(170_000n);
    expect((await walletService.get(user.id, first.wallet.id)).balanceMinor).toBe("30000");
    expect((await walletService.get(user.id, second.wallet.id)).balanceMinor).toBe("100000");
    expect((await walletService.get(user.id, third.wallet.id)).balanceMinor).toBe("0");

    const items = await db.select().from(splitExecutionItems).orderBy(splitExecutionItems.priority);
    expect(items.map((item) => item.status)).toEqual([
      "SUCCESS",
      "SUCCESS",
      "SKIPPED_INSUFFICIENT_FUNDS",
    ]);
    expect(items[2]?.requestedMinor).toBe(200_000n);
    expect(await salaryBalance(user.id)).toBe(170_000n);
  });

  it("creates only one execution per salary credit, even concurrently", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    await createActiveWalletRule(user.id, {
      name: "Savings",
      method: "FIXED",
      fixedMinor: 1_000n,
      priority: 1,
    });

    const credit = await db.transaction((tx) =>
      recordSalaryCredit(tx, {
        userId: user.id,
        virtualAccountId: account.id,
        amountMinor: 10_000n,
        providerReference: "txn_concurrent",
      }),
    );

    const results = await Promise.all([
      db.transaction((tx) => planSplitForCredit(tx, { creditId: credit.creditId, trigger: "AUTO" })),
      db.transaction((tx) => planSplitForCredit(tx, { creditId: credit.creditId, trigger: "MANUAL" })),
    ]);

    expect(await db.select().from(splitExecutions)).toHaveLength(1);
    expect(results[0]?.id).toBe(results[1]?.id);
  });

  it("leaves a credit unexecuted without active rules, then allows Run Now", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);

    const first = await creditAndPlan(user.id, account.id, 20_000n);
    expect(first.execution).toBeNull();

    await createActiveWalletRule(user.id, {
      name: "Savings",
      method: "FIXED",
      fixedMinor: 5_000n,
      priority: 1,
    });

    const execution = await splitService.runNow(user.id);
    expect(execution.trigger).toBe("MANUAL");
    expect(execution.status).toBe("SUCCESSFUL");
    expect(execution.allocatedMinor).toBe("5000");

    await expect(splitService.runNow(user.id)).rejects.toBeInstanceOf(ConflictError);
  });

  it("does not auto-execute for an unapproved user and refuses Run Now", async () => {
    const user = await createTestUser();
    const account = await seedVirtualAccount(user.id);

    const { execution } = await creditAndPlan(user.id, account.id, 10_000n);
    expect(execution).toBeNull();
    await expect(splitService.runNow(user.id)).rejects.toBeInstanceOf(KycRequiredError);
  });

  it("previews without writing", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    await createActiveWalletRule(user.id, {
      name: "Savings",
      method: "PERCENT",
      percentBps: 2_500,
      priority: 1,
    });
    await db.transaction((tx) =>
      recordSalaryCredit(tx, {
        userId: user.id,
        virtualAccountId: account.id,
        amountMinor: 80_000n,
        providerReference: "txn_preview",
      }),
    );

    const preview = await splitService.preview(user.id);
    expect(preview.credit?.amountMinor).toBe("80000");
    expect(preview.allocatedTotalMinor).toBe("20000");
    expect(preview.remainderMinor).toBe("60000");
    expect(await db.select().from(splitExecutions)).toHaveLength(0);
  });
});

describe("beneficiary transfers", () => {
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

  it("holds funds and settles a successful payout", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const beneficiary = await beneficiarySetup(user.id);

    const rule = await ruleService.create(user.id, {
      name: "Family",
      destinationType: "BENEFICIARY",
      beneficiaryId: beneficiary.id,
      method: "FIXED",
      fixedMinor: 40_000n,
      priority: 1,
    });
    await ruleService.activate(user.id, rule.id);

    const { execution } = await creditAndPlan(user.id, account.id, 100_000n);
    expect(execution?.status).toBe("PENDING");

    const system = await ensureSystemAccounts(db);
    expect((await getAccountBalance(db, system.PAYOUT_IN_FLIGHT.id))?.balanceMinor).toBe(40_000n);
    expect(await salaryBalance(user.id)).toBe(60_000n);

    const [held] = await db.select().from(transfers);
    expect(held?.state).toBe("HELD");

    const provider = fakeProvider({
      transfer: (input) => ({ reference: input.reference, status: "SUCCEEDED", feeMinor: 100n }),
    });
    const service = transferService(provider);
    const result = await service.submit(held!);

    expect(result.state).toBe("SUCCESS");
    expect(provider.transferCalls).toBe(1);
    expect(result.feeMinor).toBe(100n);
    expect((await getAccountBalance(db, system.PAYOUT_IN_FLIGHT.id))?.balanceMinor).toBe(0n);
    // Salary credit 100,000 out of provider float; payout 40,000. The provider
    // fee is an organisation expense and does not consume user funds.
    expect((await getAccountBalance(db, system.PROVIDER_FLOAT.id))?.balanceMinor).toBe(60_000n);

    const [executionRow] = await db.select().from(splitExecutions);
    expect(executionRow?.status).toBe("SUCCESSFUL");
    expect(executionRow?.allocatedMinor).toBe(40_000n);
  });

  it("releases the hold when the provider definitively fails", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const beneficiary = await beneficiarySetup(user.id);
    const rule = await ruleService.create(user.id, {
      name: "Family",
      destinationType: "BENEFICIARY",
      beneficiaryId: beneficiary.id,
      method: "FIXED",
      fixedMinor: 40_000n,
      priority: 1,
    });
    await ruleService.activate(user.id, rule.id);
    const { execution } = await creditAndPlan(user.id, account.id, 100_000n);
    expect(execution?.status).toBe("PENDING");

    const [held] = await db.select().from(transfers);
    const service = transferService(
      fakeProvider({
        transfer: (input) => ({
          reference: input.reference,
          status: "FAILED",
          failureReason: "account name mismatch",
        }),
      }),
    );
    const result = await service.submit(held!);

    expect(result.state).toBe("FAILED");
    expect(await salaryBalance(user.id)).toBe(100_000n);

    const system = await ensureSystemAccounts(db);
    expect((await getAccountBalance(db, system.PAYOUT_IN_FLIGHT.id))?.balanceMinor).toBe(0n);

    const [executionRow] = await db.select().from(splitExecutions);
    expect(executionRow?.status).toBe("FAILED");
    expect(executionRow?.allocatedMinor).toBe(0n);

    const attempts = await db.select().from(transferAttempts);
    expect(attempts.length).toBeGreaterThan(0);
  });

  it("marks an unknown provider outcome UNCERTAIN and reconciles before settling", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const beneficiary = await beneficiarySetup(user.id);
    const rule = await ruleService.create(user.id, {
      name: "Family",
      destinationType: "BENEFICIARY",
      beneficiaryId: beneficiary.id,
      method: "FIXED",
      fixedMinor: 25_000n,
      priority: 1,
    });
    await ruleService.activate(user.id, rule.id);
    await creditAndPlan(user.id, account.id, 50_000n);

    const [held] = await db.select().from(transfers);

    const uncertain = transferService(
      fakeProvider({
        transfer: async () => {
          throw new PaymentUnavailableError("timeout");
        },
      }),
    );
    const afterSubmit = await uncertain.submit(held!);
    expect(afterSubmit.state).toBe("UNCERTAIN");
    // Hold is untouched while the outcome is unknown.
    expect(await salaryBalance(user.id)).toBe(25_000n);

    const reconciler = transferService(fakeProvider());
    const reconciled = await reconciler.reconcile(held!.id);
    expect(reconciled.state).toBe("SUCCESS");
    expect(await salaryBalance(user.id)).toBe(25_000n);
    expect(await db.select().from(transfers)).toHaveLength(1);
  });

  it("settles a fully allocated payout even when the provider charges a fee", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const beneficiary = await beneficiarySetup(user.id);
    const rule = await ruleService.create(user.id, {
      name: "Everything",
      destinationType: "BENEFICIARY",
      beneficiaryId: beneficiary.id,
      method: "PERCENT",
      percentBps: 10_000,
      priority: 1,
    });
    await ruleService.activate(user.id, rule.id);
    await creditAndPlan(user.id, account.id, 100_000n);
    const [held] = await db.select().from(transfers);

    const result = await transferService(
      fakeProvider({
        transfer: (input) => ({ reference: input.reference, status: "SUCCEEDED", feeMinor: 100n }),
      }),
    ).submit(held!);

    const system = await ensureSystemAccounts(db);
    expect(result.state).toBe("SUCCESS");
    expect(result.feeMinor).toBe(100n);
    expect((await getAccountBalance(db, system.PAYOUT_IN_FLIGHT.id))?.balanceMinor).toBe(0n);
    // User funds are exactly zero; the fee is not drawn from them.
    expect((await getAccountBalance(db, system.PROVIDER_FLOAT.id))?.balanceMinor).toBe(0n);
    expect(await db.select().from(transferAttempts)).not.toHaveLength(0);
  });

  it("reconciles a claimed transfer the provider never received by releasing the hold", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const beneficiary = await beneficiarySetup(user.id);
    const rule = await ruleService.create(user.id, {
      name: "Family",
      destinationType: "BENEFICIARY",
      beneficiaryId: beneficiary.id,
      method: "FIXED",
      fixedMinor: 10_000n,
      priority: 1,
    });
    await ruleService.activate(user.id, rule.id);
    await creditAndPlan(user.id, account.id, 20_000n);
    const [held] = await db.select().from(transfers);

    // Simulate a crash after HELD→SUBMITTED but before the request reached the provider.
    await db.update(transfers).set({ state: "SUBMITTED" }).where(eq(transfers.id, held!.id));

    const service = transferService(
      fakeProvider({
        getTransfer: () => {
          throw new PaymentRejectedError("not_found", "no such transfer");
        },
      }),
    );
    const result = await service.reconcile(held!.id);

    expect(result.state).toBe("FAILED");
    expect(await salaryBalance(user.id)).toBe(20_000n);
    const system = await ensureSystemAccounts(db);
    expect((await getAccountBalance(db, system.PAYOUT_IN_FLIGHT.id))?.balanceMinor).toBe(0n);
  });

  it("does not refund a settled transfer when a stale failed event arrives", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const beneficiary = await beneficiarySetup(user.id);
    const rule = await ruleService.create(user.id, {
      name: "Family",
      destinationType: "BENEFICIARY",
      beneficiaryId: beneficiary.id,
      method: "FIXED",
      fixedMinor: 10_000n,
      priority: 1,
    });
    await ruleService.activate(user.id, rule.id);
    await creditAndPlan(user.id, account.id, 20_000n);
    const [held] = await db.select().from(transfers);

    async function send(type: string, status: string) {
      const payload = {
        id: `evt_${randomUUID()}`,
        type,
        createdAt: new Date().toISOString(),
        mode: "Test",
        data: {
          id: `provider_${randomUUID()}`,
          reference: held!.reference,
          status,
          amount: 10_000,
          currency: "NGN",
          fee: 0,
          failureReason: null,
        },
      };
      const raw = JSON.stringify(payload);
      return hePaidWebhook(
        new Request("http://localhost:3000/api/webhooks/hepaid", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "hepaid-signature": signHePaidPayload(raw),
          },
          body: raw,
        }),
      );
    }

    expect((await send("transfer.succeeded", "Succeeded")).status).toBe(200);
    expect(await salaryBalance(user.id)).toBe(10_000n);

    // Out-of-order/stale failure after settlement must not refund the user.
    expect((await send("transfer.failed", "Failed")).status).toBe(200);

    const [transfer] = await db.select().from(transfers);
    expect(transfer?.state).toBe("SUCCESS");
    expect(await salaryBalance(user.id)).toBe(10_000n);
    const [execution] = await db.select().from(splitExecutions);
    expect(execution?.status).toBe("SUCCESSFUL");
    expect(execution?.allocatedMinor).toBe(10_000n);
  });

  it("recomputes one execution correctly under concurrent settlements", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const first = await beneficiarySetup(user.id);

    const beneficiaryService = createBeneficiaryService({
      db,
      provider: fakeProvider(),
      encryptionKey: TEST_ENCRYPTION_KEY,
    });
    const second = await beneficiaryService.create(user.id, {
      name: "Ada",
      category: "PERSONAL",
      bankCode: "058",
      accountNumber: "9876543210",
    });

    for (const [index, beneficiary] of [first, second].entries()) {
      const rule = await ruleService.create(user.id, {
        name: `Rule ${index}`,
        destinationType: "BENEFICIARY",
        beneficiaryId: beneficiary.id,
        method: "PERCENT",
        percentBps: 5_000,
        priority: index + 1,
      });
      await ruleService.activate(user.id, rule.id);
    }

    await creditAndPlan(user.id, account.id, 100_000n);
    const held = await db.select().from(transfers);
    expect(held).toHaveLength(2);

    const provider = fakeProvider({
      transfer: (input) => ({
        reference: input.reference,
        status: input.reference === held[0]!.reference ? "FAILED" : "SUCCEEDED",
        failureReason: "declined",
        feeMinor: 0n,
      }),
    });
    const service = transferService(provider);

    await Promise.all(held.map((transfer) => service.submit(transfer)));

    const [execution] = await db.select().from(splitExecutions);
    const items = await db.select().from(splitExecutionItems);
    const failed = items.filter((item) => item.status === "FAILED").length;
    const succeeded = items.filter((item) => item.status === "SUCCESS").length;

    expect(failed).toBe(1);
    expect(succeeded).toBe(1);
    expect(execution?.status).toBe("PARTIALLY_COMPLETED");
    expect(execution?.allocatedMinor).toBe(50_000n);
    expect(execution?.remainderMinor).toBe(50_000n);
    expect(await salaryBalance(user.id)).toBe(50_000n);
  });

  it("reverses a settled payout when the provider later reverses it", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const beneficiary = await beneficiarySetup(user.id);
    const rule = await ruleService.create(user.id, {
      name: "Family",
      destinationType: "BENEFICIARY",
      beneficiaryId: beneficiary.id,
      method: "FIXED",
      fixedMinor: 10_000n,
      priority: 1,
    });
    await ruleService.activate(user.id, rule.id);
    await creditAndPlan(user.id, account.id, 20_000n);
    const [held] = await db.select().from(transfers);

    async function send(type: string, status: string) {
      const payload = {
        id: `evt_${randomUUID()}`,
        type,
        createdAt: new Date().toISOString(),
        mode: "Test",
        data: {
          id: `provider_${randomUUID()}`,
          reference: held!.reference,
          status,
          amount: 10_000,
          currency: "NGN",
          fee: 0,
          failureReason: null,
        },
      };
      const raw = JSON.stringify(payload);
      return hePaidWebhook(
        new Request("http://localhost:3000/api/webhooks/hepaid", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "hepaid-signature": signHePaidPayload(raw),
          },
          body: raw,
        }),
      );
    }

    expect((await send("transfer.succeeded", "Succeeded")).status).toBe(200);
    expect((await db.select().from(transfers))[0]?.state).toBe("SUCCESS");

    expect((await send("transfer.reversed", "Reversed")).status).toBe(200);

    const [reversed] = await db.select().from(transfers);
    expect(reversed?.state).toBe("REVERSED");
    // Money is back in the user's salary account.
    expect(await salaryBalance(user.id)).toBe(20_000n);

    const [execution] = await db.select().from(splitExecutions);
    expect(execution?.status).toBe("FAILED");
    expect(execution?.allocatedMinor).toBe(0n);

    const [item] = await db.select().from(splitExecutionItems);
    expect(item?.status).toBe("FAILED");
  });

  it("settles from a signed transfer.succeeded webhook exactly once", async () => {
    const user = await approvedUser();
    const account = await seedVirtualAccount(user.id);
    const beneficiary = await beneficiarySetup(user.id);
    const rule = await ruleService.create(user.id, {
      name: "Family",
      destinationType: "BENEFICIARY",
      beneficiaryId: beneficiary.id,
      method: "FIXED",
      fixedMinor: 10_000n,
      priority: 1,
    });
    await ruleService.activate(user.id, rule.id);
    await creditAndPlan(user.id, account.id, 20_000n);

    const [held] = await db.select().from(transfers);
    const payload = {
      id: `evt_${randomUUID()}`,
      type: "transfer.succeeded",
      createdAt: new Date().toISOString(),
      mode: "Test",
      data: {
        id: "provider_transfer_1",
        reference: held!.reference,
        status: "Succeeded",
        amount: 10_000,
        currency: "NGN",
        fee: 50,
        failureReason: null,
      },
    };
    const raw = JSON.stringify(payload);
    const request = () =>
      hePaidWebhook(
        new Request("http://localhost:3000/api/webhooks/hepaid", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "hepaid-signature": signHePaidPayload(raw),
          },
          body: raw,
        }),
      );

    expect((await request()).status).toBe(200);
    expect((await request()).status).toBe(200);

    const [settled] = await db.select().from(transfers);
    expect(settled?.state).toBe("SUCCESS");
    expect(settled?.feeMinor).toBe(50n);
    expect(await db.select().from(splitExecutionItems)).toHaveLength(1);
  });
});

describe("wallet to salary movement", () => {
  async function fundedWallet() {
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

  it("moves funds idempotently and rejects overdraw", async () => {
    const { user, wallet } = await fundedWallet();

    const first = await walletService.moveToSalary(user.id, wallet.id, 10_000n, "move-1");
    expect(first.amountMinor).toBe("10000");
    expect((await walletService.get(user.id, wallet.id)).balanceMinor).toBe("20000");
    expect(await salaryBalance(user.id)).toBe(10_000n);

    await walletService.moveToSalary(user.id, wallet.id, 10_000n, "move-1");
    expect((await walletService.get(user.id, wallet.id)).balanceMinor).toBe("20000");

    await expect(
      walletService.moveToSalary(user.id, wallet.id, 999_999n, "move-2"),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("blocks unapproved users", async () => {
    const user = await createTestUser();
    const wallet = await walletService.create(user.id, {
      name: "Savings",
      category: "SAVINGS",
    });
    await expect(
      walletService.moveToSalary(user.id, wallet.id, 1n, "move-x"),
    ).rejects.toBeInstanceOf(KycRequiredError);
  });
});
