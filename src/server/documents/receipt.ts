import { formatMinorAscii, type Currency } from "@/core/money";
import { formatLagosDateTime } from "@/core/time";
import type { TransactionParty, TransactionType } from "@/server/services/transactions";
import { PdfWriter } from "@/server/documents/pdf";

export interface ReceiptData {
  reference: string;
  type: TransactionType;
  amountMinor: bigint;
  currency: Currency;
  occurredAt: Date;
  source: TransactionParty;
  destination: TransactionParty;
  providerReference: string | null;
  feeMinor: bigint | null;
  recipientName: string;
}

const TYPE_LABELS: Record<TransactionType, string> = {
  SALARY_RECEIVED: "Salary received",
  WALLET_ALLOCATION: "Wallet allocation",
  BENEFICIARY_TRANSFER: "Beneficiary transfer",
  WALLET_TO_SALARY: "Wallet to salary",
  REFUND_OR_REVERSAL: "Refund or reversal",
  FEE: "Fee",
  ADJUSTMENT: "Adjustment",
};

function partyLabel(party: TransactionParty): string {
  const suffix = party.accountLast4 ? ` (ending ${party.accountLast4})` : "";
  return `${party.label}${suffix}`;
}

/** PDF receipt for a supported, successful transaction. */
export async function renderReceiptPdf(data: ReceiptData): Promise<Uint8Array> {
  const writer = await PdfWriter.create();

  writer.text("PaySplit", { size: 22, bold: true, gapAfter: 2 });
  writer.text("Transaction receipt", { size: 11, gapAfter: 16 });

  const rows: Array<[string, string]> = [
    ["Reference", data.reference],
    ["Type", TYPE_LABELS[data.type]],
    ["Status", "Successful"],
    ["Date & time", `${formatLagosDateTime(data.occurredAt)} (WAT)`],
    ["Amount", formatMinorAscii(data.amountMinor, data.currency)],
    ["Source", partyLabel(data.source)],
    ["Destination", partyLabel(data.destination)],
  ];
  if (data.providerReference) rows.push(["Provider reference", data.providerReference]);
  if (data.feeMinor && data.feeMinor > 0n) {
    rows.push([
      "Provider fee",
      `${formatMinorAscii(data.feeMinor, data.currency)} (charged to PaySplit)`,
    ]);
  }
  rows.push(["Account holder", data.recipientName]);

  for (const [label, value] of rows) {
    writer.row(
      [
        { value: label, x: writer.left, width: 140, bold: true },
        { value, x: writer.left + 150, width: writer.contentWidth - 150 },
      ],
      10,
    );
    writer.gap(3);
  }

  writer.gap(18);
  writer.rule();
  writer.text(
    `This receipt reflects the authoritative ledger record for ${data.reference}.`,
    { size: 9, color: { r: 0.35, g: 0.35, b: 0.35 }, gapAfter: 2 },
  );
  writer.text(`Generated ${formatLagosDateTime(new Date())} (WAT).`, {
    size: 9,
    color: { r: 0.35, g: 0.35, b: 0.35 },
  });

  return writer.save();
}
