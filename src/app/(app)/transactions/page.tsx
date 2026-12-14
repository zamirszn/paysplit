export const instant = false;

import Link from "next/link";
import { ArrowLeft, Download, Search, SlidersHorizontal } from "lucide-react";

import { currentLagosMonth, lagosDateKey } from "@/core/time";
import { getTransactionService } from "@/server/services/transactions";
import type { TransactionType } from "@/server/services/transactions";
import { requirePageUser } from "@/server/auth/page-session";
import { dateTimeLabel, signedNaira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";


const TYPE_TABS: Array<{ key: string; label: string; type?: TransactionType }> = [
  { key: "all", label: "All" },
  { key: "wallet", label: "Wallet", type: "WALLET_ALLOCATION" },
  { key: "beneficiary", label: "Beneficiary", type: "BENEFICIARY_TRANSFER" },
];

function param(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function buildQuery(
  base: Record<string, string | undefined>,
  overrides: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...base, ...overrides })) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/transactions?${query}` : "/transactions";
}

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePageUser("/transactions");
  const params = await searchParams;

  const q = param(params.q);
  const typeParam = param(params.type);
  const statusParam = param(params.status);
  const from = param(params.from);
  const to = param(params.to);
  const cursor = param(params.cursor);
  const walletId = param(params.walletId);
  const beneficiaryId = param(params.beneficiaryId);

  const type = (
    ["SALARY_RECEIVED", "WALLET_ALLOCATION", "BENEFICIARY_TRANSFER", "WALLET_TO_SALARY", "REFUND_OR_REVERSAL", "FEE", "ADJUSTMENT"] as const
  ).find((value) => value === typeParam);
  const status = (
    ["SUCCESS", "PENDING", "FAILED", "REVERSED", "UNCERTAIN"] as const
  ).find((value) => value === statusParam);

  const list = await getTransactionService().list(user.id, {
    limit: 20,
    ...(type ? { type } : {}),
    ...(status ? { status } : {}),
    ...(walletId ? { walletId } : {}),
    ...(beneficiaryId ? { beneficiaryId } : {}),
    ...(from ? { from: new Date(`${from}T00:00:00+01:00`) } : {}),
    ...(to ? { to: new Date(`${to}T23:59:59.999+01:00`) } : {}),
    ...(q ? { q } : {}),
    ...(cursor ? { cursor } : {}),
  });

  const current = currentLagosMonth();
  const monthFrom = lagosDateKey(current.from);
  const monthTo = lagosDateKey(new Date(current.to.getTime() - 1));
  const base = { q, type: typeParam, status: statusParam, from, to, walletId, beneficiaryId };
  const exportHref = `/api/statements?from=${from ?? monthFrom}&to=${to ?? monthTo}&format=csv`;

  return (
    <div>
      <PageHeader
        title="Transactions"
        action={
          <Button asChild>
            <a href={exportHref}>
              <Download className="size-4" aria-hidden /> Export statement CSV
            </a>
          </Button>
        }
      />

      <section className="rounded-2xl border border-border bg-white">
        <div className="flex flex-col gap-4 border-b border-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="text-sm font-medium">Transaction &amp; Splits History</h2>

          <div className="flex flex-wrap items-center gap-2">
            <form action="/transactions" method="get" className="flex flex-wrap items-center gap-2" role="search">
              {typeParam ? <input type="hidden" name="type" value={typeParam} /> : null}
              {statusParam ? <input type="hidden" name="status" value={statusParam} /> : null}
              {from ? <input type="hidden" name="from" value={from} /> : null}
              {to ? <input type="hidden" name="to" value={to} /> : null}
              <Label htmlFor="transaction-search" className="sr-only">
                Search transactions
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-500" aria-hidden />
                <Input
                  id="transaction-search"
                  name="q"
                  defaultValue={q ?? ""}
                  placeholder="Search"
                  className="h-10 w-full pl-9 sm:w-56"
                />
              </div>
              <Button type="submit" variant="outline" size="sm" className="h-10">
                Search
              </Button>
            </form>

            <details className="relative">
              <summary className="flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-md border border-border bg-white px-3 text-sm hover:bg-surface [&::-webkit-details-marker]:hidden">
                <SlidersHorizontal className="size-4" aria-hidden /> Filters
              </summary>
              <form
                action="/transactions"
                method="get"
                className="absolute right-0 z-20 mt-2 w-72 space-y-3 rounded-xl border border-border bg-white p-4 shadow-lg"
              >
                {q ? <input type="hidden" name="q" value={q} /> : null}
                {typeParam ? <input type="hidden" name="type" value={typeParam} /> : null}
                <div>
                  <Label htmlFor="status" className="mb-1 block text-xs">Status</Label>
                  <Select id="status" name="status" defaultValue={statusParam ?? ""}>
                    <option value="">Any status</option>
                    <option value="SUCCESS">Success</option>
                    <option value="PENDING">Pending</option>
                    <option value="FAILED">Failed</option>
                    <option value="REVERSED">Reversed</option>
                    <option value="UNCERTAIN">Uncertain</option>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label htmlFor="from" className="mb-1 block text-xs">From</Label>
                    <Input id="from" name="from" type="date" defaultValue={from ?? ""} />
                  </div>
                  <div>
                    <Label htmlFor="to" className="mb-1 block text-xs">To</Label>
                    <Input id="to" name="to" type="date" defaultValue={to ?? ""} />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="/transactions">Reset</Link>
                  </Button>
                  <Button type="submit" size="sm">Apply</Button>
                </div>
              </form>
            </details>

            <div className="inline-flex rounded-md border border-border bg-white p-0.5" role="tablist" aria-label="Transaction type">
              {TYPE_TABS.map((tab) => {
                const active = (tab.type ?? undefined) === type;
                return (
                  <Link
                    key={tab.key}
                    href={buildQuery(base, { type: tab.type, cursor: undefined })}
                    role="tab"
                    aria-selected={active}
                    className={`rounded px-3 py-1.5 text-xs font-medium ${
                      active ? "bg-secondary text-foreground" : "text-[#5f5f5f] hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {list.transactions.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Search}
              title="No transactions found"
              description="Salary credits, wallet allocations and transfers will appear here. Try clearing the filters."
              action={
                <Button asChild size="sm" variant="outline">
                  <Link href="/transactions">Clear filters</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Destination</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead><span className="sr-only">Open</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.transactions.map((transaction) => (
                  <TableRow key={transaction.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      <span title={transaction.reference}>{transaction.reference.slice(0, 18)}</span>
                    </TableCell>
                    <TableCell>
                      <Link href={`/transactions/${transaction.id}`} className="font-medium hover:underline">
                        {transaction.destination.label}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{transaction.description}</TableCell>
                    <TableCell className="text-muted-foreground">{dateTimeLabel(transaction.createdAt)}</TableCell>
                    <TableCell><StatusPill status={transaction.status} /></TableCell>
                    <TableCell
                      className={`text-right font-medium ${
                        transaction.direction === "IN"
                          ? "text-[#0f7a1c]"
                          : transaction.direction === "OUT"
                            ? "text-destructive"
                            : "text-primary"
                      }`}
                    >
                      {signedNaira(transaction.amountMinor, transaction.direction)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link href={`/transactions/${transaction.id}`} aria-label={`View transaction ${transaction.reference}`} className="text-gray-500 hover:text-foreground">
                        <ArrowLeft className="size-4 rotate-180" aria-hidden />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
              <span>
                Showing {list.transactions.length} transaction{list.transactions.length === 1 ? "" : "s"}
                {from || to ? ` from ${from ?? "the beginning"} to ${to ?? "today"}` : ""}
              </span>
              {list.nextCursor ? (
                <Link
                  href={buildQuery(base, { cursor: list.nextCursor })}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  Next page <ArrowLeft className="size-3.5 rotate-180" aria-hidden />
                </Link>
              ) : (
                <span>End of history</span>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
