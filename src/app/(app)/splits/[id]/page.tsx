export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, History } from "lucide-react";

import { compare, money, subtract } from "@/core/money";
import { getSplitService } from "@/server/services/splits";
import { NotFoundError } from "@/server/services/errors";
import { requirePageUser } from "@/server/auth/page-session";
import { dateTimeLabel, humanise, naira, ratioPercent } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
import {
  SegmentedAllocationBar,
  type AllocationSegment,
} from "@/components/features/rule-summary-card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function snapshotName(snapshot: Record<string, unknown>): string {
  return typeof snapshot.name === "string"
    ? snapshot.name
    : typeof snapshot.walletName === "string"
      ? snapshot.walletName
      : "Destination";
}

function snapshotBank(snapshot: Record<string, unknown>): string | null {
  const bank = typeof snapshot.bankName === "string" ? snapshot.bankName : null;
  const last4 = typeof snapshot.accountLast4 === "string" ? snapshot.accountLast4 : null;
  if (!bank && !last4) return null;
  return [bank, last4 ? `****${last4}` : null].filter(Boolean).join(" · ");
}

export default async function SplitDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("/splits");
  const { id } = await params;

  let execution;
  try {
    execution = await getSplitService().getExecution(user.id, id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const original = BigInt(execution.originalMinor);
  const available = BigInt(execution.availableMinor);
  const unavailable =
    compare(money(original), money(available)) > 0
      ? subtract(money(original), money(available)).minor
      : 0n;

  const segments: AllocationSegment[] = [
    {
      key: "allocated",
      label: "Allocated",
      valueMinor: execution.allocatedMinor,
      color: "#33a7f5",
    },
    {
      key: "remainder",
      label: "Remainder",
      valueMinor: execution.remainderMinor,
      color: "#d7d7d7",
    },
    ...(unavailable > 0n
      ? [
          {
            key: "unavailable",
            label: "Unavailable",
            valueMinor: unavailable.toString(),
            color: "#aeaeae",
          },
        ]
      : []),
  ];
  const progress = Math.round(ratioPercent(execution.allocatedMinor, execution.originalMinor));
  const items = execution.items ?? [];

  return (
    <div>
      <div className="mb-3">
        <Link
          href="/splits"
          className="inline-flex min-h-11 items-center gap-1 text-sm text-[#555653] transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to split history
        </Link>
      </div>

      <PageHeader
        title="Split Execution"
        crumbs={[{ label: "Split History", href: "/splits" }, { label: "Execution" }]}
        description={`${humanise(execution.trigger)} run · ${dateTimeLabel(execution.startedAt)}`}
        action={<StatusPill status={execution.status} />}
      />

      <section
        className="rounded-2xl border border-[#cfe8fb] bg-[#ebf6fe] p-5 sm:p-7"
        aria-labelledby="split-summary-heading"
      >
        <h2 id="split-summary-heading" className="sr-only">
          Split summary
        </h2>
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[#555653]">Original Salary</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.03em] tabular-nums sm:text-[32px]">
              {naira(execution.originalMinor)}
            </p>
          </div>
          <dl className="grid w-full grid-cols-2 gap-4 sm:w-auto sm:grid-cols-3 sm:gap-8 lg:gap-10">
            <div>
              <dt className="text-xs font-medium text-[#555653]">Available</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {naira(execution.availableMinor)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#555653]">Allocated</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {naira(execution.allocatedMinor)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#555653]">Remainder</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums text-[#0f7a1c]">
                {naira(execution.remainderMinor)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-6">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <p className="text-[#555653]">
              Allocation Progress:{" "}
              <span className="font-semibold tabular-nums text-foreground">
                {progress}% of Salary
              </span>
            </p>
            <p className="tabular-nums text-[#555653]">{naira(execution.remainderMinor)} remainder</p>
          </div>
          <SegmentedAllocationBar
            segments={segments}
            totalMinor={execution.originalMinor}
            ariaLabel={`Split allocation progress ${progress}% of salary`}
          />
          <ul className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#323232]">
            {segments.map((segment) => (
              <li key={segment.key} className="flex items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: segment.color }}
                  aria-hidden
                />
                <span>{segment.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-border bg-white">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-base font-medium">Rule Results</h2>
          <p className="mt-0.5 text-xs text-[#555653]">
            Priority order. Unaffordable rules are skipped whole — never partially paid.
          </p>
        </div>
        {items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={History}
              title="No rule results"
              description="This execution has no recorded rule results."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Priority</TableHead>
                  <TableHead>Destination</TableHead>
                  <TableHead>Requested</TableHead>
                  <TableHead>Allocated</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead className="pr-5 text-right">Ledger</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const bank = snapshotBank(item.destination);
                  const destinationName = snapshotName(item.destination);
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="py-4 pl-5 tabular-nums text-[#555653]">
                        {item.priority}
                      </TableCell>
                      <TableCell className="py-4">
                        <p className="font-medium">{destinationName}</p>
                        <p className="mt-0.5 text-xs text-[#555653]">
                          {humanise(item.destinationType)}
                          {bank ? ` · ${bank}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="py-4 tabular-nums">
                        {naira(item.requestedMinor)}
                      </TableCell>
                      <TableCell className="py-4 font-medium tabular-nums">
                        {naira(item.allocatedMinor)}
                      </TableCell>
                      <TableCell className="py-4">
                        <StatusPill status={item.status} />
                      </TableCell>
                      <TableCell className="py-4 text-xs text-[#555653]">
                        {item.skipReason ? humanise(item.skipReason) : "—"}
                      </TableCell>
                      <TableCell className="py-2 pr-4 text-right">
                        {item.ledgerTxId ? (
                          <Link
                            href={`/transactions/${item.ledgerTxId}`}
                            aria-label={`View ledger transaction for ${destinationName}`}
                            className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                          >
                            View
                          </Link>
                        ) : (
                          <span className="text-xs text-[#555653]">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#555653]">
        <p>
          Reference <span className="font-mono text-foreground">{execution.reference}</span>
        </p>
        <p>{execution.finishedAt ? `Finished ${dateTimeLabel(execution.finishedAt)}` : "Still processing"}</p>
      </div>
    </div>
  );
}
