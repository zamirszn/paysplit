export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { getSplitService } from "@/server/services/splits";
import { NotFoundError } from "@/server/services/errors";
import { requirePageUser } from "@/server/auth/page-session";
import { dateTimeLabel, humanise, naira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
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

export default async function SplitDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("/dashboard");
  const { id } = await params;

  let execution;
  try {
    execution = await getSplitService().getExecution(user.id, id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/dashboard" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back to dashboard
      </Link>

      <PageHeader
        title="Split execution"
        description={`${humanise(execution.trigger)} run · ${dateTimeLabel(execution.startedAt)}`}
        action={<StatusPill status={execution.status} />}
      />

      <section className="grid gap-4 sm:grid-cols-4">
        {[
          { label: "Original salary", value: execution.originalMinor },
          { label: "Available", value: execution.availableMinor },
          { label: "Allocated", value: execution.allocatedMinor },
          { label: "Remainder", value: execution.remainderMinor },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-border bg-white p-4">
            <p className="text-xs text-muted-foreground">{item.label}</p>
            <p className="mt-1 text-lg font-semibold">{naira(item.value)}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 rounded-2xl border border-border bg-white">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm font-medium">Rule results</h2>
          <p className="text-xs text-muted-foreground">
            Priority order. Unaffordable rules are skipped whole — never partially paid.
          </p>
        </div>
        {(execution.items ?? []).length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">No rule results recorded.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Priority</TableHead>
                <TableHead>Destination</TableHead>
                <TableHead>Requested</TableHead>
                <TableHead>Allocated</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead><span className="sr-only">Ledger</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(execution.items ?? []).map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-muted-foreground">{item.priority}</TableCell>
                  <TableCell>
                    <p className="font-medium">{snapshotName(item.destination)}</p>
                    <p className="text-xs text-muted-foreground">{humanise(item.destinationType)}</p>
                  </TableCell>
                  <TableCell>{naira(item.requestedMinor)}</TableCell>
                  <TableCell className="font-medium">{naira(item.allocatedMinor)}</TableCell>
                  <TableCell><StatusPill status={item.status} /></TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {item.skipReason ? humanise(item.skipReason) : "—"}
                  </TableCell>
                  <TableCell>
                    {item.ledgerTxId ? (
                      <Link href={`/transactions/${item.ledgerTxId}`} className="text-sm font-medium text-primary hover:underline">
                        View
                      </Link>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <p className="mt-4 text-xs text-muted-foreground">
        Reference <span className="font-mono">{execution.reference}</span> · finished{" "}
        {execution.finishedAt ? dateTimeLabel(execution.finishedAt) : "still processing"}
      </p>
    </div>
  );
}
