import Link from "next/link";

import { lagosMonthKey, monthLabel } from "@/core/time";
import { dateLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TransactionView } from "@/server/services/transactions";
import { StatusPill } from "@/components/app/status-pill";
import {
  resolveTransactionCategory,
  TransactionCategoryIcon,
} from "./transaction-category";
import { transactionAmountDisplay } from "./transaction-format";

function monthHeading(createdAt: string): string {
  const key = lagosMonthKey(new Date(createdAt));
  const [yearText, monthText] = key.split("-");
  const year = Number(yearText);
  const monthIndex = Number(monthText) - 1;
  if (!Number.isInteger(year) || Number.isNaN(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    return key;
  }
  return monthLabel(year, monthIndex);
}

export function TransactionMobileList({
  transactions,
  walletCategories,
  beneficiaryCategories,
}: {
  transactions: TransactionView[];
  walletCategories: ReadonlyMap<string, string>;
  beneficiaryCategories: ReadonlyMap<string, string>;
}) {
  const groups = new Map<string, TransactionView[]>();
  for (const transaction of transactions) {
    const heading = monthHeading(transaction.createdAt);
    const list = groups.get(heading) ?? [];
    list.push(transaction);
    groups.set(heading, list);
  }

  return (
    <div className="space-y-6">
      {Array.from(groups.entries()).map(([heading, items]) => (
        <section key={heading} aria-label={heading}>
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-[#555653]">
            {heading}
          </h2>
          <ul className="space-y-2.5">
            {items.map((transaction) => {
              const category = resolveTransactionCategory(
                transaction,
                walletCategories,
                beneficiaryCategories,
              );
              const amount = transactionAmountDisplay(transaction);
              return (
                <li key={transaction.id}>
                  <Link
                    href={`/transactions/${transaction.id}`}
                    className="flex min-h-16 items-center gap-3 rounded-xl border border-border bg-white px-3 py-3 transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <TransactionCategoryIcon category={category} variant="tile" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {transaction.destination.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-[#555653]">
                        {dateLabel(transaction.createdAt)}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className={cn("text-sm font-semibold tabular-nums", amount.className)}>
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
  );
}
