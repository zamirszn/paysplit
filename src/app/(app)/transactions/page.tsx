export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Download,
  ReceiptText,
  Search,
  SlidersHorizontal,
} from "lucide-react";

import {
  currentLagosMonth,
  lagosDateKey,
} from "@/core/time";
import { ValidationError } from "@/server/services/errors";
import { getTransactionService } from "@/server/services/transactions";
import type { TransactionType } from "@/server/services/transactions";
import { requirePageUser } from "@/server/auth/page-session";
import { dateLabel } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { TransactionTable } from "@/components/features/transaction-table";
import { TransactionMobileList } from "@/components/features/transaction-mobile-list";
import { TransactionPagination } from "@/components/features/transaction-pagination";
import { loadCategoryMaps } from "@/components/features/transaction-category-data";

const TYPE_TABS: Array<{
  key: string;
  label: string;
  mobileLabel: string;
  type?: TransactionType;
}> = [
  { key: "all", label: "All", mobileLabel: "All" },
  { key: "wallet", label: "Wallet", mobileLabel: "Wallets", type: "WALLET_ALLOCATION" },
  {
    key: "beneficiary",
    label: "Beneficiary",
    mobileLabel: "Transfer",
    type: "BENEFICIARY_TRANSFER",
  },
];

const TRANSACTION_TYPES = [
  "SALARY_RECEIVED",
  "WALLET_ALLOCATION",
  "BENEFICIARY_TRANSFER",
  "WALLET_TO_SALARY",
  "REFUND_OR_REVERSAL",
  "FEE",
  "ADJUSTMENT",
] as const;

const TRANSACTION_STATUSES = [
  "SUCCESS",
  "PENDING",
  "FAILED",
  "REVERSED",
  "UNCERTAIN",
] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function validDate(value: string | undefined): string | undefined {
  if (!value || !DATE_RE.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00+01:00`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return lagosDateKey(parsed) === value ? value : undefined;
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

  const q = param(params.q)?.trim().slice(0, 120) || undefined;
  const typeParam = param(params.type);
  const type = TRANSACTION_TYPES.find((value) => value === typeParam);
  const statusParam = param(params.status);
  const status = TRANSACTION_STATUSES.find((value) => value === statusParam);
  const from = validDate(param(params.from));
  const to = validDate(param(params.to));
  const walletIdRaw = param(params.walletId);
  const walletId = walletIdRaw && UUID_RE.test(walletIdRaw) ? walletIdRaw : undefined;
  const beneficiaryIdRaw = param(params.beneficiaryId);
  const beneficiaryId =
    beneficiaryIdRaw && UUID_RE.test(beneficiaryIdRaw) ? beneficiaryIdRaw : undefined;

  const trailRaw = param(params.trail) ?? param(params.cursor);
  const trail = trailRaw ? trailRaw.split(",").filter(Boolean) : [];
  const cursor = trail.at(-1);

  const base: Record<string, string | undefined> = {
    q,
    type,
    status,
    from,
    to,
    walletId,
    beneficiaryId,
  };

  let list;
  try {
    list = await getTransactionService().list(user.id, {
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
  } catch (error) {
    if (error instanceof ValidationError && trail.length > 0) {
      redirect(buildQuery(base, { trail: undefined }));
    }
    throw error;
  }

  const { walletCategories, beneficiaryCategories } = await loadCategoryMaps(user.id);

  const current = currentLagosMonth();
  const monthFrom = lagosDateKey(current.from);
  const monthTo = lagosDateKey(new Date(current.to.getTime() - 1));
  const exportHref = `/api/statements?from=${from ?? monthFrom}&to=${to ?? monthTo}&format=csv`;

  const page = trail.length + 1;
  const previousHref =
    trail.length > 0
      ? buildQuery(base, {
          trail: trail.slice(0, -1).join(",") || undefined,
        })
      : undefined;
  const nextHref = list.nextCursor
    ? buildQuery(base, { trail: [...trail, list.nextCursor].join(",") })
    : undefined;

  const periodLabel =
    from || to
      ? `${from ? dateLabel(from) : "the beginning"} – ${to ? dateLabel(to) : "today"}`
      : undefined;
  const hasFilters = Boolean(q || type || status || from || to || walletId || beneficiaryId);

  const activeTab = TYPE_TABS.find((tab) =>
    tab.key === "all" ? !type : tab.type === type,
  )?.key;

  return (
    <div>
      <PageHeader
        title="Transactions"
        crumbs={[{ label: "Transactions" }]}
        action={
          <span className="hidden lg:inline-flex">
            <Button asChild className="h-11">
              <a href={exportHref}>
                <Download className="size-4" aria-hidden /> Export Statement CSV
              </a>
            </Button>
          </span>
        }
      />

      <section className="rounded-2xl border border-border bg-white">
        <div className="flex flex-col gap-3 border-b border-border px-4 py-4 lg:flex-row lg:items-center lg:justify-between lg:px-5">
          <h2 className="hidden text-base font-medium text-foreground lg:block">
            Transaction &amp; Splits History
          </h2>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:justify-end lg:gap-2">
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <form
                action="/transactions"
                method="get"
                className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none"
                role="search"
              >
                {type ? <input type="hidden" name="type" value={type} /> : null}
                {status ? <input type="hidden" name="status" value={status} /> : null}
                {from ? <input type="hidden" name="from" value={from} /> : null}
                {to ? <input type="hidden" name="to" value={to} /> : null}
                {walletId ? <input type="hidden" name="walletId" value={walletId} /> : null}
                {beneficiaryId ? (
                  <input type="hidden" name="beneficiaryId" value={beneficiaryId} />
                ) : null}
                <Label htmlFor="transaction-search" className="sr-only">
                  Search transactions
                </Label>
                <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#555653]"
                    aria-hidden
                  />
                  <Input
                    id="transaction-search"
                    name="q"
                    type="search"
                    defaultValue={q ?? ""}
                    placeholder="Search"
                    className="h-11 w-full rounded-lg pl-9"
                  />
                </div>
              </form>

              <details className="relative shrink-0">
                <summary className="flex h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-sm text-[#414141] hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                  <SlidersHorizontal className="size-4" aria-hidden /> Filters
                  {status || from || to ? (
                    <span className="ml-0.5 grid size-5 place-items-center rounded-full bg-primary text-[10px] font-semibold text-white">
                      {(status ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0)}
                    </span>
                  ) : null}
                </summary>
                <form
                  action="/transactions"
                  method="get"
                  className="absolute right-0 z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded-xl border border-border bg-white p-4 shadow-lg"
                >
                  {q ? <input type="hidden" name="q" value={q} /> : null}
                  {type ? <input type="hidden" name="type" value={type} /> : null}
                  {walletId ? <input type="hidden" name="walletId" value={walletId} /> : null}
                  {beneficiaryId ? (
                    <input type="hidden" name="beneficiaryId" value={beneficiaryId} />
                  ) : null}
                  <div>
                    <Label htmlFor="status" className="mb-1 block text-xs">Status</Label>
                    <Select id="status" name="status" defaultValue={status ?? ""}>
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
                      <Input
                        id="from"
                        name="from"
                        type="date"
                        defaultValue={from ?? ""}
                        className="h-11"
                      />
                    </div>
                    <div>
                      <Label htmlFor="to" className="mb-1 block text-xs">To</Label>
                      <Input
                        id="to"
                        name="to"
                        type="date"
                        defaultValue={to ?? ""}
                        className="h-11"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" asChild className="h-11">
                      <Link href="/transactions">Reset</Link>
                    </Button>
                    <Button type="submit" size="sm" className="h-11">Apply</Button>
                  </div>
                </form>
              </details>
            </div>

            <div className="flex items-center justify-between gap-2 lg:justify-end">
              <nav
                aria-label="Transaction type"
                className="inline-flex rounded-lg border border-border bg-white p-1"
              >
                {TYPE_TABS.map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <Link
                      key={tab.key}
                      href={buildQuery(base, { type: tab.type, trail: undefined })}
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex h-9 items-center rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                        active
                          ? "bg-secondary text-foreground"
                          : "text-[#555653] hover:text-foreground"
                      }`}
                    >
                      <span className="sm:hidden">{tab.mobileLabel}</span>
                      <span className="hidden sm:inline">{tab.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <a
                href={exportHref}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden"
              >
                <Download className="size-4" aria-hidden />
                Export
              </a>
            </div>
          </div>
        </div>

        {list.transactions.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={hasFilters ? Search : ReceiptText}
              title={hasFilters ? "No transactions match your filters" : "No transactions yet"}
              description={
                hasFilters
                  ? "Try a different search or clear the filters to see your full history."
                  : "Your salary splits and transfers will appear here."
              }
              action={
                hasFilters ? (
                  <Button asChild size="sm" variant="outline" className="h-11">
                    <Link href="/transactions">Clear filters</Link>
                  </Button>
                ) : (
                  <Button asChild size="sm" variant="outline" className="h-11">
                    <Link href="/dashboard">Go to dashboard</Link>
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden p-2 lg:block">
              <div className="overflow-hidden rounded-xl border border-border">
                <TransactionTable
                  transactions={list.transactions}
                  walletCategories={walletCategories}
                  beneficiaryCategories={beneficiaryCategories}
                />
              </div>
            </div>
            <div className="bg-surface px-4 py-5 lg:hidden">
              <TransactionMobileList
                transactions={list.transactions}
                walletCategories={walletCategories}
                beneficiaryCategories={beneficiaryCategories}
              />
            </div>
            <TransactionPagination
              shown={list.transactions.length}
              page={page}
              hasPrevious={trail.length > 0}
              hasNext={Boolean(list.nextCursor)}
              previousHref={previousHref}
              nextHref={nextHref}
              periodLabel={periodLabel}
            />
          </>
        )}
      </section>
    </div>
  );
}
