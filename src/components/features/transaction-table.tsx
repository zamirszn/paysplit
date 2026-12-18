import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { dateTimeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TransactionView } from "@/server/services/transactions";
import { StatusPill } from "@/components/app/status-pill";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  resolveTransactionCategory,
  TransactionCategoryChip,
  TransactionCategoryIcon,
} from "./transaction-category";
import { transactionAmountDisplay } from "./transaction-format";

export function TransactionTable({
  transactions,
  walletCategories,
  beneficiaryCategories,
}: {
  transactions: TransactionView[];
  walletCategories: ReadonlyMap<string, string>;
  beneficiaryCategories: ReadonlyMap<string, string>;
}) {
  return (
    <Table className="min-w-[860px]">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Reference</TableHead>
          <TableHead>Destination</TableHead>
          <TableHead>Category</TableHead>
          <TableHead>Date</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="w-12">
            <span className="sr-only">Open transaction</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {transactions.map((transaction) => {
          const category = resolveTransactionCategory(
            transaction,
            walletCategories,
            beneficiaryCategories,
          );
          const amount = transactionAmountDisplay(transaction);
          const href = `/transactions/${transaction.id}`;

          return (
            <TableRow key={transaction.id}>
              <TableCell className="font-mono text-xs text-[#323232]">
                <span title={transaction.reference}>{transaction.reference}</span>
              </TableCell>
              <TableCell className="max-w-[320px]">
                <Link
                  href={href}
                  aria-label={`View transaction ${transaction.reference}: ${transaction.destination.label}`}
                  className="flex items-center gap-2.5 rounded-md text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <TransactionCategoryIcon category={category} />
                  <span className="truncate">{transaction.destination.label}</span>
                </Link>
              </TableCell>
              <TableCell>
                <TransactionCategoryChip category={category} />
              </TableCell>
              <TableCell className="text-[#414141]">
                {dateTimeLabel(transaction.createdAt)}
              </TableCell>
              <TableCell>
                <StatusPill status={transaction.status} />
              </TableCell>
              <TableCell
                className={cn("text-right text-sm font-semibold tabular-nums", amount.className)}
              >
                {amount.text}
              </TableCell>
              <TableCell className="text-right">
                <span
                  aria-hidden
                  className="inline-grid size-9 place-items-center rounded-full text-[#555653]"
                >
                  <ChevronRight className="size-4" />
                </span>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
