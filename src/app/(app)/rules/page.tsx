export const instant = false;

import Link from "next/link";
import { CheckCircle2, ChevronRight, Plus, Search, Sparkles } from "lucide-react";

import { add, compare, money, subtract } from "@/core/money";
import { currentLagosMonth } from "@/core/time";
import { getBeneficiaryService } from "@/server/services/beneficiaries";
import { getDashboardService } from "@/server/services/dashboard";
import { getRuleService, type SplitRuleView } from "@/server/services/rules";
import { getSplitService } from "@/server/services/splits";
import { requirePageUser } from "@/server/auth/page-session";
import { bpsToPercent, dateTimeLabel, naira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
import { RuleActions } from "@/components/features/rule-actions";
import {
  ALLOCATION_PALETTE,
  RuleSummaryCard,
  type AllocationSegment,
} from "@/components/features/rule-summary-card";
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

const STATUS_TABS = [
  { key: undefined, label: "All" },
  { key: "active", label: "Active" },
  { key: "paused", label: "Paused" },
] as const;

function destinationText(rule: SplitRuleView, bankById: Map<string, string>): string {
  if (rule.destinationType === "WALLET") return `${rule.destination.name} (wallet)`;
  const bank = bankById.get(rule.destination.id);
  return `${rule.destination.name} (${bank || "beneficiary"})`;
}

function mobileDestination(rule: SplitRuleView): string {
  if (rule.destinationType === "WALLET") {
    return rule.destination.name.toLowerCase().endsWith("wallet")
      ? rule.destination.name
      : `${rule.destination.name} Wallet`;
  }
  return "Beneficiary Account";
}

export default async function RulesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePageUser("/rules");
  const params = await searchParams;
  const q = param(params.q)?.trim() || undefined;
  const qLower = q?.toLowerCase();
  const statusParam = param(params.status);
  const status: "active" | "paused" | undefined =
    statusParam === "active" || statusParam === "paused" ? statusParam : undefined;
  const notice = param(params.notice);

  const month = currentLagosMonth();
  const [rules, beneficiaries, dashboard, executions] = await Promise.all([
    getRuleService().list(user.id),
    getBeneficiaryService().list(user.id),
    getDashboardService().get(user.id),
    getSplitService().listExecutions(user.id, 100),
  ]);

  const monthExecutions = executions.filter((execution) => {
    const started = new Date(execution.startedAt);
    return started >= month.from && started < month.to;
  });
  const executionDetails = await Promise.all(
    monthExecutions.map((execution) => getSplitService().getExecution(user.id, execution.id)),
  );
  const allocatedByRule = new Map<string, bigint>();
  for (const execution of executionDetails) {
    for (const item of execution.items ?? []) {
      if (item.status === "SUCCESS" || item.status === "PENDING") {
        const previous = money(allocatedByRule.get(item.ruleId) ?? 0n);
        allocatedByRule.set(
          item.ruleId,
          add(previous, money(BigInt(item.allocatedMinor))).minor,
        );
      }
    }
  }

  const baseline = BigInt(dashboard.periodActivity.salaryReceivedMinor);
  const allocated = BigInt(dashboard.periodActivity.allocatedMinor);
  const remainderMinor =
    compare(money(allocated), money(baseline)) > 0
      ? 0n
      : subtract(money(baseline), money(allocated)).minor;

  const activeRules = rules.filter((rule) => rule.status === "active");
  const activeSum = activeRules.reduce(
    (total, rule) => add(total, money(allocatedByRule.get(rule.id) ?? 0n)),
    money(0n),
  );
  const otherMinor =
    compare(money(allocated), activeSum) > 0 ? subtract(money(allocated), activeSum).minor : 0n;
  const legend: AllocationSegment[] = [
    ...activeRules.map((rule, index) => ({
      key: rule.id,
      label: rule.destination.name,
      valueMinor: (allocatedByRule.get(rule.id) ?? 0n).toString(),
      color: ALLOCATION_PALETTE[index % ALLOCATION_PALETTE.length]!,
    })),
    ...(otherMinor > 0n
      ? [
          {
            key: "other-allocations",
            label: activeRules.length > 0 ? "Other allocations" : "Allocated this month",
            valueMinor: otherMinor.toString(),
            color: activeRules.length > 0 ? "#7c7c7c" : ALLOCATION_PALETTE[0],
          },
        ]
      : []),
  ];

  const bankById = new Map(beneficiaries.map((beneficiary) => [beneficiary.id, beneficiary.bankName]));
  const visibleRules = rules.filter((rule) => {
    if (status && rule.status !== status) return false;
    if (!qLower) return true;
    return (
      rule.name.toLowerCase().includes(qLower) ||
      rule.destination.name.toLowerCase().includes(qLower)
    );
  });
  const hasFilters = Boolean(q) || Boolean(status);

  const noticeText =
    notice === "rule-created"
      ? "Split rule created and activated."
      : notice === "rule-updated"
        ? "Split rule updated."
        : null;

  function statusLink(value?: string) {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (value) search.set("status", value);
    const suffix = search.toString();
    return suffix ? `/rules?${suffix}` : "/rules";
  }

  const addRuleButton = (
    <Button asChild className="h-11 rounded-lg px-4 text-sm">
      <Link href="/rules/new">
        <Plus className="size-4" aria-hidden /> Add New Rule
      </Link>
    </Button>
  );

  return (
    <div>
      <PageHeader
        title="Split Rules"
        crumbs={[{ label: "Split Rules" }]}
        action={<div className="hidden sm:flex">{addRuleButton}</div>}
      />

      {noticeText ? (
        <div
          role="status"
          className="mb-5 flex items-center gap-2 rounded-xl border border-[#bfe6c5] bg-[#eefbf0] px-4 py-3 text-sm font-medium text-[#0f7a1c]"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {noticeText}
        </div>
      ) : null}

      <RuleSummaryCard
        baselineMinor={dashboard.periodActivity.salaryReceivedMinor}
        allocatedMinor={dashboard.periodActivity.allocatedMinor}
        remainderMinor={remainderMinor.toString()}
        legend={legend}
        periodLabel={month.label}
      />

      <section className="mt-6 rounded-2xl border border-border bg-white">
        {/* Mobile toolbar matching the 390px Salary Rules frame. */}
        <div className="border-b border-border px-4 py-4 md:hidden">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-medium">Salary Rules</h2>
            {addRuleButton}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-xl bg-[#f2f3f5] p-1"
              role="tablist"
              aria-label="Rule status"
            >
              {STATUS_TABS.map((tab) => {
                const active = status === tab.key;
                return (
                  <Link
                    key={tab.label}
                    href={statusLink(tab.key)}
                    role="tab"
                    aria-selected={active}
                    className={`inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
                      active
                        ? "bg-white text-foreground shadow-sm"
                        : "text-[#555653] hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>
          </div>
          <form action="/rules" method="get" role="search" className="mt-3">
            {status ? <input type="hidden" name="status" value={status} /> : null}
            <Label htmlFor="rule-search-mobile" className="sr-only">
              Search rules
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7c7c7c]"
                aria-hidden
              />
              <Input
                id="rule-search-mobile"
                name="q"
                type="search"
                defaultValue={q ?? ""}
                placeholder="Search"
                className="h-11 w-full rounded-lg pl-9 text-sm"
              />
            </div>
            <button type="submit" className="sr-only">
              Search
            </button>
          </form>
        </div>

        {/* Desktop toolbar matching split-rules.png. */}
        <div className="hidden flex-col gap-3 border-b border-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between md:flex">
          <h2 className="text-base font-medium">All Salary Rules</h2>
          <div className="flex flex-wrap items-center gap-2">
            <form action="/rules" method="get" role="search" className="flex items-center">
              {status ? <input type="hidden" name="status" value={status} /> : null}
              <Label htmlFor="rule-search" className="sr-only">
                Search rules
              </Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7c7c7c]"
                  aria-hidden
                />
                <Input
                  id="rule-search"
                  name="q"
                  type="search"
                  defaultValue={q ?? ""}
                  placeholder="Search"
                  className="h-11 w-48 rounded-lg pl-9 text-sm"
                />
              </div>
              <button type="submit" className="sr-only">
                Search
              </button>
            </form>
            <div
              className="inline-flex rounded-xl bg-[#f2f3f5] p-1"
              role="tablist"
              aria-label="Rule status"
            >
              {STATUS_TABS.map((tab) => {
                const active = status === tab.key;
                return (
                  <Link
                    key={tab.label}
                    href={statusLink(tab.key)}
                    role="tab"
                    aria-selected={active}
                    className={`inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
                      active
                        ? "bg-white text-foreground shadow-sm"
                        : "text-[#555653] hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {visibleRules.length === 0 ? (
          <div className="p-5">
            {rules.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="No split rules yet"
                description="Add a rule to send part of your salary to a wallet or beneficiary automatically."
                action={
                  <Button asChild className="h-11 rounded-lg">
                    <Link href="/rules/new">Add your first rule</Link>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={Search}
                title="No rules match your filters"
                description="Try a different search term or choose another status filter."
                action={
                  hasFilters ? (
                    <Button asChild size="sm" variant="outline" className="h-11 rounded-lg">
                      <Link href="/rules">Clear filters</Link>
                    </Button>
                  ) : undefined
                }
              />
            )}
          </div>
        ) : (
          <>
            {/* Mobile rule cards matching the 390px frame. */}
            <ul className="divide-y divide-border/70 md:hidden">
              {visibleRules.map((rule) => (
                <li key={rule.id}>
                  <Link
                    href={`/rules/${rule.id}/edit`}
                    className="flex items-center justify-between gap-3 px-4 py-4 transition-colors hover:bg-surface/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {rule.name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-[#555653]">
                        {mobileDestination(rule)}
                      </span>
                      {rule.status !== "active" ? (
                        <StatusPill status={rule.status} className="mt-1.5" />
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="inline-flex items-center rounded-full bg-[#e9f8ec] px-2.5 py-1 text-[11px] font-medium text-[#0f7a1c]">
                        {rule.method === "FIXED" ? "Fixed Amount" : "Percentage"}
                      </span>
                      <ChevronRight className="size-4 text-[#7c7c7c]" aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            {/* Desktop table matching split-rules.png. */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-5">Rule Name</TableHead>
                    <TableHead>Destination</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Date Created</TableHead>
                    <TableHead>Allocated This Month</TableHead>
                    <TableHead className="pr-5 text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleRules.map((rule) => (
                    <TableRow key={rule.id}>
                      <TableCell className="py-4 pl-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/rules/${rule.id}/edit`}
                            className="font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                          >
                            {rule.name}
                          </Link>
                          {rule.status !== "active" ? <StatusPill status={rule.status} /> : null}
                        </div>
                      </TableCell>
                      <TableCell className="py-4 text-[#323232]">
                        {destinationText(rule, bankById)}
                      </TableCell>
                      <TableCell className="py-4 tabular-nums">
                        {rule.method === "FIXED"
                          ? naira(rule.fixedMinor)
                          : bpsToPercent(rule.percentBps)}
                      </TableCell>
                      <TableCell className="py-4 text-[#555653]">
                        {dateTimeLabel(rule.createdAt)}
                      </TableCell>
                      <TableCell className="py-4 font-medium tabular-nums">
                        {naira(allocatedByRule.get(rule.id) ?? 0n)}
                      </TableCell>
                      <TableCell className="py-2 pr-4">
                        <RuleActions rule={rule} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        <div className="border-t border-border px-5 py-3 text-xs text-[#555653]">
          Showing {visibleRules.length} of {rules.length} salary {rules.length === 1 ? "rule" : "rules"}
          {q ? ` matching “${q}”` : ""}
        </div>
      </section>

      <p className="mt-4 text-xs text-[#555653]">
        Rules run in priority order, 1 first. Percentages are calculated on the original salary
        credit and rounded down. If salary is short, lower-priority rules are skipped whole — never
        partially paid.
      </p>
    </div>
  );
}
