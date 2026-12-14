export const instant = false;

import Link from "next/link";
import { Plus, Search, Sparkles } from "lucide-react";

import { compare, formatMinor, money, subtract } from "@/core/money";
import { getDashboardService } from "@/server/services/dashboard";
import { getRuleService } from "@/server/services/rules";
import { requirePageUser } from "@/server/auth/page-session";
import { bpsToPercent, dateLabel, naira, ratioPercent } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
import { RuleActions } from "@/components/features/rule-actions";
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

export default async function RulesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePageUser("/rules");
  const params = await searchParams;
  const q = param(params.q)?.trim().toLowerCase();
  const statusParam = param(params.status);

  const status =
    statusParam === "active" || statusParam === "paused" || statusParam === "draft"
      ? statusParam
      : undefined;

  const [rules, dashboard] = await Promise.all([
    getRuleService().list(user.id, status ? { status } : {}),
    getDashboardService().get(user.id),
  ]);

  const visible = q ? rules.filter((rule) => rule.name.toLowerCase().includes(q)) : rules;
  const baseline = BigInt(dashboard.periodActivity.salaryReceivedMinor);
  const allocated = BigInt(dashboard.periodActivity.allocatedMinor);
  const remainder = compare(money(allocated), money(baseline)) > 0
    ? 0n
    : subtract(money(baseline), money(allocated)).minor;
  const remainderMinor = remainder > 0n ? remainder : 0n;

  const statusLink = (value?: string) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (value) search.set("status", value);
    const suffix = search.toString();
    return suffix ? `/rules?${suffix}` : "/rules";
  };

  return (
    <div>
      <PageHeader
        title="Split Rules"
        description="Rules run in priority order every time your salary arrives. Percentages use the original credit."
        action={
          <Button asChild>
            <Link href="/rules/new">
              <Plus className="size-4" aria-hidden /> Add new rule
            </Link>
          </Button>
        }
      />

      <section className="rounded-2xl border border-border bg-[#ebf6fe] p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="text-xs text-muted-foreground">Monthly salary baseline</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.03em]">{naira(baseline)}</p>
          </div>
          <div className="flex gap-8">
            <div>
              <p className="text-xs text-muted-foreground">Total allocated</p>
              <p className="mt-1 text-xl font-semibold">{naira(allocated)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Spend account remainder</p>
              <p className="mt-1 text-xl font-semibold text-[#0f7a1c]">{naira(remainderMinor)}</p>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Allocation progress: <span className="font-medium text-foreground">{Math.round(ratioPercent(allocated, baseline))}% of salary</span>
            </span>
            <span className="text-muted-foreground">{naira(remainderMinor)} unallocated</span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#ebebeb]" role="img" aria-label="Allocation progress">
            <span className="bg-primary" style={{ width: `${Math.min(ratioPercent(allocated, baseline), 100)}%` }} />
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-border bg-white">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-medium">All salary rules</h2>
          <div className="flex flex-wrap items-center gap-2">
            <form action="/rules" method="get" className="flex items-center gap-2" role="search">
              {status ? <input type="hidden" name="status" value={status} /> : null}
              <Label htmlFor="rule-search" className="sr-only">Search rules</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-500" aria-hidden />
                <Input id="rule-search" name="q" defaultValue={q ?? ""} placeholder="Search" className="h-10 w-44 pl-9" />
              </div>
            </form>
            <div className="inline-flex rounded-md border border-border bg-white p-0.5" role="tablist" aria-label="Rule status">
              {[
                { key: undefined, label: "All" },
                { key: "active", label: "Active" },
                { key: "paused", label: "Paused" },
                { key: "draft", label: "Draft" },
              ].map((tab) => {
                const active = status === tab.key;
                return (
                  <Link
                    key={tab.label}
                    href={statusLink(tab.key)}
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

        {visible.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Sparkles}
              title={rules.length === 0 ? "No split rules yet" : "No rules match your filters"}
              description={
                rules.length === 0
                  ? "Add a rule to send part of your salary to a wallet or beneficiary automatically."
                  : "Try a different search or status filter."
              }
              action={
                rules.length === 0 ? (
                  <Button asChild size="sm">
                    <Link href="/rules/new">Add your first rule</Link>
                  </Button>
                ) : null
              }
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rule name</TableHead>
                <TableHead>Destination</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Date created</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((rule) => (
                <TableRow key={rule.id}>
                  <TableCell>
                    <Link href={`/rules/${rule.id}/edit`} className="font-medium hover:underline">
                      {rule.name}
                    </Link>
                    <span className="ml-2 text-xs text-muted-foreground">P{rule.priority}</span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {rule.destination.name}{" "}
                    <span className="text-xs">({rule.destinationType === "WALLET" ? "wallet" : "bank"})</span>
                  </TableCell>
                  <TableCell>
                    {rule.method === "FIXED" ? naira(rule.fixedMinor) : bpsToPercent(rule.percentBps)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{dateLabel(rule.createdAt)}</TableCell>
                  <TableCell><StatusPill status={rule.status} /></TableCell>
                  <TableCell><RuleActions rule={rule} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <p className="mt-4 text-xs text-muted-foreground">
        {formatMinor(baseline)} baseline is this month&apos;s confirmed salary. Rules never overdraw your
        salary account; unaffordable rules are skipped whole.
      </p>
    </div>
  );
}
