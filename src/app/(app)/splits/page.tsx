export const instant = false;

import Link from "next/link";
import { ChevronRight, History } from "lucide-react";

import { requirePageUser } from "@/server/auth/page-session";
import { getSplitService } from "@/server/services/splits";
import { dateTimeLabel, humanise, naira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function SplitsPage() {
  const user = await requirePageUser("/splits");
  const executions = await getSplitService().listExecutions(user.id, 50);

  return (
    <div>
      <PageHeader
        title="Split History"
        crumbs={[{ label: "Split History" }]}
        action={
          <Button asChild variant="outline" className="h-11 rounded-lg">
            <Link href="/rules">Split Rules</Link>
          </Button>
        }
      />

      <section className="rounded-2xl border border-border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-medium">All Split Executions</h2>
            <p className="mt-0.5 text-xs text-[#555653]">
              Every salary split that has run, in order. A salary credit is split at most once.
            </p>
          </div>
          <span className="rounded-full bg-[#f5f5f5] px-2.5 py-1 text-xs font-medium text-[#555653]">
            {executions.length} {executions.length === 1 ? "split" : "splits"}
          </span>
        </div>

        {executions.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={History}
              title="No splits yet"
              description="When your salary arrives, your active rules run automatically and every split is recorded here."
              action={
                <Button asChild className="h-11 rounded-lg">
                  <Link href="/rules">Review split rules</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {/* Mobile list. */}
            <ul className="divide-y divide-border/70 md:hidden">
              {executions.map((execution) => (
                <li key={execution.id}>
                  <Link
                    href={`/splits/${execution.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-4 transition-colors hover:bg-surface/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {dateTimeLabel(execution.startedAt)}
                      </span>
                      <span className="mt-0.5 block text-xs text-[#555653]">
                        {humanise(execution.trigger)} · Allocated {naira(execution.allocatedMinor)}
                      </span>
                      <StatusPill status={execution.status} className="mt-1.5" />
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-[#7c7c7c]" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>

            {/* Desktop table. */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-5">Started</TableHead>
                    <TableHead>Trigger</TableHead>
                    <TableHead>Original Salary</TableHead>
                    <TableHead>Allocated</TableHead>
                    <TableHead>Remainder</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-12 pr-5">
                      <span className="sr-only">Open split</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {executions.map((execution) => (
                    <TableRow key={execution.id} className="group">
                      <TableCell className="py-4 pl-5">
                        <Link
                          href={`/splits/${execution.id}`}
                          className="inline-flex min-h-11 items-center font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          {dateTimeLabel(execution.startedAt)}
                        </Link>
                      </TableCell>
                      <TableCell className="py-4 text-[#555653]">
                        {humanise(execution.trigger)}
                      </TableCell>
                      <TableCell className="py-4 tabular-nums">
                        {naira(execution.originalMinor)}
                      </TableCell>
                      <TableCell className="py-4 font-medium tabular-nums">
                        {naira(execution.allocatedMinor)}
                      </TableCell>
                      <TableCell className="py-4 tabular-nums text-[#555653]">
                        {naira(execution.remainderMinor)}
                      </TableCell>
                      <TableCell className="py-4">
                        <StatusPill status={execution.status} />
                      </TableCell>
                      <TableCell className="py-2 pr-4 text-right">
                        <Link
                          href={`/splits/${execution.id}`}
                          aria-label={`Open split ${execution.reference}`}
                          className="inline-flex size-11 items-center justify-center rounded-md text-[#7c7c7c] transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          <ChevronRight className="size-4" aria-hidden />
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        {executions.length > 0 ? (
          <div className="border-t border-border px-5 py-3 text-xs text-[#555653]">
            Showing {executions.length} split {executions.length === 1 ? "execution" : "executions"}
            {executions.length >= 50 ? " (most recent 50)" : ""}
          </div>
        ) : null}
      </section>
    </div>
  );
}
