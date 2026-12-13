import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { closeDb, getDb } from "@/server/db/client";
import {
  beneficiaries,
  kycVerifications,
  ledgerAccounts,
} from "@/server/db/schema";
import { ensureSystemAccounts, getOrCreateSalaryAccount } from "@/server/ledger/accounts";
import { postTransaction } from "@/server/ledger/post";
import {
  type PaymentProvider,
  PaymentRejectedError,
  type ProviderVirtualAccount,
  type ResolvedAccount,
} from "@/server/ports/payment";
import { createBeneficiaryService } from "@/server/services/beneficiaries";
import { createRuleService } from "@/server/services/rules";
import { createWalletService } from "@/server/services/wallets";
import {
  ConflictError,
  KycRequiredError,
  NotFoundError,
  ValidationError,
} from "@/server/services/errors";
import { TEST_ENCRYPTION_KEY, createTestUser } from "./helpers/auth";
import { resetAllTables } from "./helpers/db";

const db = getDb();
const walletService = createWalletService({ db });
const ruleService = createRuleService({ db });

function fakePayment(
  options: {
    resolve?: (input: { bankCode: string; accountNumber: string }) => ResolvedAccount;
  } = {},
): PaymentProvider & { resolveCalls: number } {
  const provider = {
    resolveCalls: 0,
    async createVirtualAccount(): Promise<ProviderVirtualAccount> {
      throw new Error("not used");
    },
    async getVirtualAccount(): Promise<ProviderVirtualAccount> {
      throw new Error("not used");
    },
    async listBanks() {
      return [{ code: "058", name: "GTBank" }];
    },
    async resolveBankAccount(input: { bankCode: string; accountNumber: string }) {
      provider.resolveCalls += 1;
      return (
        options.resolve?.(input) ?? {
          bankCode: input.bankCode,
          bankName: "GTBank",
          accountNumber: input.accountNumber,
          accountName: "CHUKWU EMEKA JOHN",
        }
      );
    },
    async transfer() {
      throw new Error("not used");
    },
    async getTransfer() {
      throw new Error("not used");
    },
  };
  return provider;
}

function beneficiaryService(provider = fakePayment()) {
  return createBeneficiaryService({ db, provider, encryptionKey: TEST_ENCRYPTION_KEY });
}

async function approvedKyc(userId: string) {
  await db.insert(kycVerifications).values({
    userId,
    idType: "BVN",
    idHash: "hash",
    idLast4: "2222",
    status: "APPROVED",
    identityStatus: "PASSED",
    livenessStatus: "PASSED",
  });
}

beforeEach(async () => {
  await resetAllTables();
});

afterAll(async () => {
  await closeDb();
});

describe("wallets", () => {
  it("creates a wallet, its ledger account and computes target progress", async () => {
    const user = await createTestUser();
    const wallet = await walletService.create(user.id, {
      name: "Rent",
      category: "RENT",
      targetMinor: 100_000n,
    });

    expect(wallet.balanceMinor).toBe("0");
    expect(wallet.targetProgressBps).toBe(0);

    const [account] = await db
      .select()
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.walletId, wallet.id));
    expect(account?.type).toBe("USER_WALLET");

    const updated = await walletService.update(user.id, wallet.id, { targetMinor: 200_000n });
    expect(updated.targetMinor).toBe("200000");
  });

  it("blocks archiving while a balance or live rule remains", async () => {
    const user = await createTestUser();
    const wallet = await walletService.create(user.id, { name: "Bills", category: "BILLS" });

    const rule = await ruleService.create(user.id, {
      name: "Bills rule",
      destinationType: "WALLET",
      walletId: wallet.id,
      method: "FIXED",
      fixedMinor: 5_000n,
      priority: 1,
    });

    await expect(walletService.archive(user.id, wallet.id)).rejects.toBeInstanceOf(ConflictError);
    await ruleService.remove(user.id, rule.id);

    // Fund the wallet through the ledger, then try again.
    const system = await ensureSystemAccounts(db);
    const salary = await getOrCreateSalaryAccount(db, user.id);
    const [walletAccount] = await db
      .select()
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.walletId, wallet.id));

    await postTransaction(db, {
      reference: "seed-salary",
      kind: "SALARY_IN",
      idempotencyKey: "seed-salary",
      entries: [
        { accountId: system.PROVIDER_FLOAT.id, direction: "D", amountMinor: 5_000n },
        { accountId: salary.id, direction: "C", amountMinor: 5_000n },
      ],
    });
    await postTransaction(db, {
      reference: "seed-allocate",
      kind: "WALLET_ALLOCATION",
      idempotencyKey: "seed-allocate",
      entries: [
        { accountId: salary.id, direction: "D", amountMinor: 5_000n },
        { accountId: walletAccount!.id, direction: "C", amountMinor: 5_000n },
      ],
    });

    await expect(walletService.archive(user.id, wallet.id)).rejects.toBeInstanceOf(ConflictError);
    expect((await walletService.get(user.id, wallet.id)).balanceMinor).toBe("5000");
  });

  it("scopes reads to the owner", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const wallet = await walletService.create(owner.id, { name: "Travel", category: "TRAVEL" });

    await expect(walletService.get(other.id, wallet.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await walletService.list(other.id)).toHaveLength(0);
  });
});

describe("beneficiaries", () => {
  it("resolves, stores only ciphertext + last4, and masks the number", async () => {
    const user = await createTestUser();
    const service = beneficiaryService();

    const resolved = await service.resolve(user.id, {
      bankCode: "058",
      accountNumber: "0123456789",
    });
    expect(resolved.accountName).toBe("CHUKWU EMEKA JOHN");
    expect(resolved.accountNumberMasked).toBe("****6789");

    const created = await service.create(user.id, {
      name: "Chukwu",
      category: "FAMILY",
      bankCode: "058",
      accountNumber: "0123456789",
    });
    expect(created.accountNumberMasked).toBe("****6789");
    expect(JSON.stringify(created)).not.toContain("0123456789");

    const [row] = await db
      .select()
      .from(beneficiaries)
      .where(eq(beneficiaries.id, created.id));
    expect(row?.accountLast4).toBe("6789");
    expect(row?.accountNumberEnc).not.toContain("0123456789");
    expect(row?.accountNumberEnc.startsWith("v1:")).toBe(true);
  });

  it("revalidates on bank/account change", async () => {
    const user = await createTestUser();
    const provider = fakePayment();
    const service = beneficiaryService(provider);

    const created = await service.create(user.id, {
      name: "Chukwu",
      category: "FAMILY",
      bankCode: "058",
      accountNumber: "0123456789",
    });
    expect(provider.resolveCalls).toBe(1);

    await service.update(user.id, created.id, { name: "Chukwu E." });
    expect(provider.resolveCalls).toBe(1);

    await service.update(user.id, created.id, { accountNumber: "9876543210" });
    expect(provider.resolveCalls).toBe(2);
  });

  it("turns an unverifiable account into a validation error", async () => {
    const user = await createTestUser();
    const service = beneficiaryService(
      fakePayment({
        resolve: () => {
          throw new PaymentRejectedError("account_not_found", "nope");
        },
      }),
    );

    await expect(
      service.create(user.id, {
        name: "Nobody",
        category: "OTHER",
        bankCode: "058",
        accountNumber: "0000000000",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("blocks archiving while a live rule exists", async () => {
    const user = await createTestUser();
    const service = beneficiaryService();
    const created = await service.create(user.id, {
      name: "Chukwu",
      category: "FAMILY",
      bankCode: "058",
      accountNumber: "0123456789",
    });
    const rule = await ruleService.create(user.id, {
      name: "Family rule",
      destinationType: "BENEFICIARY",
      beneficiaryId: created.id,
      method: "FIXED",
      fixedMinor: 1_000n,
      priority: 1,
    });

    await expect(service.archive(user.id, created.id)).rejects.toBeInstanceOf(ConflictError);
    await ruleService.remove(user.id, rule.id);
    const archived = await service.archive(user.id, created.id);
    expect(archived.archivedAt).not.toBeNull();
  });
});

describe("split rules", () => {
  async function destination(userId: string) {
    return walletService.create(userId, { name: "Savings", category: "SAVINGS" });
  }

  it("creates a draft and rejects a second rule for the same destination", async () => {
    const user = await createTestUser();
    const wallet = await destination(user.id);

    const rule = await ruleService.create(user.id, {
      name: "Save 25%",
      destinationType: "WALLET",
      walletId: wallet.id,
      method: "PERCENT",
      percentBps: 2_500,
      priority: 1,
    });
    expect(rule.status).toBe("draft");
    expect(rule.percentBps).toBe(2500);

    await expect(
      ruleService.create(user.id, {
        name: "Duplicate",
        destinationType: "WALLET",
        walletId: wallet.id,
        method: "FIXED",
        fixedMinor: 1_000n,
        priority: 2,
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("gates activation on KYC, then supports pause/resume", async () => {
    const user = await createTestUser();
    const wallet = await destination(user.id);
    const rule = await ruleService.create(user.id, {
      name: "Save",
      destinationType: "WALLET",
      walletId: wallet.id,
      method: "FIXED",
      fixedMinor: 5_000n,
      priority: 1,
    });

    await expect(ruleService.activate(user.id, rule.id)).rejects.toBeInstanceOf(KycRequiredError);

    await approvedKyc(user.id);
    const active = await ruleService.activate(user.id, rule.id);
    expect(active.status).toBe("active");

    const paused = await ruleService.pause(user.id, rule.id);
    expect(paused.status).toBe("paused");

    const resumed = await ruleService.resume(user.id, rule.id);
    expect(resumed.status).toBe("active");
  });

  it("validates method/value consistency and priority", async () => {
    const user = await createTestUser();
    const wallet = await destination(user.id);

    await expect(
      ruleService.create(user.id, {
        name: "Bad",
        destinationType: "WALLET",
        walletId: wallet.id,
        method: "FIXED",
        fixedMinor: 0n,
        priority: 1,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      ruleService.create(user.id, {
        name: "Bad",
        destinationType: "WALLET",
        walletId: wallet.id,
        method: "PERCENT",
        percentBps: 0,
        priority: 1,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      ruleService.create(user.id, {
        name: "Bad",
        destinationType: "WALLET",
        walletId: wallet.id,
        method: "FIXED",
        fixedMinor: 100n,
        priority: 11,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects activating percentage rules that exceed 100% in total", async () => {
    const user = await createTestUser();
    await approvedKyc(user.id);
    const firstWallet = await destination(user.id);
    const secondWallet = await walletService.create(user.id, {
      name: "Bills",
      category: "BILLS",
    });

    const first = await ruleService.create(user.id, {
      name: "Savings 60%",
      destinationType: "WALLET",
      walletId: firstWallet.id,
      method: "PERCENT",
      percentBps: 6_000,
      priority: 1,
    });
    await ruleService.activate(user.id, first.id);

    const second = await ruleService.create(user.id, {
      name: "Bills 50%",
      destinationType: "WALLET",
      walletId: secondWallet.id,
      method: "PERCENT",
      percentBps: 5_000,
      priority: 2,
    });

    await expect(ruleService.activate(user.id, second.id)).rejects.toBeInstanceOf(
      ValidationError,
    );

    const reduced = await ruleService.update(user.id, second.id, { percentBps: 4_000 });
    expect(reduced.percentBps).toBe(4000);
    await expect(ruleService.activate(user.id, second.id)).resolves.toMatchObject({
      status: "active",
    });
  });

  it("soft-deletes, freeing the destination for a new rule", async () => {
    const user = await createTestUser();
    const wallet = await destination(user.id);
    const first = await ruleService.create(user.id, {
      name: "First",
      destinationType: "WALLET",
      walletId: wallet.id,
      method: "FIXED",
      fixedMinor: 100n,
      priority: 1,
    });

    await ruleService.remove(user.id, first.id);
    expect(await ruleService.list(user.id)).toHaveLength(0);

    const second = await ruleService.create(user.id, {
      name: "Second",
      destinationType: "WALLET",
      walletId: wallet.id,
      method: "FIXED",
      fixedMinor: 200n,
      priority: 1,
    });
    expect(second.id).not.toBe(first.id);
  });

  it("reorders priorities and keeps ownership boundaries", async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const firstWallet = await destination(user.id);
    const secondWallet = await walletService.create(user.id, {
      name: "Bills",
      category: "BILLS",
    });

    const first = await ruleService.create(user.id, {
      name: "First",
      destinationType: "WALLET",
      walletId: firstWallet.id,
      method: "FIXED",
      fixedMinor: 100n,
      priority: 1,
    });
    const second = await ruleService.create(user.id, {
      name: "Second",
      destinationType: "WALLET",
      walletId: secondWallet.id,
      method: "FIXED",
      fixedMinor: 200n,
      priority: 2,
    });

    const reordered = await ruleService.reorder(user.id, [second.id, first.id]);
    expect(reordered.map((rule) => rule.id)).toEqual([second.id, first.id]);
    expect(reordered.map((rule) => rule.priority)).toEqual([1, 2]);

    await expect(ruleService.get(other.id, first.id)).rejects.toBeInstanceOf(NotFoundError);
  });
});
