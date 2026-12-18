export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, ExternalLink } from "lucide-react";

import { currentLagosMonth, lagosDateKey } from "@/core/time";
import { getTransactionService } from "@/server/services/transactions";
import type { TransactionType } from "@/server/services/transactions";
import { NotFoundError } from "@/server/services/errors";
import { requirePageUser } from "@/server/auth/page-session";
import { dateTimeLabel, humanise, naira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { Button } from "@/components/ui/button";
import { resolveTransactionCategory, TransactionCategoryChip } from "@/components/features/transaction-category";
import { loadCategoryMaps } from "@/components/features/transaction-category-data";

const DESTINATION_TYPE_LABEL: Record<string, string> = {
  WALLET: "Wallet",
  BENEFICIARY: "Beneficiary",
  SALARY_ACCOUNT: "Salary account",
  EXTERNAL: "External",
  SYSTEM: "System",
};

const AMOUNT_CAPTION: Record<TransactionType, string> = {
  SALARY_RECEIVED: "Total Received Amount",
  BENEFICIARY_TRANSFER: "Total Disbursed Amount",
  WALLET_ALLOCATION: "Amount Allocated",
  WALLET_TO_SALARY: "Amount Moved to Salary",
  REFUND_OR_REVERSAL: "Amount Returned",
  FEE: "Fee Amount",
  ADJUSTMENT: "Adjustment Amount",
};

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

  const { walletCategories, beneficiaryCategories } = await loadCategoryMaps(user.id);
  const category = resolveTransactionCategory(
    transaction,
    walletCategories,
    beneficiaryCategories,
  );

  const month = currentLagosMonth(new Date(transaction.createdAt));
  const statementFrom = lagosDateKey(month.from);
  const statementTo = lagosDateKey(new Date(month.to.getTime() - 1));
  const statementHref = `/api/statements?from=${statementFrom}&to=${statementTo}&format=csv`;

  const destinationType = DESTINATION_TYPE_LABEL[transaction.destination.kind] ?? "Internal";
  const destinationMeta = [
    transaction.destination.bankName,
    transaction.destination.accountLast4
      ? `ending ${transaction.destination.accountLast4}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const extraRows: Array<{ label: string; value: React.ReactNode }> = [
    { label: "Source", value: transaction.source.label },
    { label: "Description", value: transaction.description },
    { label: "Transaction type", value: humanise(transaction.type) },
  ];
  if (transaction.providerReference) {
    extraRows.push({
      label: "Provider reference",
      value: <span className="font-mono text-xs">{transaction.providerReference}</span>,
    });
  }
  if (transaction.feeMinor && transaction.feeMinor !== "0") {
    extraRows.push({ label: "Provider fee", value: naira(transaction.feeMinor) });
  }
  if (transaction.failureReason) {
    extraRows.push({
      label: "Failure reason",
      value: <span className="text-destructive">{humanise(transaction.failureReason)}</span>,
    });
  }
  if (transaction.rule) {
    extraRows.push({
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
      <Link
        href="/transactions"
        className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#414141] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to transactions
      </Link>

      <PageHeader
        title="Transaction Details"
        crumbs={[{ label: "Transactions", href: "/transactions" }, { label: "Details" }]}
        action={
          <div className="flex flex-wrap gap-2">
            {transaction.receiptAvailable ? (
              <Button asChild className="h-11">
                <a href={`/api/transactions/${transaction.id}/receipt.pdf`}>
                  <Download className="size-4" aria-hidden /> Download receipt
                </a>
              </Button>
            ) : null}
            <Button
              asChild
              variant={transaction.receiptAvailable ? "outline" : "default"}
              className="h-11"
            >
              <a href={statementHref}>
                <Download className="size-4" aria-hidden /> Export Statement CSV
              </a>
            </Button>
          </div>
        }
      />

      <section
        className="overflow-hidden rounded-2xl border border-border bg-white"
        aria-label="Transaction receipt"
      >
        <div className="border-b border-border px-6 py-7 text-center">
          <div className="mb-4 flex justify-start lg:justify-center">
            <TransactionCategoryChip category={category} />
          </div>
          <p className="text-sm text-[#555653]">{AMOUNT_CAPTION[transaction.type]}</p>
          <p className="mt-1 break-words text-4xl font-semibold tracking-[-0.03em] text-foreground">
            {naira(transaction.amountMinor, transaction.currency)}
          </p>
          <div className="mt-3 flex justify-center">
            <StatusPill status={transaction.status} />
          </div>
        </div>

        <dl className="flex flex-col px-6 py-2">
          <div className="order-2 flex items-start justify-between gap-6 border-t border-border py-3.5 lg:order-1 lg:border-t-0">
            <dt className="shrink-0 text-[13px] text-[#555653]">
              <span className="lg:hidden">Recipient/Destination</span>
              <span className="hidden lg:inline">Recipient / Destination</span>
            </dt>
            <dd className="min-w-0 text-right">
              <span className="block break-words text-sm font-medium">
                {transaction.destination.label}
              </span>
              {destinationMeta ? (
                <span className="mt-0.5 block text-xs text-[#555653]">{destinationMeta}</span>
              ) : null}
            </dd>
          </div>
          <div className="order-4 flex items-center justify-between gap-6 border-t border-border py-3.5 lg:order-2">
            <dt className="text-[13px] text-[#555653]">Destination Type</dt>
            <dd className="text-sm font-medium">{destinationType}</dd>
          </div>
          <div className="order-3 flex items-center justify-between gap-6 border-t border-border py-3.5 lg:order-3">
            <dt className="text-[13px] text-[#555653]">
              <span className="lg:hidden">Time Stamp</span>
              <span className="hidden lg:inline">Timestamp</span>
            </dt>
            <dd className="text-right text-sm font-medium">{dateTimeLabel(transaction.createdAt)}</dd>
          </div>
          <div className="order-1 flex items-center justify-between gap-6 py-3.5 lg:order-4 lg:border-t lg:border-border">
            <dt className="text-[13px] text-[#555653]">Settlement Reference</dt>
            <dd className="break-all text-right font-mono text-xs font-medium">
              Ref: {transaction.reference}
            </dd>
          </div>
        </dl>

        <dl className="divide-y divide-border border-t border-border px-6 py-2">
          {extraRows.map((row) => (
            <div key={row.label} className="grid gap-1 py-3 sm:grid-cols-[200px_1fr] sm:gap-4">
              <dt className="text-[13px] text-[#555653]">{row.label}</dt>
              <dd className="break-words text-sm">{row.value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap items-center gap-3 border-t border-border px-6 py-4">
          {transaction.executionId ? (
            <Button asChild variant="outline" size="sm" className="h-11">
              <Link href={`/splits/${transaction.executionId}`}>
                View split execution <ExternalLink className="size-3.5" aria-hidden />
              </Link>
            </Button>
          ) : null}
          {transaction.transferId ? (
            <span className="inline-flex items-center gap-1 text-xs text-[#555653]">
              Transfer ref: <span className="font-mono">{transaction.transferId.slice(0, 18)}</span>
            </span>
          ) : null}
        </div>
      </section>

      <p className="mt-4 text-xs text-[#555653]">
        Receipts are available for completed salary credits and beneficiary transfers. The
        transaction record itself is immutable.
      </p>
    </div>
  );
}
