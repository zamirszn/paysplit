import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { POST as tick } from "@/app/api/internal/tick/route";
import { resetEnvCache } from "@/server/config/env";
import { closeDb, getDb } from "@/server/db/client";
import { kycVerifications, splitExecutions, virtualAccounts } from "@/server/db/schema";
import { recordSalaryCredit } from "@/server/services/salary-credits";
import { createRuleService } from "@/server/services/rules";
import { createWalletService } from "@/server/services/wallets";
import { createTestUser } from "./helpers/auth";
import { resetAllTables } from "./helpers/db";

const db = getDb();
const CRON_SECRET = "test-cron-secret-0123456789";

function tickRequest(authorization?: string): Request {
  return new Request("http://localhost:3000/api/internal/tick", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

beforeEach(async () => {
  resetEnvCache();
  process.env.CRON_SECRET = CRON_SECRET;
  await resetAllTables();
});

afterAll(async () => {
  await closeDb();
});

describe("scheduler tick", () => {
  it("rejects missing or wrong scheduler credentials", async () => {
    expect((await tick(tickRequest())).status).toBe(401);
    expect((await tick(tickRequest("Bearer wrong-secret-000000000"))).status).toBe(401);
  });

  it("splits credits that were left unexecuted once rules become active", async () => {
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
    const [account] = await db
      .insert(virtualAccounts)
      .values({
        userId: user.id,
        provider: "hepaid",
        reference: `user_${user.id}`,
        providerRef: `va_${user.id}`,
        currency: "NGN",
        bankCode: "035",
        bankName: "Wema Bank",
        accountNumber: "8012345678",
        accountName: "PAYSPLIT / ADA",
        status: "active",
      })
      .returning();

    // Credit arrives before any rule exists: no execution.
    await db.transaction((tx) =>
      recordSalaryCredit(tx, {
        userId: user.id,
        virtualAccountId: account!.id,
        amountMinor: 10_000n,
        providerReference: `txn_${randomUUID()}`,
      }),
    );
    expect(await db.select().from(splitExecutions)).toHaveLength(0);

    const walletService = createWalletService({ db });
    const ruleService = createRuleService({ db });
    const wallet = await walletService.create(user.id, {
      name: "Savings",
      category: "SAVINGS",
    });
    const rule = await ruleService.create(user.id, {
      name: "Savings rule",
      destinationType: "WALLET",
      walletId: wallet.id,
      method: "FIXED",
      fixedMinor: 1_000n,
      priority: 1,
    });
    await ruleService.activate(user.id, rule.id);

    const response = await tick(tickRequest(`Bearer ${CRON_SECRET}`));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: { executed: number; submitted: number; reconciled: number };
    };
    expect(body.data.executed).toBe(1);

    expect(await db.select().from(splitExecutions)).toHaveLength(1);
    expect((await walletService.get(user.id, wallet.id)).balanceMinor).toBe("1000");
  });
});
