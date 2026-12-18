import "server-only";

import { eq, sql } from "drizzle-orm";

import { assertCurrency, DEFAULT_CURRENCY, type Currency } from "@/core/money";
import {
  ledgerEntries,
  ledgerTransactions,
  type LedgerEntryDirection,
  type LedgerTransactionKind,
} from "@/server/db/schema";
import type { AppDb, DbTransaction, DbExecutor } from "@/server/db/types";
import { isUniqueViolation } from "@/server/db/types";

export class LedgerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class LedgerValidationError extends LedgerError {}

export class LedgerConflictError extends LedgerError {}

export interface PostingEntryInput {
  accountId: string;
  direction: LedgerEntryDirection;
  amountMinor: bigint;
}

export interface PostTransactionInput {
  /** Human/domain reference, unique across the ledger. */
  reference: string;
  kind: LedgerTransactionKind;
  /**
   * Deterministic idempotency key (e.g. `${executionId}:${ruleId}`). Replays
   * with the same key must carry the same posting; mismatches are rejected.
   */
  idempotencyKey: string;
  description?: string;
  executionId?: string;
  transferId?: string;
  currency?: Currency;
  entries: readonly PostingEntryInput[];
}

export interface PostedEntry {
  accountId: string;
  direction: LedgerEntryDirection;
  amountMinor: bigint;
  currency: Currency;
}

export interface PostTransactionResult {
  transactionId: string;
  reference: string;
  /** false when this call replayed an existing idempotent posting. */
  created: boolean;
  entries: PostedEntry[];
}

const MAX_KEY_LENGTH = 200;

function assertKey(value: string, label: string): string {
  if (typeof value !== "string") throw new LedgerValidationError(`${label} must be a string`);
  const trimmed = value.trim();
  if (trimmed.length === 0) throw new LedgerValidationError(`${label} is required`);
  if (trimmed.length > MAX_KEY_LENGTH) {
    throw new LedgerValidationError(`${label} must be at most ${MAX_KEY_LENGTH} characters`);
  }
  return trimmed;
}

function normaliseEntries(
  entries: readonly PostingEntryInput[],
  currency: Currency,
): PostedEntry[] {
  if (!Array.isArray(entries) || entries.length < 2) {
    throw new LedgerValidationError("a ledger transaction needs at least two entries");
  }

  let debits = 0n;
  let credits = 0n;

  const normalised = entries.map((entry) => {
    if (entry.direction !== "D" && entry.direction !== "C") {
      throw new LedgerValidationError("entry direction must be D or C");
    }
    if (typeof entry.amountMinor !== "bigint") {
      throw new LedgerValidationError("entry amount must be a bigint of minor units");
    }
    if (entry.amountMinor <= 0n) {
      throw new LedgerValidationError("entry amount must be positive");
    }
    if (typeof entry.accountId !== "string" || entry.accountId.length === 0) {
      throw new LedgerValidationError("entry accountId is required");
    }
    if (entry.direction === "D") debits += entry.amountMinor;
    else credits += entry.amountMinor;

    return {
      accountId: entry.accountId,
      direction: entry.direction,
      amountMinor: entry.amountMinor,
      currency,
    } satisfies PostedEntry;
  });

  if (debits !== credits) {
    throw new LedgerValidationError(
      `unbalanced posting: debits ${debits.toString()} <> credits ${credits.toString()}`,
    );
  }
  if (debits === 0n) {
    throw new LedgerValidationError("a ledger transaction must move a positive amount");
  }

  return normalised;
}

function entrySignature(entry: { accountId: string; direction: string; amountMinor: bigint; currency: string }): string {
  return `${entry.accountId}|${entry.direction}|${entry.amountMinor.toString()}|${entry.currency}`;
}

function samePosting(
  existing: readonly PostedEntry[],
  requested: readonly PostedEntry[],
): boolean {
  if (existing.length !== requested.length) return false;
  const existingKeys = existing.map(entrySignature).sort();
  const requestedKeys = requested.map(entrySignature).sort();
  return existingKeys.every((key, index) => key === requestedKeys[index]);
}

async function findExisting(
  executor: DbExecutor,
  idempotencyKey: string,
): Promise<typeof ledgerTransactions.$inferSelect | undefined> {
  const [existing] = await executor
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.idempotencyKey, idempotencyKey))
    .limit(1);
  return existing;
}

/**
 * Lock every account touched by the posting in a globally consistent (uuid)
 * order. Concurrent postings therefore serialize per account instead of
 * racing the derived balance, and ordered acquisition cannot deadlock.
 * The lock is held until the caller's transaction commits, which is what makes
 * the deferred non-negative balance trigger race-safe for application writes.
 */
async function lockAccounts(tx: DbTransaction, accountIds: readonly string[]): Promise<void> {
  const ordered = [...new Set(accountIds)].sort();
  for (const accountId of ordered) {
    await tx.execute(sql`SELECT 1 FROM ledger_accounts WHERE id = ${accountId}::uuid FOR UPDATE`);
  }
}

/**
 * Pre-lock every account a caller will touch, in the same global uuid order as
 * postWithinTransaction. Callers that must read a balance before posting use
 * this to make the read-then-post sequence race-free and deadlock-free.
 */
export async function lockLedgerAccounts(
  tx: DbTransaction,
  accountIds: readonly string[],
): Promise<void> {
  await lockAccounts(tx, accountIds);
}

/**
 * Resolve a posting that lost a unique race. If our idempotency key owns an
 * existing transaction, verify it is the same posting and return it as a
 * replay. Returns null when the conflict belongs to a different key (i.e. the
 * reference is already used by another posting).
 */
async function replayIfExists(
  tx: DbTransaction,
  idempotencyKey: string,
  input: PostTransactionInput,
  reference: string,
  entries: readonly PostedEntry[],
): Promise<PostTransactionResult | null> {
  const existing = await findExisting(tx, idempotencyKey);
  if (!existing) return null;

  if (
    existing.reference !== reference ||
    existing.kind !== input.kind ||
    (existing.executionId ?? null) !== (input.executionId ?? null) ||
    (existing.transferId ?? null) !== (input.transferId ?? null) ||
    (existing.description ?? null) !== (input.description ?? null)
  ) {
    throw new LedgerConflictError("idempotency key reused with a different posting header");
  }

  const existingEntries = await tx
    .select()
    .from(ledgerEntries)
    .where(eq(ledgerEntries.transactionId, existing.id));

  const posted: PostedEntry[] = existingEntries.map((entry) => ({
    accountId: entry.accountId,
    direction: entry.direction,
    amountMinor: entry.amountMinor,
    currency: assertCurrency(entry.currency),
  }));

  if (!samePosting(posted, entries)) {
    throw new LedgerConflictError("idempotency key reused with different ledger entries");
  }

  return {
    transactionId: existing.id,
    reference: existing.reference,
    created: false,
    entries: posted,
  };
}

/**
 * The ONE posting path for the whole ledger. Every movement is a balanced
 * double-entry transaction; replays with the same idempotency key return the
 * original transaction instead of writing a second one.
 *
 * Call this inside a caller-owned DB transaction so the posting is atomic with
 * the business change that caused it.
 */
export async function postWithinTransaction(
  tx: DbTransaction,
  input: PostTransactionInput,
): Promise<PostTransactionResult> {
  const reference = assertKey(input.reference, "reference");
  const idempotencyKey = assertKey(input.idempotencyKey, "idempotencyKey");
  const currency = assertCurrency(input.currency ?? DEFAULT_CURRENCY);
  const entries = normaliseEntries(input.entries, currency);

  let inserted: typeof ledgerTransactions.$inferSelect | undefined;
  try {
    // Run the header insert in a savepoint: if the unique `reference` (but not
    // the idempotency key) collides, the savepoint rollback keeps the caller's
    // surrounding transaction usable so it can record the conflict.
    inserted = await tx.transaction(async (sp) => {
      const [row] = await sp
        .insert(ledgerTransactions)
        .values({
          reference,
          kind: input.kind,
          idempotencyKey,
          description: input.description ?? null,
          executionId: input.executionId ?? null,
          transferId: input.transferId ?? null,
        })
        .onConflictDoNothing({ target: ledgerTransactions.idempotencyKey })
        .returning();
      return row;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      // Postgres can surface the reference index before the idempotency
      // arbiter. If our key owns the winning row this is a legitimate replay.
      const replay = await replayIfExists(tx, idempotencyKey, input, reference, entries);
      if (replay) return replay;
      throw new LedgerConflictError(
        "a ledger transaction with this reference already exists for a different idempotency key",
      );
    }
    throw error;
  }

  if (!inserted) {
    // Replay: another transaction already owns this idempotency key.
    const replay = await replayIfExists(tx, idempotencyKey, input, reference, entries);
    if (replay) return replay;
    throw new LedgerConflictError("idempotency key disappeared while posting");
  }

  await lockAccounts(
    tx,
    entries.map((entry) => entry.accountId),
  );

  const insertedEntries = await tx
    .insert(ledgerEntries)
    .values(
      entries.map((entry) => ({
        transactionId: inserted!.id,
        accountId: entry.accountId,
        direction: entry.direction,
        amountMinor: entry.amountMinor,
        currency: entry.currency,
      })),
    )
    .returning();

  const posted: PostedEntry[] = insertedEntries.map((entry) => ({
    accountId: entry.accountId,
    direction: entry.direction,
    amountMinor: entry.amountMinor,
    currency: assertCurrency(entry.currency),
  }));

  return {
    transactionId: inserted.id,
    reference: inserted.reference,
    created: true,
    entries: posted,
  };
}

/**
 * Convenience wrapper that opens its own transaction. Domain services that
 * already hold a transaction MUST call postWithinTransaction instead.
 */
export async function postTransaction(
  db: AppDb,
  input: PostTransactionInput,
): Promise<PostTransactionResult> {
  return db.transaction((tx) => postWithinTransaction(tx, input));
}
