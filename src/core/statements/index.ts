/**
 * Pure statement aggregation and CSV rendering. Money is always bigint minor
 * units. Internal movements (wallet allocations and wallet → salary) are
 * reported separately and never counted as new incoming money.
 */

export type StatementDirection = "IN" | "OUT" | "INTERNAL";

export type StatementStatus = "SUCCESS" | "PENDING" | "FAILED" | "REVERSED" | "UNCERTAIN";

export interface StatementLine {
  amountMinor: bigint;
  direction: StatementDirection;
  status: StatementStatus;
}

export interface StatementSummary {
  moneyInMinor: bigint;
  moneyOutMinor: bigint;
  internalMinor: bigint;
  /** moneyIn − moneyOut. Internal movements cancel out. */
  netMinor: bigint;
  count: number;
  successfulCount: number;
  pendingCount: number;
  failedCount: number;
  reversedCount: number;
  uncertainCount: number;
}

/**
 * Totals over the exact rows shown in a statement. A failed transfer appears as
 * an OUT hold plus an IN refund; both rows are retained, so the totals still
 * reconcile with the ledger. Internal rows are counted separately.
 */
export function summariseStatement(lines: readonly StatementLine[]): StatementSummary {
  let moneyInMinor = 0n;
  let moneyOutMinor = 0n;
  let internalMinor = 0n;
  let successfulCount = 0;
  let pendingCount = 0;
  let failedCount = 0;
  let reversedCount = 0;
  let uncertainCount = 0;

  for (const line of lines) {
    if (typeof line.amountMinor !== "bigint") {
      throw new TypeError("statement amounts must be bigint minor units");
    }
    if (line.amountMinor < 0n) {
      throw new RangeError("statement amounts must not be negative");
    }

    if (line.direction === "IN") moneyInMinor += line.amountMinor;
    else if (line.direction === "OUT") moneyOutMinor += line.amountMinor;
    else internalMinor += line.amountMinor;

    switch (line.status) {
      case "SUCCESS":
        successfulCount += 1;
        break;
      case "PENDING":
        pendingCount += 1;
        break;
      case "FAILED":
        failedCount += 1;
        break;
      case "REVERSED":
        reversedCount += 1;
        break;
      case "UNCERTAIN":
        uncertainCount += 1;
        break;
    }
  }

  return {
    moneyInMinor,
    moneyOutMinor,
    internalMinor,
    netMinor: moneyInMinor - moneyOutMinor,
    count: lines.length,
    successfulCount,
    pendingCount,
    failedCount,
    reversedCount,
    uncertainCount,
  };
}

/**
 * RFC-4180-style cell escaping: quotes doubled, cells quoted when needed.
 *
 * Also neutralises spreadsheet formula injection (OWASP CSV injection): any
 * text cell whose first character is `=`, `+`, `-`, `@`, TAB or CR is prefixed
 * with a single quote before RFC quoting. Numeric columns that can legitimately
 * start with `-` should be formatted with a non-formula prefix/currency (as the
 * statement CSV does via `formatMinorAscii`, e.g. `NGN 1,234.56`).
 */
export function escapeCsvCell(value: string): string {
  if (typeof value !== "string") throw new TypeError("CSV values must be strings");
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

/** Renders a header row plus data rows. Always ends with a newline. */
export function renderCsv(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(","));
  return `${lines.join("\r\n")}\r\n`;
}
