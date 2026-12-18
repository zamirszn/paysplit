import "server-only";

import { formatMinorAscii } from "@/core/money";
import {
  lagosDateKey,
  lagosDateRange,
  lagosDayCount,
  formatLagosDateTime,
} from "@/core/time";
import {
  renderCsv,
  summariseStatement,
  type StatementLine,
  type StatementSummary,
} from "@/core/statements";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema/auth";
import type { AppDb } from "@/server/db/types";
import { renderStatementPdf } from "@/server/documents/statement";
import { ConflictError, NotFoundError, ValidationError } from "@/server/services/errors";
import {
  createTransactionService,
  type TransactionType,
  type TransactionView,
} from "@/server/services/transactions";
import { eq } from "drizzle-orm";

export type StatementFormat = "csv" | "pdf";

const MAX_DAYS = 366;
const MAX_ROWS = 5_000;

export interface StatementQuery {
  from: string;
  to: string;
  format: StatementFormat;
}

export interface StatementData {
  reference: string;
  accountName: string;
  from: string;
  to: string;
  rows: TransactionView[];
  summary: StatementSummary;
  generatedAt: Date;
}

export interface StatementResult {
  body: string | Uint8Array;
  contentType: string;
  filename: string;
  data: StatementData;
}

function currencyAmount(amountMinor: bigint): string {
  return formatMinorAscii(amountMinor);
}

function directionLabel(direction: TransactionView["direction"]): string {
  if (direction === "IN") return "Money in";
  if (direction === "OUT") return "Money out";
  return "Internal";
}

function partyLabel(party: TransactionView["source"]): string {
  return party.accountLast4 ? `${party.label} (ending ${party.accountLast4})` : party.label;
}

function typeLabel(type: TransactionType): string {
  switch (type) {
    case "SALARY_RECEIVED":
      return "Salary received";
    case "WALLET_ALLOCATION":
      return "Wallet allocation";
    case "BENEFICIARY_TRANSFER":
      return "Beneficiary transfer";
    case "WALLET_TO_SALARY":
      return "Wallet to salary";
    case "REFUND_OR_REVERSAL":
      return "Refund/reversal";
    case "FEE":
      return "Fee";
    default:
      return "Adjustment";
  }
}

function parseRange(from: string, to: string): { from: Date; to: Date; days: number } {
  try {
    const range = lagosDateRange(from, to);
    const days = lagosDayCount(from, to);
    if (days > MAX_DAYS) {
      throw new ValidationError("Statement periods are limited to 366 days.");
    }
    return { from: range.from, to: range.to, days };
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError("Choose a valid statement period.", {
      from: ["must be a valid date on or before the end date"],
    });
  }
}

function statementSummaryLines(summary: StatementSummary): string[][] {
  return [
    ["SUMMARY", "", "", "", "", "", "", "", ""],
    ["Money in (external credits and refunds)", "", "", "", "", "", "IN", currencyAmount(summary.moneyInMinor), ""],
    ["Money out (beneficiary transfers and fees)", "", "", "", "", "", "OUT", currencyAmount(summary.moneyOutMinor), ""],
    ["Internal movements (salary and wallets)", "", "", "", "", "", "INTERNAL", currencyAmount(summary.internalMinor), ""],
    ["Net movement", "", "", "", "", "", "", currencyAmount(summary.netMinor), ""],
    [
      `Rows: ${summary.count} (${summary.successfulCount} successful, ${summary.pendingCount} pending, ${summary.failedCount} failed, ${summary.reversedCount} reversed, ${summary.uncertainCount} uncertain)`,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
  ];
}

export function createStatementService({ db }: { db: AppDb }) {
  const transactionService = createTransactionService({ db });

  return {
    async build(
      userId: string,
      query: Pick<StatementQuery, "from" | "to">,
      now: Date = new Date(),
    ): Promise<StatementData> {
      const range = parseRange(query.from, query.to);

      const [user] = await db
        .select({ firstName: users.firstName, lastName: users.lastName })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (!user) throw new NotFoundError("Profile not found.");

      // Fetch one extra row to detect periods that exceed the statement cap.
      const rows = await transactionService.listForStatement(
        userId,
        range.from,
        range.to,
        MAX_ROWS + 1,
      );
      if (rows.length > MAX_ROWS) {
        throw new ConflictError(
          "STATEMENT_TOO_LARGE",
          "That period has too many transactions. Choose a shorter period.",
        );
      }

      return {
        reference: `stmt_${query.from}_${query.to}`,
        accountName: `${user.firstName} ${user.lastName}`.trim(),
        from: query.from,
        to: query.to,
        rows,
        summary: summariseStatement(
          rows.map(
            (row): StatementLine => ({
              amountMinor: BigInt(row.amountMinor),
              direction: row.direction,
              status: row.status,
            }),
          ),
        ),
        generatedAt: now,
      };
    },

    async generate(
      userId: string,
      query: StatementQuery,
      now: Date = new Date(),
    ): Promise<StatementResult> {
      const data = await this.build(userId, query, now);
      const filename = `paysplit-statement-${query.from}-to-${query.to}.${query.format}`;

      if (query.format === "csv") {
        const headers = [
          "Date (WAT)",
          "Reference",
          "Type",
          "Description",
          "Source",
          "Destination",
          "Direction",
          "Amount (NGN)",
          "Status",
        ];
        const rows = data.rows.map((row) => [
          formatLagosDateTime(new Date(row.createdAt)),
          row.reference,
          typeLabel(row.type),
          row.description,
          partyLabel(row.source),
          partyLabel(row.destination),
          directionLabel(row.direction),
          row.direction === "INTERNAL" ? "" : currencyAmount(BigInt(row.amountMinor)),
          row.status,
        ]);
        const body = renderCsv(headers, [
          ...rows,
          [],
          ...statementSummaryLines(data.summary),
          [],
          [
            `Generated ${formatLagosDateTime(data.generatedAt)} (WAT). Internal movements are not new incoming money.`,
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
          ],
        ]);

        return { body, contentType: "text/csv; charset=utf-8", filename, data };
      }

      const body = await renderStatementPdf({
        reference: data.reference,
        accountName: data.accountName,
        fromLabel: data.from,
        toLabel: data.to,
        currency: "NGN",
        rows: data.rows.map((row) => ({
          createdAt: new Date(row.createdAt),
          reference: row.reference,
          type: row.type,
          description: row.description,
          direction: row.direction,
          amountMinor: BigInt(row.amountMinor),
          status: row.status,
        })),
        summary: data.summary,
        generatedAt: data.generatedAt,
      });

      return { body, contentType: "application/pdf", filename, data };
    },

    /** Used by tests/UI to label the period consistently. */
    periodLabel(from: string, to: string): { fromDate: string; toDate: string } {
      const range = parseRange(from, to);
      return {
        fromDate: lagosDateKey(range.from),
        toDate: lagosDateKey(new Date(range.to.getTime() - 1)),
      };
    },
  };
}

export type StatementService = ReturnType<typeof createStatementService>;

let defaultService: StatementService | undefined;

export function getStatementService(): StatementService {
  defaultService ??= createStatementService({ db: getDb() });
  return defaultService;
}
