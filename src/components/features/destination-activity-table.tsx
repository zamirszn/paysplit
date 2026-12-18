import Link from "next/link";
import { ChevronRight } from "lucide-react";

import type { BeneficiaryView } from "@/server/services/beneficiaries";
import type { TransactionView } from "@/server/services/transactions";
import type { WalletView } from "@/server/services/wallets";
import { lagosMonthKey } from "@/core/time";
import { dateLabel, dateTimeLabel, signedNaira } from "@/lib/format";
import { CategoryChip } from "@/components/app/category";
import { StatusPill } from "@/components/app/status-pill";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CategoryGlyph, CategorySquare } from "./destination-visuals";

export type ActivityFlow = "in" | "out";

/**
 * Display flow for the wallet activity feed. The API reports wallet movements
 * as INTERNAL; the Figma feed shows allocations out of salary as negative and
 * moves back to salary as positive.
 */
export function activityFlow(transaction: TransactionView): ActivityFlow | "internal" {
  if (transaction.direction === "IN") return "in";
  if (transaction.direction === "OUT") return "out";
  if (transaction.type === "WALLET_ALLOCATION") return "out";
  if (transaction.type === "WALLET_TO_SALARY") return "in";
  return "internal";
}

function amountDisplay(transaction: TransactionView): { text: string; className: string } {
  const flow = activityFlow(transaction);
  if (flow === "in") {
    return {
      text: signedNaira(transaction.amountMinor, "IN"),
      className: transaction.direction === "INTERNAL" ? "text-primary" : "text-[#0f7a1c]",
    };
  }
  if (flow === "out") {
    return {
      text: signedNaira(transaction.amountMinor, "OUT"),
      className: transaction.direction === "OUT" ? "text-destructive" : "text-primary",
    };
  }
  return {
    text: signedNaira(transaction.amountMinor, transaction.direction),
    className: "text-primary",
  };
}

export function transactionCategory(
  transaction: TransactionView,
  wallets: WalletView[],
  beneficiaries: BeneficiaryView[],
): string {
  if (
    transaction.type === "SALARY_RECEIVED" ||
    transaction.type === "WALLET_TO_SALARY" ||
    transaction.type === "REFUND_OR_REVERSAL"
  ) {
    return "SALARY";
  }
  if (transaction.type === "FEE") return "BILLS";

  if (transaction.walletId) {
    const wallet = wallets.find((item) => item.id === transaction.walletId);
    if (wallet) return wallet.category;
  }
  if (transaction.beneficiaryId) {
    const beneficiary = beneficiaries.find((item) => item.id === transaction.beneficiaryId);
    if (beneficiary) return beneficiary.category;
  }
  if (transaction.walletId) return transaction.type === "WALLET_ALLOCATION" ? "SAVINGS" : "OTHER";
  if (transaction.beneficiaryId) return "FAMILY";
  return "OTHER";
}

function destinationDisplay(transaction: TransactionView): string {
  switch (transaction.type) {
    case "SALARY_RECEIVED":
      return "Split from Salary";
    case "WALLET_TO_SALARY":
    case "REFUND_OR_REVERSAL":
      return "Salary Account";
    case "WALLET_ALLOCATION": {
      const label = transaction.destination.label;
      return label.toLowerCase().endsWith("wallet") ? label : `${label} Wallet`;
    }
    default:
      return transaction.destination.label || "Transaction";
  }
}

export interface WalletActivityTableProps {
  transactions: TransactionView[];
  wallets?: WalletView[];
  beneficiaries?: BeneficiaryView[];
}

export function WalletActivityTable({
  transactions,
  wallets = [],
  beneficiaries = [],
}: WalletActivityTableProps) {
  return (
    <>
      {/* Mobile: month-grouped list rows matching the 390px frames. */}
      <div className="md:hidden">
        {groupByMonth(transactions).map((group) => (
          <section key={group.key} aria-label={group.label}>
            <h3 className="border-b border-border/70 px-4 pb-2 pt-4 text-sm font-medium text-foreground">
              {group.label}
            </h3>
            <ul className="divide-y divide-border/70">
              {group.items.map((transaction) => {
                const category = transactionCategory(transaction, wallets, beneficiaries);
                const amount = amountDisplay(transaction);
                return (
                  <li key={transaction.id}>
                    <Link
                      href={`/transactions/${transaction.id}`}
                      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
                    >
                      <CategorySquare category={category} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {destinationDisplay(transaction)}
                        </span>
                        <span className="mt-0.5 block text-xs text-[#555653]">
                          {dateLabel(transaction.createdAt)}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className={`text-sm font-semibold tabular-nums ${amount.className}`}>
                          {amount.text}
                        </span>
                        <StatusPill status={transaction.status} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {/* Desktop: full activity table matching the web frames. */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">Reference</TableHead>
              <TableHead>Destination</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="w-12 pr-5">
                <span className="sr-only">Open transaction</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((transaction) => {
              const category = transactionCategory(transaction, wallets, beneficiaries);
              const amount = amountDisplay(transaction);
              return (
                <TableRow key={transaction.id} className="group">
                  <TableCell className="py-4 pl-5 text-xs text-[#555653]">
                    <span
                      className="block max-w-[170px] truncate font-mono"
                      title={transaction.reference}
                    >
                      {transaction.reference}
                    </span>
                  </TableCell>
                  <TableCell className="py-4">
                    <Link
                      href={`/transactions/${transaction.id}`}
                      className="inline-flex min-h-11 items-center gap-2 rounded-md font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      <CategoryGlyph category={category} />
                      <span className="max-w-[210px] truncate">
                        {destinationDisplay(transaction)}
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className="py-4">
                    <CategoryChip category={category} />
                  </TableCell>
                  <TableCell className="py-4 text-[#555653]">
                    {dateTimeLabel(transaction.createdAt)}
                  </TableCell>
                  <TableCell className="py-4">
                    <StatusPill status={transaction.status} />
                  </TableCell>
                  <TableCell
                    className={`py-4 text-right font-medium tabular-nums ${amount.className}`}
                  >
                    {amount.text}
                  </TableCell>
                  <TableCell className="py-2 pr-4 text-right">
                    <Link
                      href={`/transactions/${transaction.id}`}
                      aria-label={`Open transaction ${transaction.reference}`}
                      className="inline-flex size-11 items-center justify-center rounded-md text-[#7c7c7c] transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      <ChevronRight className="size-4" aria-hidden />
                    </Link>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

const monthFormatter = new Intl.DateTimeFormat("en-NG", {
  month: "long",
  year: "numeric",
  timeZone: "Africa/Lagos",
});

function groupByMonth(
  transactions: TransactionView[],
): Array<{ key: string; label: string; items: TransactionView[] }> {
  const groups: Array<{ key: string; label: string; items: TransactionView[] }> = [];
  for (const transaction of transactions) {
    const date = new Date(transaction.createdAt);
    const key = Number.isNaN(date.getTime()) ? "unknown" : lagosMonthKey(date);
    let group = groups.find((item) => item.key === key);
    if (!group) {
      group = {
        key,
        label: Number.isNaN(date.getTime()) ? "Activity" : monthFormatter.format(date),
        items: [],
      };
      groups.push(group);
    }
    group.items.push(transaction);
  }
  return groups;
}
