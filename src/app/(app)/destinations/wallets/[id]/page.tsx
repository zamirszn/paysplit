export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  History,
  Plus,
  RotateCw,
  Search,
} from "lucide-react";

import { getTransactionService } from "@/server/services/transactions";
import { getWalletService, type WalletDetailView } from "@/server/services/wallets";
import { NotFoundError } from "@/server/services/errors";
import { requirePageUser } from "@/server/auth/page-session";
import { bpsToPercent, bpsToPercentNumber, dateLabel, naira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
import { MoveToSalaryForm } from "@/components/features/move-to-salary-form";
import { WalletActivityTable } from "@/components/features/destination-activity-table";
import {
  categoryVisual,
  WalletTargetProgress,
} from "@/components/features/destination-visuals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const FILTER_TABS = [
  { key: "all", label: "All" },
  { key: "allocated", label: "Allocated" },
  { key: "moved", label: "Moved" },
] as const;

export default async function WalletDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePageUser("/destinations");
  const { id } = await params;
  const query = await searchParams;
  const q = param(query.q)?.trim() || undefined;
  const filterParam = param(query.filter);
  const filter: "all" | "allocated" | "moved" =
    filterParam === "allocated" || filterParam === "moved" ? filterParam : "all";
  const notice = param(query.notice);

  let wallet: WalletDetailView;
  try {
    wallet = await getWalletService().get(user.id, id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const activityList = await getTransactionService().list(user.id, {
    walletId: id,
    limit: 50,
    ...(q ? { q } : {}),
  });

  const filteredActivity = activityList.transactions.filter((transaction) => {
    if (filter === "all") return true;
    if (filter === "allocated") return transaction.type === "WALLET_ALLOCATION";
    return transaction.type === "WALLET_TO_SALARY";
  });
  const activity = filteredActivity.slice(0, 10);
  const hasFilters = Boolean(q) || filter !== "all";
  const visual = categoryVisual(wallet.category);
  const Icon = visual.icon;
  const progress = bpsToPercentNumber(wallet.targetProgressBps);

  function activityHref(nextFilter: "all" | "allocated" | "moved") {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (nextFilter !== "all") search.set("filter", nextFilter);
    const suffix = search.toString();
    return suffix
      ? `/destinations/wallets/${wallet.id}?${suffix}`
      : `/destinations/wallets/${wallet.id}`;
  }

  return (
    <div>
      <PageHeader
        title="Destinations"
        crumbs={[
          { label: "Destinations", href: "/destinations" },
          { label: wallet.name },
        ]}
      />

      <div className="rounded-2xl border border-border bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/destinations?tab=wallets"
              aria-label="Back to destinations"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-white text-foreground transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <ArrowLeft className="size-4" aria-hidden />
            </Link>
            <span
              className={`hidden size-10 shrink-0 place-items-center rounded-xl text-white sm:grid ${visual.tileBg}`}
              aria-hidden
            >
              <Icon className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold tracking-[-0.01em] text-foreground">
                {wallet.name}
              </h1>
              <p className="mt-0.5 text-xs text-[#555653]">
                {visual.label} wallet · Created {dateLabel(wallet.createdAt)}
              </p>
            </div>
          </div>
          <Button asChild className="h-11 rounded-lg px-4 text-sm">
            <a href="#move-to-salary">
              <ArrowRight className="size-4 -rotate-90" aria-hidden /> Move
            </a>
          </Button>
        </div>

        {notice === "created" ? (
          <div
            role="status"
            className="mt-4 flex flex-col gap-2 rounded-xl border border-[#bfe6c5] bg-[#eefbf0] px-4 py-3 text-sm text-[#0f7a1c] sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              Wallet created. Add a split rule to start funding it.
            </span>
            <Link
              href="/rules/new"
              className="inline-flex min-h-11 items-center gap-1 font-medium underline-offset-2 hover:underline sm:min-h-0"
            >
              Create a rule <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        ) : null}

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <section className="rounded-xl border border-[#d9ecfb] bg-gradient-to-b from-[#f5faff] to-[#ebf6fe] p-5">
            <p className="text-xs font-medium text-[#555653]">Available Balance</p>
            <p className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.03em] tabular-nums sm:text-[32px]">
              {naira(wallet.balanceMinor)}
            </p>
            <p className="mt-1 text-xs text-[#555653]">Available in wallet</p>
          </section>

          <section className="rounded-xl border border-[#d9ecfb] bg-gradient-to-b from-[#f5faff] to-[#ebf6fe] p-5">
            <p className="text-xs font-medium text-[#555653]">Goal Progress Target</p>
            <div className="mt-4">
              <WalletTargetProgress value={progress} targetMinor={wallet.targetMinor} />
            </div>
          </section>

          <section className="hidden rounded-xl border border-[#d9ecfb] bg-gradient-to-b from-[#f5faff] to-[#ebf6fe] p-5 xl:block">
            <p className="text-xs font-medium text-[#555653]">Wallet Category</p>
            <p className="mt-2 text-xl font-semibold">{visual.label}</p>
            <p className="mt-1 text-xs text-[#555653]">
              {wallet.description || "Salary slice wallet"}
            </p>
          </section>

          <section className="hidden rounded-xl border border-[#d9ecfb] bg-gradient-to-b from-[#f5faff] to-[#ebf6fe] p-5 xl:block">
            <p className="text-xs font-medium text-[#555653]">Opened</p>
            <p className="mt-2 text-xl font-semibold">{dateLabel(wallet.createdAt)}</p>
            <p className="mt-1 text-xs text-[#555653]">Wallet ID {wallet.id.slice(0, 8)}…</p>
          </section>
        </div>

        {wallet.description ? (
          <p className="mt-4 text-sm text-[#414141] xl:hidden">{wallet.description}</p>
        ) : null}

        <div className="mt-6">
          <h2 className="text-base font-medium">Linked Rule</h2>
          {wallet.rule ? (
            <div className="mt-2 rounded-xl border border-border p-4 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#555653]">Allocation Method/Value</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {wallet.rule.method === "PERCENT"
                    ? `${bpsToPercent(wallet.rule.percentBps)} of salary`
                    : `${naira(wallet.rule.fixedMinor)} per salary`}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#555653]">
                  <span className="font-medium text-foreground">{wallet.rule.name}</span>
                  <StatusPill status={wallet.rule.status} />
                  <span>Priority {wallet.rule.priority}</span>
                </p>
              </div>
              <Button
                asChild
                variant="outline"
                className="mt-3 h-11 w-full rounded-lg border-primary text-primary hover:bg-accent hover:text-primary sm:mt-0 sm:w-auto"
              >
                <Link href={`/rules/${wallet.rule.id}/edit`}>
                  <RotateCw className="size-4" aria-hidden /> Reconfigure Rule
                </Link>
              </Button>
            </div>
          ) : (
            <div className="mt-2 flex flex-col gap-3 rounded-xl border border-dashed border-[#d7d7d7] bg-[#f9f9f9] p-4 text-sm text-[#555653] sm:flex-row sm:items-center sm:justify-between">
              <p>No split rule sends money to this wallet yet.</p>
              <Button asChild className="h-11 rounded-lg">
                <Link href="/rules/new">
                  <Plus className="size-4" aria-hidden /> Create a Rule
                </Link>
              </Button>
            </div>
          )}
        </div>
      </div>

      <section className="mt-6 rounded-2xl border border-border bg-white">
        <div className="border-b border-border px-5 py-4">
          <div className="flex items-center justify-between gap-3 sm:hidden">
            <h2 className="text-base font-medium">Recent Activity</h2>
            <Link
              href={`/transactions?walletId=${wallet.id}`}
              className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
            >
              See all
            </Link>
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <h2 className="hidden text-base font-medium sm:block">
              Wallet Transaction History
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <form
                action={`/destinations/wallets/${wallet.id}`}
                method="get"
                role="search"
                className="min-w-0"
              >
                {filter !== "all" ? <input type="hidden" name="filter" value={filter} /> : null}
                <Label htmlFor="wallet-activity-search" className="sr-only">
                  Search wallet activity
                </Label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7c7c7c]"
                    aria-hidden
                  />
                  <Input
                    id="wallet-activity-search"
                    name="q"
                    type="search"
                    defaultValue={q ?? ""}
                    placeholder="Search"
                    className="h-11 w-full rounded-lg pl-9 text-sm sm:w-44"
                  />
                </div>
                <button type="submit" className="sr-only">
                  Search
                </button>
              </form>
              <div
                className="inline-flex rounded-xl bg-[#f2f3f5] p-1"
                role="tablist"
                aria-label="Wallet activity filter"
              >
                {FILTER_TABS.map((item) => {
                  const active = filter === item.key;
                  return (
                    <Link
                      key={item.key}
                      href={activityHref(item.key)}
                      role="tab"
                      aria-selected={active}
                      className={`inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
                        active
                          ? "bg-white text-foreground shadow-sm"
                          : "text-[#555653] hover:text-foreground"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {activity.length === 0 ? (
          <div className="p-5">
            {hasFilters ? (
              <EmptyState
                icon={Search}
                title="No matching activity"
                description="Try a different search term or choose another activity filter."
                action={
                  <Button asChild size="sm" variant="outline" className="h-11 rounded-lg">
                    <Link href={`/destinations/wallets/${wallet.id}`}>Clear filters</Link>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={History}
                title="No activity yet"
                description="Allocations into this wallet and moves back to salary will appear here."
              />
            )}
          </div>
        ) : (
          <WalletActivityTable transactions={activity} wallets={[wallet]} />
        )}

        <div className="flex flex-col gap-1 border-t border-border px-5 py-3 text-xs text-[#555653] sm:flex-row sm:items-center sm:justify-between">
          <span>
            Showing {activity.length} activity {activity.length === 1 ? "entry" : "entries"}
            {filter !== "all"
              ? ` · ${filter === "allocated" ? "Allocated" : "Moved"}`
              : ""}
            {q ? ` matching “${q}”` : ""}
          </span>
          <Link
            href={`/transactions?walletId=${wallet.id}`}
            className="inline-flex min-h-11 items-center gap-1 font-medium text-primary hover:underline sm:min-h-0"
          >
            View all transactions <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </section>

      <section
        id="move-to-salary"
        className="mt-6 scroll-mt-24 rounded-2xl border border-border bg-white p-5"
      >
        <h2 className="text-base font-medium">Move to Salary</h2>
        <p className="mb-4 mt-0.5 text-xs text-[#555653]">
          Move available funds from this wallet back to your salary account.
        </p>
        <MoveToSalaryForm walletId={wallet.id} balanceMinor={wallet.balanceMinor} />
      </section>
    </div>
  );
}
