import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { closeDb, getDb } from "@/server/db/client";
import { auditLogs, kycVerifications } from "@/server/db/schema";
import { encryptSecret } from "@/server/security/crypto";
import {
  createSalaryAccountService,
  type SalaryAccountService,
} from "@/server/services/salary-accounts";
import {
  EmailVerificationRequiredError,
  KycFlowError,
  KycRequiredError,
  ProviderUnavailableError,
} from "@/server/services/errors";
import {
  type CreateVirtualAccountInput,
  type PaymentProvider,
  type ProviderVirtualAccount,
  PaymentRejectedError,
} from "@/server/ports/payment";

import { createTestUser, TEST_ENCRYPTION_KEY } from "./helpers/auth";
import { resetAllTables } from "./helpers/db";

const db = getDb();
const RAW_BVN = "22222222222";

interface FakePayment extends PaymentProvider {
  createCalls: CreateVirtualAccountInput[];
  getCalls: string[];
}

function fakePayment(
  options: {
    create?: (input: CreateVirtualAccountInput) => ProviderVirtualAccount;
    get?: (reference: string) => ProviderVirtualAccount;
  } = {},
): FakePayment {
  const createCalls: CreateVirtualAccountInput[] = [];
  const getCalls: string[] = [];
  return {
    createCalls,
    getCalls,
    async createVirtualAccount(input) {
      createCalls.push(input);
      return (
        options.create?.(input) ?? {
          providerRef: "va_1",
          reference: input.reference,
          status: "ACTIVE",
          currency: "NGN",
          bankCode: "035",
          bankName: "Wema Bank",
          accountNumber: "8012345678",
          accountName: "PAYSPLIT / ADA LOVELACE",
        }
      );
    },
    async getVirtualAccount(reference) {
      getCalls.push(reference);
      return (
        options.get?.(reference) ?? {
          providerRef: "va_1",
          reference,
          status: "ACTIVE",
          currency: "NGN",
          bankCode: "035",
          bankName: "Wema Bank",
          accountNumber: "8012345678",
          accountName: "PAYSPLIT / ADA LOVELACE",
        }
      );
    },
    async listBanks() {
      return [{ code: "035", name: "Wema Bank" }];
    },
    async resolveBankAccount(input) {
      return {
        bankCode: input.bankCode,
        bankName: "Wema Bank",
        accountNumber: input.accountNumber,
        accountName: "CHUKWU EMEKA JOHN",
      };
    },
    async transfer() {
      throw new Error("not used");
    },
    async getTransfer() {
      throw new Error("not used");
    },
  };
}

function serviceWith(provider: PaymentProvider): SalaryAccountService {
  return createSalaryAccountService({
    db,
    provider,
    encryptionKey: TEST_ENCRYPTION_KEY,
    pollAttempts: 2,
    pollDelayMs: 0,
  });
}

async function approvedUser() {
  const user = await createTestUser();
  await db.insert(kycVerifications).values({
    userId: user.id,
    idType: "BVN",
    idHash: "hash",
    idLast4: "2222",
    idEnc: encryptSecret(RAW_BVN, TEST_ENCRYPTION_KEY),
    status: "APPROVED",
    identityStatus: "PASSED",
    livenessStatus: "PASSED",
  });
  return user;
}

beforeEach(async () => {
  await resetAllTables();
});

afterAll(async () => {
  await closeDb();
});

describe("salary account provisioning", () => {
  it("reserves an account with the decrypted identity, then clears the ciphertext", async () => {
    const user = await approvedUser();
    const provider = fakePayment();
    const service = serviceWith(provider);

    const view = await service.provision(user.id);

    expect(view.account).toMatchObject({
      status: "active",
      bankCode: "035",
      bankName: "Wema Bank",
      accountNumber: "8012345678",
    });
    expect(view.balanceMinor).toBe("0");

    expect(provider.createCalls).toHaveLength(1);
    expect(provider.createCalls[0]).toMatchObject({
      reference: `user_${user.id}`,
      identity: { type: "BVN", number: RAW_BVN },
      currency: "NGN",
    });

    const [kyc] = await db
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, user.id));
    expect(kyc?.idEnc).toBeNull();

    const audit = await db.select().from(auditLogs);
    expect(audit.some((row) => row.action === "salary_account.provisioned")).toBe(true);
  });

  it("is idempotent once active", async () => {
    const user = await approvedUser();
    const provider = fakePayment();
    const service = serviceWith(provider);

    await service.provision(user.id);
    const again = await service.provision(user.id);

    expect(again.account?.status).toBe("active");
    expect(provider.createCalls).toHaveLength(1);
  });

  it("polls a pending reservation until it becomes active", async () => {
    const user = await approvedUser();
    const provider = fakePayment({
      create: (input) => ({
        providerRef: "va_pending",
        reference: input.reference,
        status: "PENDING",
        currency: "NGN",
      }),
    });
    const service = serviceWith(provider);

    const view = await service.provision(user.id);

    expect(view.account?.status).toBe("active");
    expect(provider.getCalls.length).toBeGreaterThan(0);
  });

  it("requires verified email and approved KYC", async () => {
    const unverified = await createTestUser({ emailVerified: false });
    await expect(serviceWith(fakePayment()).provision(unverified.id)).rejects.toBeInstanceOf(
      EmailVerificationRequiredError,
    );

    const user = await createTestUser();
    await expect(serviceWith(fakePayment()).provision(user.id)).rejects.toBeInstanceOf(
      KycRequiredError,
    );
  });

  it("refuses to provision when the identifier is no longer available", async () => {
    const user = await createTestUser();
    await db.insert(kycVerifications).values({
      userId: user.id,
      idType: "BVN",
      status: "APPROVED",
      identityStatus: "PASSED",
      livenessStatus: "PASSED",
      idEnc: null,
    });

    await expect(serviceWith(fakePayment()).provision(user.id)).rejects.toBeInstanceOf(
      KycFlowError,
    );
  });

  it("surfaces a definitive provider rejection and audits it", async () => {
    const user = await approvedUser();
    const provider = fakePayment({
      create: () => {
        throw new PaymentRejectedError("gateway_refused", "no gateway");
      },
    });

    await expect(serviceWith(provider).provision(user.id)).rejects.toBeInstanceOf(
      ProviderUnavailableError,
    );

    const audit = await db.select().from(auditLogs);
    expect(audit.some((row) => row.action === "salary_account.provision_failed")).toBe(true);
  });

  it("reports the derived salary balance", async () => {
    const user = await approvedUser();
    const view = await serviceWith(fakePayment()).getSalaryAccount(user.id);
    expect(view.account).toBeNull();
    expect(view.balanceMinor).toBe("0");
  });
});
