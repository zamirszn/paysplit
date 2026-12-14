export const instant = false;

import Link from "next/link";
import { History } from "lucide-react";

import { requirePageUser } from "@/server/auth/page-session";
import { getSplitService } from "@/server/services/splits";
import { dateTimeLabel, humanise, naira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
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
        title="Split history"
        description="Every salary split that has run, in order. A salary credit is split at most once."
      />
      <section className="rounded-2xl border border-border bg-white">
        {executions.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={History}
              title="No splits yet"
              description="When your salary arrives, the split runs automatically and appears here."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Started</TableHead>
                <TableHead>Trigger</TableHead>
                <TableHead>Original salary</TableHead>
                <TableHead>Allocated</TableHead>
                <TableHead>Remainder</TableHead>
                <TableHead>Status</TableHead>
                <TableHead><span className="sr-only">Open</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {executions.map((execution) => (
                <TableRow key={execution.id}>
                  <TableCell>
                    <Link href={`/splits/${execution.id}`} className="font-medium hover:underline">
                      {dateTimeLabel(execution.startedAt)}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{humanise(execution.trigger)}</TableCell>
                  <TableCell>{naira(execution.originalMinor)}</TableCell>
                  <TableCell className="font-medium">{naira(execution.allocatedMinor)}</TableCell>
                  <TableCell>{naira(execution.remainderMinor)}</TableCell>
                  <TableCell><StatusPill status={execution.status} /></TableCell>
                  <TableCell>
                    <Link href={`/splits/${execution.id}`} className="text-sm font-medium text-primary hover:underline">
                      View
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
