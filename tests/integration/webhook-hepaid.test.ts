import { createHmac, randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { POST as hePaidWebhook } from "@/app/api/webhooks/hepaid/route";
import { closeDb, getDb } from "@/server/db/client";
import {
  auditLogs,
  ledgerTransactions,
  providerEvents,
  salaryCredits,
  virtualAccounts,
} from "@/server/db/schema";
import { getOrCreateSalaryAccount } from "@/server/ledger/accounts";
import { getAccountBalance } from "@/server/ledger/balances";
import { resetEnvCache } from "@/server/config/env";
import { createTestUser } from "./helpers/auth";
import { resetAllTables } from "./helpers/db";

const SECRET = "whsec_test_example";
process.env.HEPAID_WEBHOOK_SECRET = SECRET;

const db = getDb();

function sign(body: string, timestamp = Math.floor(Date.now() / 1000)): string {
  const digest = createHmac("sha256", SECRET).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

function creditedPayload(input: {
  eventId?: string;
  transactionId?: string;
  providerRef: string;
  reference: string;
  amount?: number;
  amountPaid?: number;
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
        status: "Succeeded",
        amount: input.amount ?? 2_300_000,
        amountPaid: input.amountPaid ?? input.amount ?? 2_300_000,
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

async function send(payload: unknown, options: { signature?: string } = {}) {
  const raw = JSON.stringify(payload);
  return hePaidWebhook(
    new Request("http://localhost:3000/api/webhooks/hepaid", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "hepaid-signature": options.signature ?? sign(raw),
      },
      body: raw,
    }),
  );
}

async function seedAccount(label = "1") {
  const user = await createTestUser();
  const providerRef = `va_${label}_${randomUUID()}`;
  const reference = `user_${randomUUID()}`;
  const [account] = await db
    .insert(virtualAccounts)
    .values({
      userId: user.id,
      provider: "hepaid",
      reference,
      providerRef,
      currency: "NGN",
      bankCode: "035",
      bankName: "Wema Bank",
      accountNumber: "8012345678",
      accountName: "PAYSPLIT / ADA LOVELACE",
      status: "active",
    })
    .returning();
  if (!account) throw new Error("failed to seed virtual account");
  return { user, account };
}

beforeEach(async () => {
  resetEnvCache();
  process.env.HEPAID_WEBHOOK_SECRET = SECRET;
  await resetAllTables();
});

afterAll(async () => {
  await closeDb();
});

describe("HePaid webhook", () => {
  it("credits the salary ledger once from a signed pay-in", async () => {
    const { user, account } = await seedAccount();
    const payload = creditedPayload({
      providerRef: account.providerRef,
      reference: account.reference,
    });

    const response = await send(payload);
    expect(response.status).toBe(200);

    const [credit] = await db.select().from(salaryCredits);
    expect(credit).toBeDefined();
    expect(credit?.amountMinor).toBe(2_300_000n);
    expect(credit?.userId).toBe(user.id);
    expect(credit?.ledgerTxId).not.toBeNull();

    const salary = await getOrCreateSalaryAccount(db, user.id);
    const balance = await getAccountBalance(db, salary.id);
    expect(balance?.balanceMinor).toBe(2_300_000n);

    const postings = await db
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.kind, "SALARY_IN"));
    expect(postings).toHaveLength(1);

    const audit = await db.select().from(auditLogs);
    expect(audit.some((row) => row.action === "salary.credit.confirmed")).toBe(true);
  });

  it("uses the amount actually paid when it differs", async () => {
    const { account } = await seedAccount();
    const response = await send(
      creditedPayload({
        providerRef: account.providerRef,
        reference: account.reference,
        amount: 2_300_000,
        amountPaid: 2_000_000,
      }),
    );
    expect(response.status).toBe(200);
    const [credit] = await db.select().from(salaryCredits);
    expect(credit?.amountMinor).toBe(2_000_000n);
  });

  it("deduplicates a redelivered event", async () => {
    const { account } = await seedAccount();
    const payload = creditedPayload({
      providerRef: account.providerRef,
      reference: account.reference,
    });

    expect((await send(payload)).status).toBe(200);
    const second = await send(payload);
    expect(second.status).toBe(200);
    const body = (await second.json()) as { data: { duplicate: boolean } };
    expect(body.data.duplicate).toBe(true);

    expect(await db.select().from(salaryCredits)).toHaveLength(1);
    expect(await db.select().from(providerEvents)).toHaveLength(1);
  });

  it("handles concurrent duplicate deliveries without double-crediting", async () => {
    const { account } = await seedAccount();
    const payload = creditedPayload({
      providerRef: account.providerRef,
      reference: account.reference,
    });

    const responses = await Promise.all([send(payload), send(payload), send(payload), send(payload)]);
    expect(responses.every((response) => response.status === 200)).toBe(true);

    expect(await db.select().from(salaryCredits)).toHaveLength(1);
    expect(
      await db.select().from(ledgerTransactions).where(eq(ledgerTransactions.kind, "SALARY_IN")),
    ).toHaveLength(1);
  });

  it("rejects an invalid signature without persisting the event", async () => {
    const { account } = await seedAccount();
    const payload = creditedPayload({
      providerRef: account.providerRef,
      reference: account.reference,
    });

    const response = await send(payload, { signature: "t=1,v1=" + "0".repeat(64) });
    expect(response.status).toBe(401);
    expect(await db.select().from(providerEvents)).toHaveLength(0);
    expect(await db.select().from(salaryCredits)).toHaveLength(0);
  });

  it("acknowledges and ignores unknown event types", async () => {
    const response = await send({
      id: `evt_${randomUUID()}`,
      type: "wallet.funded",
      data: { anything: true },
    });
    expect(response.status).toBe(200);

    const [event] = await db.select().from(providerEvents);
    expect(event?.eventType).toBe("wallet.funded");
    expect(event?.processedAt).not.toBeNull();
    expect(await db.select().from(salaryCredits)).toHaveLength(0);
  });

  it("keeps a non-final credited event unprocessed for retry instead of dropping it", async () => {
    const { account } = await seedAccount();
    const payload = creditedPayload({
      providerRef: account.providerRef,
      reference: account.reference,
    });
    payload.data.transaction.status = "Pending";

    const response = await send(payload);
    expect(response.status).toBe(500);
    expect(await db.select().from(salaryCredits)).toHaveLength(0);

    const [event] = await db.select().from(providerEvents);
    expect(event?.processedAt).toBeNull();
    expect(event?.processingError).toContain("not final");
  });

  it("rejects webhook money outside the safe integer range", async () => {
    const { account } = await seedAccount();
    const payload = creditedPayload({
      providerRef: account.providerRef,
      reference: account.reference,
    });
    payload.data.transaction.amount = 9_007_199_254_740_993;

    const response = await send(payload);
    expect(response.status).toBe(500);
    expect(await db.select().from(salaryCredits)).toHaveLength(0);
  });

  it("retries an event whose first processing attempt failed", async () => {
    const eventId = `evt_${randomUUID()}`;
    const providerRef = `va_late_${randomUUID()}`;
    const payload = creditedPayload({
      eventId,
      providerRef,
      reference: `user_${randomUUID()}`,
    });

    const first = await send(payload);
    expect(first.status).toBe(500);

    const [failed] = await db.select().from(providerEvents);
    expect(failed?.processedAt).toBeNull();
    expect(failed?.processingError).toBeTruthy();

    const user = await createTestUser();
    await db.insert(virtualAccounts).values({
      userId: user.id,
      provider: "hepaid",
      reference: payload.data.virtualAccount.reference,
      providerRef,
      currency: "NGN",
      bankCode: "035",
      bankName: "Wema Bank",
      accountNumber: "8012345678",
      accountName: "PAYSPLIT / ADA LOVELACE",
      status: "active",
    });

    const second = await send(payload);
    expect(second.status).toBe(200);

    const [processed] = await db
      .select()
      .from(providerEvents)
      .where(eq(providerEvents.providerEventId, eventId));
    expect(processed?.processedAt).not.toBeNull();
    expect(processed?.processingError).toBeNull();
    expect(await db.select().from(salaryCredits)).toHaveLength(1);
  });
});
