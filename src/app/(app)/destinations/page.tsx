export const instant = false;

import Link from "next/link";
import { ArrowRight, History, Plus, Search, Users, Wallet } from "lucide-react";

import { getPaymentProvider } from "@/server/adapters/hepaid/provider";
import { requirePageUser } from "@/server/auth/page-session";
import { getBeneficiaryService, type BeneficiaryView } from "@/server/services/beneficiaries";
import { getTransactionService } from "@/server/services/transactions";
import { getWalletService } from "@/server/services/wallets";
import { dateLabel } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { CategoryChip } from "@/components/app/category";
import { BeneficiaryForm, type BankOption } from "@/components/features/beneficiary-form";
import { BeneficiaryFormSheet } from "@/components/features/destination-beneficiary-form-sheet";
import { DestinationWalletCard } from "@/components/features/destination-wallet-card";
import {
  WalletActivityTable,
  activityFlow,
} from "@/components/features/destination-activity-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function loadBanks(): Promise<BankOption[]> {
  try {
    const provider = getPaymentProvider();
    const banks = await provider.listBanks();
    return banks.map((bank) => ({ code: bank.code, name: bank.name }));
  } catch {
    return [];
  }
}

const ACTIVITY_TABS = [
  { key: "all", label: "All" },
  { key: "in", label: "Money in" },
  { key: "out", label: "Money out" },
] as const;

export default async function DestinationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePageUser("/destinations");
  const params = await searchParams;
  const tab = param(params.tab) === "beneficiaries" ? "beneficiaries" : "wallets";
  const q = param(params.q)?.trim() || undefined;
  const flowParam = param(params.flow);
  const flow: "all" | "in" | "out" =
    flowParam === "in" || flowParam === "out" ? flowParam : "all";

  const [wallets, beneficiaries, banks, rawActivity] = await Promise.all([
    getWalletService().list(user.id),
    getBeneficiaryService().list(user.id),
    tab === "beneficiaries" ? loadBanks() : Promise.resolve<BankOption[]>([]),
    getTransactionService().list(user.id, { limit: 50, ...(q ? { q } : {}) }),
  ]);

  const filteredActivity = rawActivity.transactions.filter((transaction) => {
    if (flow === "all") return true;
    return activityFlow(transaction) === flow;
  });
  const activity = filteredActivity.slice(0, 10);
  const hasFilters = Boolean(q) || flow !== "all";

  function tabHref(nextTab: "wallets" | "beneficiaries") {
    const search = new URLSearchParams();
    if (nextTab === "beneficiaries") search.set("tab", "beneficiaries");
    const suffix = search.toString();
    return suffix ? `/destinations?${suffix}` : "/destinations";
  }

  function activityHref(nextFlow: "all" | "in" | "out") {
    const search = new URLSearchParams();
    if (tab === "beneficiaries") search.set("tab", "beneficiaries");
    if (q) search.set("q", q);
    if (nextFlow !== "all") search.set("flow", nextFlow);
    const suffix = search.toString();
    return suffix ? `/destinations?${suffix}` : "/destinations";
  }

  const createWalletButton = (
    <Button asChild className="h-11 rounded-lg px-4 text-sm">
      <Link href="/destinations/wallets/new">
        <Plus className="size-4" aria-hidden /> Create Wallet
      </Link>
    </Button>
  );

  return (
    <div>
      <PageHeader title="Destinations" crumbs={[{ label: "Destinations" }]} />

      <section className="rounded-2xl border border-border bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="mx-auto inline-flex rounded-xl bg-[#f2f3f5] p-1 sm:mx-0"
            role="tablist"
            aria-label="Destination type"
          >
            <Link
              href={tabHref("wallets")}
              role="tab"
              aria-selected={tab === "wallets"}
              className={`inline-flex min-h-11 items-center rounded-lg px-5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
                tab === "wallets"
                  ? "bg-primary text-primary-foreground shadow-sm sm:bg-white sm:text-foreground"
                  : "text-[#555653] hover:text-foreground"
              }`}
            >
              <span className="sm:hidden">Wallet</span>
              <span className="hidden sm:inline">Wallets</span>
            </Link>
            <Link
              href={tabHref("beneficiaries")}
              role="tab"
              aria-selected={tab === "beneficiaries"}
              className={`inline-flex min-h-11 items-center rounded-lg px-5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
                tab === "beneficiaries"
                  ? "bg-primary text-primary-foreground shadow-sm sm:bg-white sm:text-foreground"
                  : "text-[#555653] hover:text-foreground"
              }`}
            >
              Beneficiary
            </Link>
          </div>
          {tab === "wallets" ? (
            <div className="hidden sm:block">{createWalletButton}</div>
          ) : null}
        </div>

        {tab === "wallets" ? (
          <>
            {wallets.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  icon={Wallet}
                  title="Create your first wallet"
                  description="Wallets hold portions of your salary for savings, rent, bills or any goal."
                  action={createWalletButton}
                />
              </div>
            ) : (
              <>
                <div className="-mx-4 mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 md:grid md:grid-cols-2 md:overflow-visible md:pb-0 xl:grid-cols-3">
                  {wallets.map((wallet) => (
                    <div
                      key={wallet.id}
                      className={`snap-start ${
                        wallets.length > 1
                          ? "min-w-[86%] shrink-0 md:min-w-0"
                          : "min-w-full shrink-0 md:min-w-0"
                      }`}
                    >
                      <DestinationWalletCard wallet={wallet} />
                    </div>
                  ))}
                </div>
                {wallets.length > 1 ? (
                  <div className="mt-1 flex justify-center gap-1.5 md:hidden" aria-hidden>
                    {wallets.slice(0, 5).map((wallet, index) => (
                      <span
                        key={wallet.id}
                        className={`h-1.5 rounded-full ${
                          index === 0 ? "w-6 bg-[#171918]" : "w-3 bg-[#d7d7d7]"
                        }`}
                      />
                    ))}
                  </div>
                ) : null}
                <div className="mt-4 flex justify-center sm:hidden">{createWalletButton}</div>
              </>
            )}
          </>
        ) : null}
      </section>

      {tab === "beneficiaries" ? (
        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          <section className="rounded-2xl border border-border bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <h2 className="text-base font-medium">Beneficiaries</h2>
                <p className="mt-0.5 text-xs text-[#555653]">
                  Account numbers are verified with the bank and shown masked.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-[#f5f5f5] px-2.5 py-1 text-xs font-medium text-[#555653]">
                {beneficiaries.length} saved
              </span>
            </div>

            {beneficiaries.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Users}
                  title="No Saved Beneficiary Yet"
                  description="Add someone you send money to on payday. We verify their account before saving."
                />
              </div>
            ) : (
              <>
                {/* Mobile: beneficiary cards matching the 390px frame. */}
                <ul className="space-y-3 p-4 md:hidden">
                  {beneficiaries.map((beneficiary) => (
                    <li
                      key={beneficiary.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-white p-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {beneficiary.name}
                        </p>
                        <p className="mt-0.5 text-xs text-[#555653]">{beneficiary.bankName}</p>
                        <p className="mt-1 font-mono text-xs text-[#414141]">
                          {beneficiary.accountNumberMasked}
                        </p>
                      </div>
                      <CategoryChip category={beneficiary.category} className="shrink-0" />
                    </li>
                  ))}
                </ul>

                {/* Desktop: table with masked account details. */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="pl-5">Name</TableHead>
                        <TableHead>Bank</TableHead>
                        <TableHead>Account</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead className="pr-5">Added</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {beneficiaries.map((beneficiary: BeneficiaryView) => (
                        <TableRow key={beneficiary.id}>
                          <TableCell className="py-4 pl-5">
                            <p className="font-medium">{beneficiary.name}</p>
                            {beneficiary.narration ? (
                              <p className="mt-0.5 text-xs text-[#555653]">
                                {beneficiary.narration}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell className="py-4 text-[#555653]">
                            {beneficiary.bankName}
                          </TableCell>
                          <TableCell className="py-4">
                            <p className="font-mono text-xs">{beneficiary.accountNumberMasked}</p>
                            <p className="mt-0.5 text-xs text-[#555653]">
                              {beneficiary.accountName}
                            </p>
                          </TableCell>
                          <TableCell className="py-4">
                            <CategoryChip category={beneficiary.category} />
                          </TableCell>
                          <TableCell className="py-4 pr-5 text-[#555653]">
                            {dateLabel(beneficiary.createdAt)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}

            <div className="border-t border-border p-4 md:hidden">
              <BeneficiaryFormSheet banks={banks} />
            </div>
          </section>

          <section
            id="add-beneficiary"
            className="hidden scroll-mt-24 rounded-2xl border border-border bg-white p-5 md:block"
          >
            <h2 className="text-base font-medium">Add a Beneficiary</h2>
            <p className="mb-4 mt-0.5 text-xs text-[#555653]">
              We run a name enquiry before saving. Nothing is paid at this step.
            </p>
            <BeneficiaryForm banks={banks} />
          </section>
        </div>
      ) : null}

      <section className="mt-6 rounded-2xl border border-border bg-white">
        <div className="border-b border-border px-5 py-4">
          <div className="flex items-center justify-between gap-3 sm:hidden">
            <h2 className="text-base font-medium">Recent Activity</h2>
            <Link
              href="/transactions"
              className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
            >
              See all
            </Link>
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <h2 className="hidden text-base font-medium sm:block">All Wallet Activity</h2>
            <div className="flex flex-wrap items-center gap-2">
              <form action="/destinations" method="get" role="search" className="min-w-0">
                {tab === "beneficiaries" ? (
                  <input type="hidden" name="tab" value="beneficiaries" />
                ) : null}
                {flow !== "all" ? <input type="hidden" name="flow" value={flow} /> : null}
                <Label htmlFor="activity-search" className="sr-only">
                  Search wallet activity
                </Label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7c7c7c]"
                    aria-hidden
                  />
                  <Input
                    id="activity-search"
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
                aria-label="Activity direction"
              >
                {ACTIVITY_TABS.map((item) => {
                  const active = flow === item.key;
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
                    <Link href={activityHref("all")}>Clear filters</Link>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={History}
                title="No wallet activity yet"
                description="Salary allocations, transfers and wallet moves will appear here."
              />
            )}
          </div>
        ) : (
          <WalletActivityTable
            transactions={activity}
            wallets={wallets}
            beneficiaries={beneficiaries}
          />
        )}

        <div className="flex flex-col gap-1 border-t border-border px-5 py-3 text-xs text-[#555653] sm:flex-row sm:items-center sm:justify-between">
          <span>
            Showing {activity.length} activity {activity.length === 1 ? "entry" : "entries"}
            {q ? ` matching “${q}”` : ""}
          </span>
          <Link
            href={q ? `/transactions?q=${encodeURIComponent(q)}` : "/transactions"}
            className="inline-flex min-h-11 items-center gap-1 font-medium text-primary hover:underline sm:min-h-0"
          >
            View all transactions <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </section>
    </div>
  );
}
