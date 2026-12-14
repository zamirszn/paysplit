export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, ExternalLink } from "lucide-react";

import { getTransactionService } from "@/server/services/transactions";
import { NotFoundError } from "@/server/services/errors";
import { requirePageUser } from "@/server/auth/page-session";
import { dateTimeLabel, humanise, naira, signedNaira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { Button } from "@/components/ui/button";


export default async function TransactionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("/transactions");
  const { id } = await params;

  let transaction;
  try {
    transaction = await getTransactionService().get(user.id, id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const rows: Array<{ label: string; value: React.ReactNode }> = [
    { label: "Reference", value: <span className="font-mono text-xs">{transaction.reference}</span> },
    { label: "Type", value: humanise(transaction.type) },
    { label: "Status", value: <StatusPill status={transaction.status} /> },
    { label: "Date", value: dateTimeLabel(transaction.createdAt) },
    { label: "Source", value: transaction.source.label },
    { label: "Destination", value: transaction.destination.label },
    { label: "Description", value: transaction.description },
  ];

  if (transaction.providerReference) {
    rows.push({
      label: "Provider reference",
      value: <span className="font-mono text-xs">{transaction.providerReference}</span>,
    });
  }
  if (transaction.feeMinor && transaction.feeMinor !== "0") {
    rows.push({ label: "Provider fee", value: naira(transaction.feeMinor) });
  }
  if (transaction.failureReason) {
    rows.push({
      label: "Failure reason",
      value: <span className="text-destructive">{humanise(transaction.failureReason)}</span>,
    });
  }
  if (transaction.rule) {
    rows.push({
      label: "Rule",
      value: (
        <span>
          {typeof transaction.rule.snapshot.name === "string"
            ? transaction.rule.snapshot.name
            : "Split rule"}
        </span>
      ),
    });
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/transactions" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back to transactions
      </Link>

      <PageHeader
        title="Transaction detail"
        action={
          transaction.receiptAvailable ? (
            <Button asChild>
              <a href={`/api/transactions/${transaction.id}/receipt.pdf`}>
                <Download className="size-4" aria-hidden /> Download receipt
              </a>
            </Button>
          ) : null
        }
      />

      <section className="rounded-2xl border border-border bg-white">
        <div className="border-b border-border px-6 py-6 text-center">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Amount</p>
          <p
            className={`mt-1 text-4xl font-semibold tracking-[-0.03em] ${
              transaction.direction === "IN"
                ? "text-[#0f7a1c]"
                : transaction.direction === "OUT"
                  ? "text-destructive"
                  : "text-foreground"
            }`}
          >
            {signedNaira(transaction.amountMinor, transaction.direction)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{transaction.currency}</p>
        </div>

        <dl className="divide-y divide-border px-6">
          {rows.map((row) => (
            <div key={row.label} className="grid gap-1 py-3 sm:grid-cols-[200px_1fr] sm:gap-4">
              <dt className="text-sm text-muted-foreground">{row.label}</dt>
              <dd className="text-sm">{row.value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap gap-3 border-t border-border px-6 py-4">
          {transaction.executionId ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/splits/${transaction.executionId}`}>
                View split execution <ExternalLink className="size-3.5" aria-hidden />
              </Link>
            </Button>
          ) : null}
          {transaction.transferId ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              Transfer ref: <span className="font-mono">{transaction.transferId.slice(0, 18)}</span>
            </span>
          ) : null}
        </div>
      </section>

      <p className="mt-4 text-xs text-muted-foreground">
        Receipts are available for completed salary credits and beneficiary transfers. The
        transaction record itself is immutable.
      </p>
    </div>
  );
}
