import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { closeDb, getDb } from "@/server/db/client";
import { ledgerAccounts, ledgerEntries, ledgerTransactions } from "@/server/db/schema";
import type { DbTransaction } from "@/server/db/types";
import {
  ensureSystemAccounts,
  getOrCreateSalaryAccount,
  getOrCreateWalletAccount,
  SYSTEM_ACCOUNT_TYPES,
} from "@/server/ledger/accounts";
import { getAccountBalance, listAccountBalances } from "@/server/ledger/balances";
import {
  LedgerConflictError,
  LedgerValidationError,
  postTransaction,
  postWithinTransaction,
  type PostTransactionInput,
} from "@/server/ledger/post";

import { resetLedgerTables } from "./helpers/db";

const db = getDb();

/** Drizzle wraps driver errors; match anywhere in the cause chain. */
function errorChain(error: unknown): string {
  const messages: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current && depth < 6; depth += 1) {
    if (current instanceof Error) messages.push(current.message);
    current = (current as { cause?: unknown }).cause;
  }
  return messages.join(" | ");
}

async function rejectsWith(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught, `expected rejection matching ${pattern}`).toBeDefined();
  expect(errorChain(caught)).toMatch(pattern);
}

async function accountsFixture() {
  const system = await ensureSystemAccounts(db);
  const salary = await getOrCreateSalaryAccount(db, randomUUID());
  const wallet = await getOrCreateWalletAccount(db, randomUUID());
  return { system, salary, wallet };
}

function salaryIn(
  system: Awaited<ReturnType<typeof ensureSystemAccounts>>,
  salaryId: string,
  amountMinor: bigint,
  key = `salary:${randomUUID()}`,
): PostTransactionInput {
  return {
    reference: key,
    kind: "SALARY_IN",
    idempotencyKey: key,
    entries: [
      { accountId: system.PROVIDER_FLOAT.id, direction: "D", amountMinor },
      { accountId: salaryId, direction: "C", amountMinor },
    ],
  };
}

async function countRows(table: "ledger_transactions" | "ledger_entries"): Promise<number> {
  const result =
    table === "ledger_transactions"
      ? await db.select().from(ledgerTransactions)
      : await db.select().from(ledgerEntries);
  return result.length;
}

beforeEach(async () => {
  await resetLedgerTables();
});

afterAll(async () => {
  await closeDb();
});

describe("ledger posting — balances", () => {
  it("posts a balanced salary credit and derives normal-side balances", async () => {
    const { system, salary } = await accountsFixture();

    const result = await postTransaction(db, salaryIn(system, salary.id, 60_000_000n, "salary:one"));

    expect(result.created).toBe(true);
    expect(result.entries).toHaveLength(2);

    const float = await getAccountBalance(db, system.PROVIDER_FLOAT.id);
    const salaryBalance = await getAccountBalance(db, salary.id);

    expect(float?.balanceMinor).toBe(60_000_000n);
    expect(salaryBalance?.balanceMinor).toBe(60_000_000n);
    // Salary is credit-normal: a credit balance is a negative net debit.
    expect(salaryBalance?.netDebitMinor).toBe(-60_000_000n);
    expect(await countRows("ledger_transactions")).toBe(1);
    expect(await countRows("ledger_entries")).toBe(2);
  });

  it("moves funds salary → wallet → salary without creating money", async () => {
    const { system, salary, wallet } = await accountsFixture();
    await postTransaction(db, salaryIn(system, salary.id, 10_000n, "salary:move"));

    await postTransaction(db, {
      reference: "wallet:out",
      kind: "WALLET_ALLOCATION",
      idempotencyKey: "wallet:out",
      entries: [
        { accountId: salary.id, direction: "D", amountMinor: 4_000n },
        { accountId: wallet.id, direction: "C", amountMinor: 4_000n },
      ],
    });

    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(6_000n);
    expect((await getAccountBalance(db, wallet.id))?.balanceMinor).toBe(4_000n);

    await postTransaction(db, {
      reference: "wallet:back",
      kind: "WALLET_TO_SALARY",
      idempotencyKey: "wallet:back",
      entries: [
        { accountId: wallet.id, direction: "D", amountMinor: 1_500n },
        { accountId: salary.id, direction: "C", amountMinor: 1_500n },
      ],
    });

    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(7_500n);
    expect((await getAccountBalance(db, wallet.id))?.balanceMinor).toBe(2_500n);

    const ledgerTotal = (await listAccountBalances(db))
      .filter((balance) => balance.type !== "FEES_REVENUE" && balance.type !== "PROVIDER_FEES")
      .map((balance) => balance.netDebitMinor)
      .reduce((sum, value) => sum + value, 0n);
    expect(ledgerTotal).toBe(0n);
  });

  it("restores balances with a reversing transaction", async () => {
    const { system, salary } = await accountsFixture();
    await postTransaction(db, salaryIn(system, salary.id, 5_000n, "salary:reverse"));

    await postTransaction(db, {
      reference: "salary:reverse:correction",
      kind: "ADJUSTMENT",
      idempotencyKey: "salary:reverse:correction",
      entries: [
        { accountId: salary.id, direction: "D", amountMinor: 5_000n },
        { accountId: system.PROVIDER_FLOAT.id, direction: "C", amountMinor: 5_000n },
      ],
    });

    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(0n);
    expect((await getAccountBalance(db, system.PROVIDER_FLOAT.id))?.balanceMinor).toBe(0n);
    // Two transactions, four immutable entries: history is preserved.
    expect(await countRows("ledger_transactions")).toBe(2);
    expect(await countRows("ledger_entries")).toBe(4);
  });

  it("derives fee and revenue balances on their normal sides", async () => {
    const { system, salary } = await accountsFixture();
    await postTransaction(db, salaryIn(system, salary.id, 1_000n, "fee:base"));

    await postTransaction(db, {
      reference: "fee:charge",
      kind: "FEE",
      idempotencyKey: "fee:charge",
      entries: [
        { accountId: salary.id, direction: "D", amountMinor: 100n },
        { accountId: system.FEES_REVENUE.id, direction: "C", amountMinor: 100n },
      ],
    });

    await postTransaction(db, {
      reference: "fee:provider",
      kind: "FEE",
      idempotencyKey: "fee:provider",
      entries: [
        { accountId: system.PROVIDER_FEES.id, direction: "D", amountMinor: 25n },
        { accountId: system.PROVIDER_FLOAT.id, direction: "C", amountMinor: 25n },
      ],
    });

    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(900n);
    expect((await getAccountBalance(db, system.PROVIDER_FLOAT.id))?.balanceMinor).toBe(975n);
    expect((await getAccountBalance(db, system.FEES_REVENUE.id))?.balanceMinor).toBe(100n);
    expect((await getAccountBalance(db, system.PROVIDER_FEES.id))?.balanceMinor).toBe(25n);
  });
});

describe("ledger — non-negative balance guard", () => {
  it("refuses a debit beyond the derived balance", async () => {
    const { system, salary, wallet } = await accountsFixture();
    await postTransaction(db, salaryIn(system, salary.id, 100n, "overdraft:base"));

    await rejectsWith(
      postTransaction(db, {
        reference: "overdraft:attempt",
        kind: "WALLET_ALLOCATION",
        idempotencyKey: "overdraft:attempt",
        entries: [
          { accountId: salary.id, direction: "D", amountMinor: 150n },
          { accountId: wallet.id, direction: "C", amountMinor: 150n },
        ],
      }),
      /would go negative/,
    );

    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(100n);
    expect((await getAccountBalance(db, wallet.id))?.balanceMinor).toBe(0n);
    expect(await countRows("ledger_transactions")).toBe(1);
  });

  it("allows exactly one of two concurrent overdrafts", async () => {
    const { system, salary, wallet } = await accountsFixture();
    await postTransaction(db, salaryIn(system, salary.id, 100n, "overdraft:race:base"));

    const results = await Promise.allSettled(
      ["a", "b"].map((suffix) =>
        postTransaction(db, {
          reference: `overdraft:race:${suffix}`,
          kind: "WALLET_ALLOCATION",
          idempotencyKey: `overdraft:race:${suffix}`,
          entries: [
            { accountId: salary.id, direction: "D", amountMinor: 60n },
            { accountId: wallet.id, direction: "C", amountMinor: 60n },
          ],
        }),
      ),
    );

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected?.status).toBe("rejected");
    if (rejected?.status === "rejected") {
      expect(errorChain(rejected.reason)).toMatch(/would go negative/);
    }

    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(40n);
    expect((await getAccountBalance(db, wallet.id))?.balanceMinor).toBe(60n);
  });

  it("serializes many valid concurrent debits without deadlock", async () => {
    const { system, salary, wallet } = await accountsFixture();
    await postTransaction(db, salaryIn(system, salary.id, 1_000n, "overdraft:valid:base"));

    await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        postTransaction(db, {
          reference: `overdraft:valid:${index}`,
          kind: "WALLET_ALLOCATION",
          idempotencyKey: `overdraft:valid:${index}`,
          entries: [
            { accountId: salary.id, direction: "D", amountMinor: 40n },
            { accountId: wallet.id, direction: "C", amountMinor: 40n },
          ],
        }),
      ),
    );

    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(200n);
    expect((await getAccountBalance(db, wallet.id))?.balanceMinor).toBe(800n);
  });
});

describe("ledger posting — idempotency", () => {
  it("replays the same idempotency key without writing duplicates", async () => {
    const { system, salary } = await accountsFixture();
    const input = salaryIn(system, salary.id, 12_345n, "salary:replay");

    const first = await postTransaction(db, input);
    const second = await postTransaction(db, input);

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.transactionId).toBe(first.transactionId);
    expect(await countRows("ledger_transactions")).toBe(1);
    expect(await countRows("ledger_entries")).toBe(2);
    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(12_345n);
  });

  it("rejects reuse of a key for a different posting", async () => {
    const { system, salary } = await accountsFixture();
    await postTransaction(db, salaryIn(system, salary.id, 1_000n, "salary:conflict"));

    await expect(
      postTransaction(db, salaryIn(system, salary.id, 2_000n, "salary:conflict")),
    ).rejects.toBeInstanceOf(LedgerConflictError);

    expect(await countRows("ledger_transactions")).toBe(1);
    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(1_000n);
  });

  it("rejects a replay with a changed description", async () => {
    const { system, salary } = await accountsFixture();
    const input = { ...salaryIn(system, salary.id, 1_000n, "salary:description"), description: "first" };
    await postTransaction(db, input);

    await expect(
      postTransaction(db, { ...input, description: "second" }),
    ).rejects.toBeInstanceOf(LedgerConflictError);
  });

  it("rejects the same reference under a different idempotency key", async () => {
    const { system, salary } = await accountsFixture();
    const first = { ...salaryIn(system, salary.id, 1_000n, "salary:ref-a"), reference: "shared-reference" };
    await postTransaction(db, first);

    await expect(
      postTransaction(db, { ...first, idempotencyKey: "salary:ref-b" }),
    ).rejects.toBeInstanceOf(LedgerConflictError);

    expect(await countRows("ledger_transactions")).toBe(1);
    expect(await countRows("ledger_entries")).toBe(2);
  });

  it("keeps the caller's transaction usable after a reference collision", async () => {
    const { system, salary } = await accountsFixture();
    await postTransaction(db, {
      ...salaryIn(system, salary.id, 1_000n, "salary:savepoint"),
      reference: "savepoint-reference",
    });

    await db.transaction(async (tx) => {
      await expect(
        postWithinTransaction(tx, {
          reference: "savepoint-reference",
          kind: "ADJUSTMENT",
          idempotencyKey: "salary:savepoint:other",
          entries: [
            { accountId: system.PROVIDER_FLOAT.id, direction: "D", amountMinor: 1n },
            { accountId: salary.id, direction: "C", amountMinor: 1n },
          ],
        }),
      ).rejects.toBeInstanceOf(LedgerConflictError);

      // The savepoint rolled back the failed insert; the outer tx is alive.
      const result = await tx.execute<{ ok: number }>(sql`SELECT 1 AS ok`);
      expect(result.rows[0]?.ok).toBe(1);
    });

    expect(await countRows("ledger_transactions")).toBe(1);
  });

  it("returns the same transaction to all concurrent callers with one key", async () => {
    const { system, salary } = await accountsFixture();
    const input = salaryIn(system, salary.id, 7_777n, "salary:concurrent-key");

    const results = await Promise.all(
      Array.from({ length: 20 }, () => postTransaction(db, input)),
    );

    const ids = new Set(results.map((result) => result.transactionId));
    expect(ids.size).toBe(1);
    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect(await countRows("ledger_transactions")).toBe(1);
    expect(await countRows("ledger_entries")).toBe(2);
    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(7_777n);
  });

  it("posts independent concurrent transactions and sums every entry", async () => {
    const { system, salary } = await accountsFixture();

    await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        postTransaction(
          db,
          salaryIn(system, salary.id, BigInt(1_000 + index), `salary:independent:${index}`),
        ),
      ),
    );

    // 1000+1001+…+1019
    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(20_190n);
    expect(await countRows("ledger_transactions")).toBe(20);
    expect(await countRows("ledger_entries")).toBe(40);
  });

  it("rolls the posting back when the caller's business transaction fails", async () => {
    const { system, salary } = await accountsFixture();

    await expect(
      db.transaction(async (tx) => {
        await postWithinTransaction(tx, salaryIn(system, salary.id, 9_000n, "salary:rollback"));
        throw new Error("business rule failed");
      }),
    ).rejects.toThrow("business rule failed");

    expect(await countRows("ledger_transactions")).toBe(0);
    expect(await countRows("ledger_entries")).toBe(0);
  });
});

describe("ledger posting — service validation", () => {
  it("rejects unbalanced, single-line, zero and non-bigint postings", async () => {
    const { system, salary } = await accountsFixture();

    await expect(
      postTransaction(db, {
        reference: "bad:unbalanced",
        kind: "ADJUSTMENT",
        idempotencyKey: "bad:unbalanced",
        entries: [
          { accountId: system.PROVIDER_FLOAT.id, direction: "D", amountMinor: 100n },
          { accountId: salary.id, direction: "C", amountMinor: 99n },
        ],
      }),
    ).rejects.toBeInstanceOf(LedgerValidationError);

    await expect(
      postTransaction(db, {
        reference: "bad:single",
        kind: "ADJUSTMENT",
        idempotencyKey: "bad:single",
        entries: [{ accountId: salary.id, direction: "C", amountMinor: 100n }],
      }),
    ).rejects.toBeInstanceOf(LedgerValidationError);

    await expect(
      postTransaction(db, {
        reference: "bad:zero",
        kind: "ADJUSTMENT",
        idempotencyKey: "bad:zero",
        entries: [
          { accountId: system.PROVIDER_FLOAT.id, direction: "D", amountMinor: 0n },
          { accountId: salary.id, direction: "C", amountMinor: 0n },
        ],
      }),
    ).rejects.toBeInstanceOf(LedgerValidationError);

    await expect(
      postTransaction(db, {
        reference: "bad:number",
        kind: "ADJUSTMENT",
        idempotencyKey: "bad:number",
        entries: [
          { accountId: system.PROVIDER_FLOAT.id, direction: "D", amountMinor: 100 as never },
          { accountId: salary.id, direction: "C", amountMinor: 100 as never },
        ],
      }),
    ).rejects.toBeInstanceOf(LedgerValidationError);

    expect(await countRows("ledger_transactions")).toBe(0);
  });
});

describe("ledger database guards (bypassing the service)", () => {
  async function rawHeader(tx: DbTransaction, amount: bigint) {
    const transactionId = randomUUID();
    await tx.execute(sql`
      INSERT INTO ledger_transactions (id, reference, kind, idempotency_key)
      VALUES (${transactionId}::uuid, ${`raw:${transactionId}`}, 'ADJUSTMENT', ${`raw:${transactionId}`})
    `);
    return { transactionId, amount };
  }

  it("commits nothing when a raw transaction is unbalanced", async () => {
    const { system, salary } = await accountsFixture();

    await rejectsWith(
      db.transaction(async (tx) => {
        const { transactionId } = await rawHeader(tx, 100n);
        await tx.execute(sql`
          INSERT INTO ledger_entries (transaction_id, account_id, direction, amount_minor, currency)
          VALUES (${transactionId}::uuid, ${system.PROVIDER_FLOAT.id}::uuid, 'D', 100, 'NGN')
        `);
        await tx.execute(sql`
          INSERT INTO ledger_entries (transaction_id, account_id, direction, amount_minor, currency)
          VALUES (${transactionId}::uuid, ${salary.id}::uuid, 'C', 99, 'NGN')
        `);
      }),
      /unbalanced/,
    );

    expect(await countRows("ledger_transactions")).toBe(0);
    expect(await countRows("ledger_entries")).toBe(0);
  });

  it("rejects a one-sided transaction at commit", async () => {
    const { salary } = await accountsFixture();

    await rejectsWith(
      db.transaction(async (tx) => {
        const { transactionId } = await rawHeader(tx, 100n);
        await tx.execute(sql`
          INSERT INTO ledger_entries (transaction_id, account_id, direction, amount_minor, currency)
          VALUES (${transactionId}::uuid, ${salary.id}::uuid, 'C', 100, 'NGN')
        `);
      }),
      /at least two entries/,
    );

    expect(await countRows("ledger_transactions")).toBe(0);
  });

  it("rejects entries whose currency differs from the account", async () => {
    const { system, salary } = await accountsFixture();

    await rejectsWith(
      db.transaction(async (tx) => {
        const { transactionId } = await rawHeader(tx, 100n);
        await tx.execute(sql`
          INSERT INTO ledger_entries (transaction_id, account_id, direction, amount_minor, currency)
          VALUES (${transactionId}::uuid, ${system.PROVIDER_FLOAT.id}::uuid, 'D', 100, 'USD')
        `);
        await tx.execute(sql`
          INSERT INTO ledger_entries (transaction_id, account_id, direction, amount_minor, currency)
          VALUES (${transactionId}::uuid, ${salary.id}::uuid, 'C', 100, 'USD')
        `);
      }),
      /does not match account currency/,
    );

    expect(await countRows("ledger_entries")).toBe(0);
  });

  it("rejects a transaction header with no entries at commit", async () => {
    await rejectsWith(
      db.transaction(async (tx) => {
        await rawHeader(tx, 100n);
      }),
      /at least two entries/,
    );

    expect(await countRows("ledger_transactions")).toBe(0);
    expect(await countRows("ledger_entries")).toBe(0);
  });

  it("rejects mutation of account reference fields and account deletion", async () => {
    const { salary } = await accountsFixture();

    await rejectsWith(
      db.execute(sql`UPDATE ledger_accounts SET currency = 'USD' WHERE id = ${salary.id}::uuid`),
      /immutable/,
    );

    await rejectsWith(
      db.execute(sql`UPDATE ledger_accounts SET owner_user_id = ${randomUUID()}::uuid WHERE id = ${salary.id}::uuid`),
      /immutable/,
    );

    await rejectsWith(
      db.execute(sql`DELETE FROM ledger_accounts WHERE id = ${salary.id}::uuid`),
      /cannot be deleted/,
    );

    const [row] = await db
      .select()
      .from(ledgerAccounts)
      .where(sql`id = ${salary.id}::uuid`);
    expect(row?.currency).toBe("NGN");
  });

  it("blocks UPDATE and DELETE on entries and transactions", async () => {
    const { system, salary } = await accountsFixture();
    const posted = await postTransaction(db, salaryIn(system, salary.id, 500n, "immutable"));

    await rejectsWith(
      db.execute(sql`UPDATE ledger_entries SET amount_minor = 1 WHERE transaction_id = ${posted.transactionId}::uuid`),
      /append-only/,
    );

    await rejectsWith(
      db.execute(sql`DELETE FROM ledger_entries WHERE transaction_id = ${posted.transactionId}::uuid`),
      /append-only/,
    );

    await rejectsWith(
      db.execute(sql`UPDATE ledger_transactions SET description = 'tampered' WHERE id = ${posted.transactionId}::uuid`),
      /append-only/,
    );

    await rejectsWith(
      db.execute(sql`DELETE FROM ledger_transactions WHERE id = ${posted.transactionId}::uuid`),
      /append-only/,
    );

    expect(await countRows("ledger_entries")).toBe(2);
    expect((await getAccountBalance(db, salary.id))?.balanceMinor).toBe(500n);
  });
});

describe("ledger derived balances", () => {
  it("matches an independent expectation after many random postings", async () => {
    const { system, salary, wallet } = await accountsFixture();

    const accounts = {
      float: system.PROVIDER_FLOAT.id,
      payout: system.PAYOUT_IN_FLIGHT.id,
      salary: salary.id,
      wallet: wallet.id,
    };
    const normalSide: Record<string, "D" | "C"> = {
      [accounts.float]: "D",
      [accounts.payout]: "C",
      [accounts.salary]: "C",
      [accounts.wallet]: "C",
    };
    const expected = new Map<string, bigint>(Object.values(accounts).map((id) => [id, 0n]));

    // Deterministic PRNG so a failure is reproducible.
    let state = 0x1234_5678;
    const next = (max: number) => {
      state = (state * 1_664_525 + 1_013_904_223) >>> 0;
      return state % max;
    };
    const balanceOf = (id: string) => {
      const value = expected.get(id) ?? 0n;
      return value;
    };
    const apply = (debit: string, credit: string, amount: bigint) => {
      for (const [account, direction] of [
        [debit, "D"],
        [credit, "C"],
      ] as const) {
        const signed = normalSide[account] === direction ? amount : -amount;
        expected.set(account, balanceOf(account) + signed);
      }
    };

    let posted = 0;
    const kinds = new Set<string>();
    for (let index = 0; index < 120; index += 1) {
      const amount = BigInt(next(50_000) + 1);
      const movement = next(5);

      if (movement === 0) {
        await postTransaction(db, salaryIn(system, salary.id, amount, `rand:salary:${index}`));
        apply(accounts.float, accounts.salary, amount);
        posted += 1;
        kinds.add("SALARY_IN");
      } else if (movement === 1 && balanceOf(accounts.salary) >= amount) {
        await postTransaction(db, {
          reference: `rand:wallet:${index}`,
          kind: "WALLET_ALLOCATION",
          idempotencyKey: `rand:wallet:${index}`,
          entries: [
            { accountId: accounts.salary, direction: "D", amountMinor: amount },
            { accountId: accounts.wallet, direction: "C", amountMinor: amount },
          ],
        });
        apply(accounts.salary, accounts.wallet, amount);
        posted += 1;
        kinds.add("WALLET_ALLOCATION");
      } else if (movement === 2 && balanceOf(accounts.wallet) >= amount) {
        await postTransaction(db, {
          reference: `rand:back:${index}`,
          kind: "WALLET_TO_SALARY",
          idempotencyKey: `rand:back:${index}`,
          entries: [
            { accountId: accounts.wallet, direction: "D", amountMinor: amount },
            { accountId: accounts.salary, direction: "C", amountMinor: amount },
          ],
        });
        apply(accounts.wallet, accounts.salary, amount);
        posted += 1;
        kinds.add("WALLET_TO_SALARY");
      } else if (movement === 3 && balanceOf(accounts.salary) >= amount) {
        await postTransaction(db, {
          reference: `rand:hold:${index}`,
          kind: "TRANSFER_HOLD",
          idempotencyKey: `rand:hold:${index}`,
          entries: [
            { accountId: accounts.salary, direction: "D", amountMinor: amount },
            { accountId: accounts.payout, direction: "C", amountMinor: amount },
          ],
        });
        apply(accounts.salary, accounts.payout, amount);
        posted += 1;
        kinds.add("TRANSFER_HOLD");
      } else if (movement === 4 && balanceOf(accounts.payout) >= amount) {
        await postTransaction(db, {
          reference: `rand:settle:${index}`,
          kind: "TRANSFER_SETTLE",
          idempotencyKey: `rand:settle:${index}`,
          entries: [
            { accountId: accounts.payout, direction: "D", amountMinor: amount },
            { accountId: accounts.float, direction: "C", amountMinor: amount },
          ],
        });
        apply(accounts.payout, accounts.float, amount);
        posted += 1;
        kinds.add("TRANSFER_SETTLE");
      }
    }

    // The random walk must genuinely exercise every movement and every balance
    // sign, not silently skip branches and still increment a counter.
    expect(posted).toBeGreaterThan(0);
    expect(kinds.size).toBe(5);
    expect(await countRows("ledger_transactions")).toBe(posted);

    const balances = await listAccountBalances(db);
    const actual = new Map(balances.map((balance) => [balance.accountId, balance.balanceMinor]));

    for (const [accountId, value] of expected) {
      expect(actual.get(accountId), accountId).toBe(value);
    }

    // Everything still balances across the whole ledger.
    const netDebitTotal = balances.reduce((sum, balance) => sum + balance.netDebitMinor, 0n);
    expect(netDebitTotal).toBe(0n);
  });
});

describe("system account provisioning", () => {
  it("is idempotent and safe under concurrency", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, () => ensureSystemAccounts(db)),
    );

    for (const type of SYSTEM_ACCOUNT_TYPES) {
      const ids = new Set(results.map((accounts) => accounts[type].id));
      expect(ids.size, type).toBe(1);
    }

    const rows = await db
      .select()
      .from(ledgerAccounts)
      .where(sql`owner_user_id IS NULL AND wallet_id IS NULL`);
    expect(rows).toHaveLength(SYSTEM_ACCOUNT_TYPES.length);
  });
});
