import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { decodeCursor, encodeCursor } from "@/server/http/cursor";
import { getDb } from "@/server/db/client";
import type { AppDb } from "@/server/db/types";
import { NotFoundError, ValidationError } from "@/server/services/errors";

export type TransactionType =
  | "SALARY_RECEIVED"
  | "WALLET_ALLOCATION"
  | "BENEFICIARY_TRANSFER"
  | "WALLET_TO_SALARY"
  | "REFUND_OR_REVERSAL"
  | "FEE"
  | "ADJUSTMENT";

export type TransactionStatus = "SUCCESS" | "PENDING" | "FAILED" | "REVERSED" | "UNCERTAIN";
export type TransactionDirection = "IN" | "OUT" | "INTERNAL";
export type TransactionPartyKind =
  | "SALARY_ACCOUNT"
  | "WALLET"
  | "BENEFICIARY"
  | "EXTERNAL"
  | "SYSTEM";

export interface TransactionParty {
  kind: TransactionPartyKind;
  label: string;
  id?: string;
  bankName?: string;
  accountLast4?: string;
}

export interface TransactionView {
  id: string;
  reference: string;
  type: TransactionType;
  status: TransactionStatus;
  direction: TransactionDirection;
  description: string;
  amountMinor: string;
  currency: "NGN";
  source: TransactionParty;
  destination: TransactionParty;
  walletId: string | null;
  beneficiaryId: string | null;
  executionId: string | null;
  transferId: string | null;
  providerReference: string | null;
  feeMinor: string | null;
  failureReason: string | null;
  createdAt: string;
  receiptAvailable: boolean;
}

export interface TransactionDetailView extends TransactionView {
  transferState: string | null;
  rule: { id: string; snapshot: Record<string, unknown> } | null;
}

export interface TransactionList {
  transactions: TransactionView[];
  nextCursor: string | null;
}

export interface TransactionFilters {
  type?: TransactionType;
  status?: TransactionStatus;
  walletId?: string;
  beneficiaryId?: string;
  from?: Date;
  to?: Date;
  q?: string;
  limit?: number;
  cursor?: string;
  id?: string;
}

export const TRANSACTION_TYPES: readonly TransactionType[] = [
  "SALARY_RECEIVED",
  "WALLET_ALLOCATION",
  "BENEFICIARY_TRANSFER",
  "WALLET_TO_SALARY",
  "REFUND_OR_REVERSAL",
  "FEE",
  "ADJUSTMENT",
];

export const TRANSACTION_STATUSES: readonly TransactionStatus[] = [
  "SUCCESS",
  "PENDING",
  "FAILED",
  "REVERSED",
  "UNCERTAIN",
];

const TYPE_KINDS: Record<TransactionType, string[]> = {
  SALARY_RECEIVED: ["SALARY_IN"],
  WALLET_ALLOCATION: ["WALLET_ALLOCATION"],
  BENEFICIARY_TRANSFER: ["TRANSFER_HOLD"],
  WALLET_TO_SALARY: ["WALLET_TO_SALARY"],
  REFUND_OR_REVERSAL: ["TRANSFER_REVERSE"],
  FEE: ["FEE"],
  ADJUSTMENT: ["ADJUSTMENT"],
};

interface TxRow extends Record<string, unknown> {
  id: string;
  reference: string;
  kind: string;
  description: string | null;
  created_at: Date | string;
  created_at_text: string;
  execution_id: string | null;
  ledger_transfer_id: string | null;
  transfer_id: string | null;
  provider_reference: string | null;
  fee_minor: string | null;
  last_error: string | null;
  transfer_state: string | null;
  beneficiary_id: string | null;
  rule_id: string | null;
  destination_snapshot: Record<string, unknown> | null;
  item_execution_id: string | null;
  type: TransactionType;
  status: TransactionStatus;
}

interface EntryRow extends Record<string, unknown> {
  transaction_id: string;
  direction: "D" | "C";
  amount_minor: string;
  account_id: string;
  type: string;
  owner_user_id: string | null;
  wallet_id: string | null;
  wallet_name: string | null;
}

/**
 * Raw `db.execute` rows are not run through the schema mappers, so a
 * timestamptz may arrive as a string depending on the driver's type parsers.
 * Normalise it once at the boundary.
 */
function asDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  throw new TypeError("invalid timestamp returned by the database");
}

const TYPE_SQL = sql`
  CASE lt.kind::text
    WHEN 'SALARY_IN' THEN 'SALARY_RECEIVED'
    WHEN 'WALLET_ALLOCATION' THEN 'WALLET_ALLOCATION'
    WHEN 'WALLET_TO_SALARY' THEN 'WALLET_TO_SALARY'
    WHEN 'TRANSFER_HOLD' THEN 'BENEFICIARY_TRANSFER'
    WHEN 'TRANSFER_REVERSE' THEN 'REFUND_OR_REVERSAL'
    WHEN 'FEE' THEN 'FEE'
    ELSE 'ADJUSTMENT'
  END
`;

const STATUS_SQL = sql`
  CASE
    WHEN lt.kind::text = 'TRANSFER_HOLD' THEN
      CASE t.state::text
        WHEN 'SUCCESS' THEN 'SUCCESS'
        WHEN 'FAILED' THEN 'FAILED'
        WHEN 'REVERSED' THEN 'REVERSED'
        WHEN 'UNCERTAIN' THEN 'UNCERTAIN'
        ELSE 'PENDING'
      END
    ELSE 'SUCCESS'
  END
`;

function ownershipCondition(userId: string): SQL {
  return sql`EXISTS (
    SELECT 1
    FROM ledger_entries le
    JOIN ledger_accounts la ON la.id = le.account_id
    LEFT JOIN wallets w ON w.id = la.wallet_id
    WHERE le.transaction_id = lt.id
      AND (
        (la.type::text = 'USER_SALARY' AND la.owner_user_id = ${userId}::uuid)
        OR (la.type::text = 'USER_WALLET' AND w.user_id = ${userId}::uuid)
      )
  )`;
}

function escapeLike(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

function partyFromAccount(
  entry: EntryRow | undefined,
  walletNames: Map<string, string>,
): TransactionParty | null {
  if (!entry) return null;
  if (entry.type === "USER_SALARY") {
    return { kind: "SALARY_ACCOUNT", label: "PaySplit salary account" };
  }
  if (entry.type === "USER_WALLET" && entry.wallet_id) {
    return {
      kind: "WALLET",
      label: walletNames.get(entry.wallet_id) ?? entry.wallet_name ?? "Wallet",
      id: entry.wallet_id,
    };
  }
  if (entry.type === "PROVIDER_FLOAT") {
    return { kind: "SYSTEM", label: "Provider float" };
  }
  if (entry.type === "PAYOUT_IN_FLIGHT") {
    return { kind: "SYSTEM", label: "Payouts in flight" };
  }
  return { kind: "SYSTEM", label: "Internal account" };
}

function snapshotString(
  snapshot: Record<string, unknown> | null,
  key: string,
): string | null {
  const value = snapshot?.[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function descriptionFor(row: TxRow, destination: TransactionParty): string {
  if (row.description) return row.description;
  switch (row.type) {
    case "SALARY_RECEIVED":
      return "Salary received";
    case "WALLET_ALLOCATION":
      return `Allocated to ${destination.label}`;
    case "WALLET_TO_SALARY":
      return "Wallet funds moved to salary";
    case "BENEFICIARY_TRANSFER":
      return `Transfer to ${destination.label}`;
    case "REFUND_OR_REVERSAL":
      return "Funds returned to salary";
    case "FEE":
      return "Fee";
    default:
      return "Adjustment";
  }
}

function buildParties(
  row: TxRow,
  entries: EntryRow[],
  walletNames: Map<string, string>,
): { source: TransactionParty; destination: TransactionParty; walletId: string | null } {
  const debit = entries.find((entry) => entry.direction === "D");
  const credit = entries.find((entry) => entry.direction === "C");

  const salary: TransactionParty = { kind: "SALARY_ACCOUNT", label: "PaySplit salary account" };
  const walletEntry = entries.find((entry) => entry.type === "USER_WALLET" && entry.wallet_id);
  const wallet: TransactionParty = walletEntry
    ? partyFromAccount(walletEntry, walletNames)!
    : { kind: "WALLET", label: "Wallet" };

  const snapshot = row.destination_snapshot;
  const beneficiary: TransactionParty = {
    kind: "BENEFICIARY",
    label: snapshotString(snapshot, "name") ?? "Beneficiary",
    ...(row.beneficiary_id ? { id: row.beneficiary_id } : {}),
    ...(snapshotString(snapshot, "bankName")
      ? { bankName: snapshotString(snapshot, "bankName")! }
      : {}),
    ...(snapshotString(snapshot, "accountLast4")
      ? { accountLast4: snapshotString(snapshot, "accountLast4")! }
      : {}),
  };

  const walletId = walletEntry?.wallet_id ?? null;

  switch (row.type) {
    case "SALARY_RECEIVED":
      return {
        source: { kind: "EXTERNAL", label: "Salary payment" },
        destination: salary,
        walletId: null,
      };
    case "WALLET_ALLOCATION":
      return { source: salary, destination: wallet, walletId };
    case "WALLET_TO_SALARY":
      return { source: wallet, destination: salary, walletId };
    case "BENEFICIARY_TRANSFER":
      return { source: salary, destination: beneficiary, walletId: null };
    case "REFUND_OR_REVERSAL":
      return {
        source: { kind: "SYSTEM", label: "Returned payout" },
        destination: salary,
        walletId: null,
      };
    default:
      return {
        source: partyFromAccount(debit, walletNames) ?? { kind: "SYSTEM", label: "Internal account" },
        destination:
          partyFromAccount(credit, walletNames) ?? { kind: "SYSTEM", label: "Internal account" },
        walletId,
      };
  }
}

function directionFor(
  type: TransactionType,
  creditMinor: bigint,
  debitMinor: bigint,
): TransactionDirection {
  if (type === "WALLET_ALLOCATION" || type === "WALLET_TO_SALARY") return "INTERNAL";
  if (type === "BENEFICIARY_TRANSFER" || type === "FEE") return "OUT";
  if (type === "SALARY_RECEIVED" || type === "REFUND_OR_REVERSAL") return "IN";
  if (creditMinor > 0n) return "IN";
  if (debitMinor > 0n) return "OUT";
  return "INTERNAL";
}

interface QueryResult {
  rows: TransactionView[];
  nextCursor: string | null;
  details: Map<string, { transferState: string | null; rule: TransactionDetailView["rule"] }>;
}

async function queryTransactions(
  db: AppDb,
  userId: string,
  filters: TransactionFilters,
): Promise<QueryResult> {
  const limit = Math.min(Math.max(filters.limit ?? 25, 1), 10_000);
  const cursor = filters.cursor ? decodeCursor(filters.cursor) : null;

  const conditions: SQL[] = [ownershipCondition(userId)];

  if (filters.id) conditions.push(sql`lt.id = ${filters.id}::uuid`);
  if (filters.type) {
    const kinds = TYPE_KINDS[filters.type];
    conditions.push(
      sql`lt.kind::text IN (${sql.join(kinds.map((kind) => sql`${kind}`), sql`, `)})`,
    );
  }
  if (filters.walletId) {
    conditions.push(sql`EXISTS (
      SELECT 1
      FROM ledger_entries le_w
      JOIN ledger_accounts la_w ON la_w.id = le_w.account_id
      WHERE le_w.transaction_id = lt.id AND la_w.wallet_id = ${filters.walletId}::uuid
    )`);
  }
  if (filters.beneficiaryId) {
    conditions.push(sql`t.beneficiary_id = ${filters.beneficiaryId}::uuid`);
  }
  if (filters.from) conditions.push(sql`lt.created_at >= ${filters.from}`);
  if (filters.to) conditions.push(sql`lt.created_at < ${filters.to}`);
  if (filters.q) {
    const like = `%${escapeLike(filters.q.trim())}%`;
    conditions.push(sql`(
      lt.description ILIKE ${like}
      OR lt.reference ILIKE ${like}
      OR t.provider_reference ILIKE ${like}
      OR sei.destination_snapshot->>'name' ILIKE ${like}
    )`);
  }
  if (cursor) {
    conditions.push(sql`(
      lt.created_at < ${cursor.createdAt}::timestamptz
      OR (lt.created_at = ${cursor.createdAt}::timestamptz AND lt.id < ${cursor.id}::uuid)
    )`);
  }

  const outerWhere = filters.status ? sql`WHERE x.status = ${filters.status}` : sql.empty();

  const result = await db.execute<TxRow>(sql`
    SELECT *
    FROM (
      SELECT
        lt.id::text AS id,
        lt.reference,
        lt.kind::text AS kind,
        lt.description,
        lt.created_at,
        to_char(lt.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
          AS created_at_text,
        lt.execution_id::text AS execution_id,
        lt.transfer_id::text AS ledger_transfer_id,
        t.id::text AS transfer_id,
        t.provider_reference,
        t.fee_minor::text AS fee_minor,
        t.last_error,
        t.state::text AS transfer_state,
        t.beneficiary_id::text AS beneficiary_id,
        sei.rule_id::text AS rule_id,
        sei.destination_snapshot,
        sei.execution_id::text AS item_execution_id,
        ${TYPE_SQL} AS type,
        ${STATUS_SQL} AS status
      FROM ledger_transactions lt
      LEFT JOIN transfers t ON (t.hold_tx_id = lt.id OR t.final_tx_id = lt.id)
      LEFT JOIN split_execution_items sei ON sei.id = t.execution_item_id
      WHERE ${sql.join(conditions, sql` AND `)}
    ) x
    ${outerWhere}
    ORDER BY x.created_at DESC, x.id DESC
    LIMIT ${limit + 1}
  `);

  const pageRows = result.rows.slice(0, limit);
  if (pageRows.length === 0) {
    return { rows: [], nextCursor: null, details: new Map() };
  }

  const ids = pageRows.map((row) => row.id);
  const accountResult = await db.execute<{ id: string }>(sql`
    SELECT la.id::text AS id
    FROM ledger_accounts la
    LEFT JOIN wallets w ON w.id = la.wallet_id
    WHERE (la.type::text = 'USER_SALARY' AND la.owner_user_id = ${userId}::uuid)
       OR (la.type::text = 'USER_WALLET' AND w.user_id = ${userId}::uuid)
  `);
  const userAccountIds = new Set(accountResult.rows.map((row) => row.id));

  const entryResult = await db.execute<EntryRow>(sql`
    SELECT
      le.transaction_id::text AS transaction_id,
      le.direction::text AS direction,
      le.amount_minor::text AS amount_minor,
      la.id::text AS account_id,
      la.type::text AS type,
      la.owner_user_id::text AS owner_user_id,
      la.wallet_id::text AS wallet_id,
      w.name AS wallet_name
    FROM ledger_entries le
    JOIN ledger_accounts la ON la.id = le.account_id
    LEFT JOIN wallets w ON w.id = la.wallet_id
    WHERE le.transaction_id IN (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})
    ORDER BY le.created_at ASC
  `);

  const entriesByTx = new Map<string, EntryRow[]>();
  const walletNames = new Map<string, string>();
  for (const entry of entryResult.rows) {
    const list = entriesByTx.get(entry.transaction_id) ?? [];
    list.push(entry);
    entriesByTx.set(entry.transaction_id, list);
    if (entry.wallet_id && entry.wallet_name) walletNames.set(entry.wallet_id, entry.wallet_name);
  }

  const details = new Map<string, { transferState: string | null; rule: TransactionDetailView["rule"] }>();
  const rows: TransactionView[] = [];

  for (const row of pageRows) {
    const entries = entriesByTx.get(row.id) ?? [];
    const userEntries = entries.filter((entry) => userAccountIds.has(entry.account_id));
    const creditMinor = userEntries
      .filter((entry) => entry.direction === "C")
      .reduce((total, entry) => total + BigInt(entry.amount_minor), 0n);
    const debitMinor = userEntries
      .filter((entry) => entry.direction === "D")
      .reduce((total, entry) => total + BigInt(entry.amount_minor), 0n);
    const amountMinor = creditMinor > 0n ? creditMinor : debitMinor;

    const { source, destination, walletId } = buildParties(row, entries, walletNames);
    const type = row.type;
    const status = row.status;

    rows.push({
      id: row.id,
      reference: row.reference,
      type,
      status,
      direction: directionFor(type, creditMinor, debitMinor),
      description: descriptionFor(row, destination),
      amountMinor: amountMinor.toString(),
      currency: "NGN",
      source,
      destination,
      walletId,
      beneficiaryId: row.beneficiary_id,
      executionId: row.item_execution_id ?? row.execution_id,
      transferId: row.transfer_id ?? row.ledger_transfer_id,
      providerReference: row.provider_reference,
      feeMinor: row.fee_minor,
      failureReason: row.transfer_state === "FAILED" || row.transfer_state === "REVERSED"
        ? row.last_error
        : null,
      createdAt: asDate(row.created_at).toISOString(),
      receiptAvailable:
        (type === "SALARY_RECEIVED" || type === "BENEFICIARY_TRANSFER") && status === "SUCCESS",
    });

    details.set(row.id, {
      transferState: row.transfer_state,
      rule: row.rule_id
        ? { id: row.rule_id, snapshot: row.destination_snapshot ?? {} }
        : null,
    });
  }

  const last = pageRows.at(-1)!;
  return {
    rows,
    nextCursor: result.rows.length > limit
      ? encodeCursor(last.created_at_text, last.id)
      : null,
    details,
  };
}

export interface TransactionServiceDeps {
  db: AppDb;
}

export function createTransactionService({ db }: TransactionServiceDeps) {
  return {
    async list(userId: string, filters: TransactionFilters = {}): Promise<TransactionList> {
      if (filters.limit !== undefined && (!Number.isFinite(filters.limit) || filters.limit < 1)) {
        throw new ValidationError("Limit must be a positive number.");
      }
      if (filters.limit !== undefined && filters.limit > 100) {
        throw new ValidationError("Limit must be 100 or fewer.");
      }
      const result = await queryTransactions(db, userId, {
        ...filters,
        limit: Math.min(filters.limit ?? 25, 100),
      });
      return { transactions: result.rows, nextCursor: result.nextCursor };
    },

    async get(userId: string, id: string): Promise<TransactionDetailView> {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        throw new NotFoundError("Transaction not found.");
      }
      const result = await queryTransactions(db, userId, { id, limit: 1 });
      const row = result.rows[0];
      if (!row) throw new NotFoundError("Transaction not found.");
      const detail = result.details.get(row.id);
      return {
        ...row,
        transferState: detail?.transferState ?? null,
        rule: detail?.rule ?? null,
      };
    },

    /** All rows for a statement period. Statement service enforces a row cap. */
    async listForStatement(
      userId: string,
      from: Date,
      to: Date,
      limit: number,
    ): Promise<TransactionView[]> {
      const result = await queryTransactions(db, userId, { from, to, limit });
      return result.rows;
    },
  };
}

export type TransactionService = ReturnType<typeof createTransactionService>;

let defaultService: TransactionService | undefined;

export function getTransactionService(): TransactionService {
  defaultService ??= createTransactionService({ db: getDb() });
  return defaultService;
}
