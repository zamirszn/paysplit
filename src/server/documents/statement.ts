import { formatMinorAscii, type Currency } from "@/core/money";
import { formatLagosDateTime } from "@/core/time";
import type { StatementSummary } from "@/core/statements";
import type {
  StatementDirection,
  StatementStatus,
} from "@/core/statements";
import { PdfWriter } from "@/server/documents/pdf";
import type { TransactionType } from "@/server/services/transactions";

export interface StatementPdfRow {
  createdAt: Date;
  reference: string;
  type: TransactionType;
  description: string;
  direction: StatementDirection;
  amountMinor: bigint;
  status: StatementStatus;
}

export interface StatementDocumentData {
  reference: string;
  accountName: string;
  fromLabel: string;
  toLabel: string;
  currency: Currency;
  rows: StatementPdfRow[];
  summary: StatementSummary;
  generatedAt: Date;
}

function amountCell(amountMinor: bigint, currency: Currency): string {
  return formatMinorAscii(amountMinor, currency).replace(/^NGN /, "");
}

/** CSV/PDF statement for a Lagos calendar period. Totals come from the same rows. */
export async function renderStatementPdf(data: StatementDocumentData): Promise<Uint8Array> {
  const writer = await PdfWriter.create();

  writer.text("PaySplit", { size: 22, bold: true, gapAfter: 2 });
  writer.text("Account statement", { size: 11, gapAfter: 14 });
  writer.text(`Account holder: ${data.accountName}`, { size: 9, gapAfter: 2 });
  writer.text(`Period: ${data.fromLabel} to ${data.toLabel} (WAT)`, { size: 9, gapAfter: 2 });
  writer.text(`Statement reference: ${data.reference}`, { size: 9, gapAfter: 12 });

  const columns = [
    { key: "date", label: "Date", x: writer.left, width: 68 },
    { key: "reference", label: "Reference", x: writer.left + 72, width: 92 },
    { key: "description", label: "Description", x: writer.left + 168, width: 150 },
    { key: "in", label: `In (${data.currency})`, x: writer.left + 322, width: 58 },
    { key: "out", label: `Out (${data.currency})`, x: writer.left + 384, width: 58 },
    { key: "status", label: "Status", x: writer.left + 446, width: 53 },
  ];

  writer.row(
    columns.map((column) => ({ value: column.label, x: column.x, width: column.width, bold: true })),
    8,
  );
  writer.rule();

  if (data.rows.length === 0) {
    writer.text("No transactions in this period.", { size: 9, gapAfter: 8 });
  }

  for (const row of data.rows) {
    writer.row(
      [
        { value: formatLagosDateTime(row.createdAt).split(",")[0] ?? "", x: columns[0]!.x, width: columns[0]!.width },
        { value: row.reference, x: columns[1]!.x, width: columns[1]!.width },
        { value: row.description, x: columns[2]!.x, width: columns[2]!.width },
        {
          value: row.direction === "IN" ? amountCell(row.amountMinor, data.currency) : "",
          x: columns[3]!.x,
          width: columns[3]!.width,
        },
        {
          value: row.direction === "OUT" ? amountCell(row.amountMinor, data.currency) : "",
          x: columns[4]!.x,
          width: columns[4]!.width,
        },
        { value: row.status, x: columns[5]!.x, width: columns[5]!.width },
      ],
      8,
    );
  }

  writer.gap(10);
  writer.rule();
  writer.text("Totals", { size: 10, bold: true, gapAfter: 6 });
  const totals: Array<[string, bigint]> = [
    ["Money in (external credits and refunds)", data.summary.moneyInMinor],
    ["Money out (beneficiary transfers and fees)", data.summary.moneyOutMinor],
    ["Internal movements (salary ↔ wallets)", data.summary.internalMinor],
    ["Net movement", data.summary.netMinor],
  ];
  for (const [label, amount] of totals) {
    writer.row(
      [
        { value: label, x: writer.left, width: 300 },
        { value: formatMinorAscii(amount, data.currency), x: writer.left + 310, width: 190 },
      ],
      9,
    );
  }

  writer.gap(8);
  writer.text(
    "Internal movements are shown separately and are not counted as new incoming money.",
    { size: 8, color: { r: 0.35, g: 0.35, b: 0.35 }, gapAfter: 2 },
  );
  writer.text(
    `Rows: ${data.summary.count} (${data.summary.successfulCount} successful, ${data.summary.pendingCount} pending, ${data.summary.failedCount} failed, ${data.summary.reversedCount} reversed, ${data.summary.uncertainCount} uncertain).`,
    { size: 8, color: { r: 0.35, g: 0.35, b: 0.35 }, gapAfter: 2 },
  );
  writer.text(`Generated ${formatLagosDateTime(data.generatedAt)} (WAT).`, {
    size: 8,
    color: { r: 0.35, g: 0.35, b: 0.35 },
  });

  return writer.save();
}
