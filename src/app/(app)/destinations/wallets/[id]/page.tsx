export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";

import { getTransactionService } from "@/server/services/transactions";
import { getWalletService } from "@/server/services/wallets";
import { NotFoundError } from "@/server/services/errors";
import { requirePageUser } from "@/server/auth/page-session";
import { bpsToPercentNumber, dateLabel, dateTimeLabel, naira, signedNaira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { ProgressBar } from "@/components/app/progress-bar";
import { categoryLabel } from "@/components/app/category";
import { MoveToSalaryForm } from "@/components/features/move-to-salary-form";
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


export default async function WalletDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("/destinations");
  const { id } = await params;

  let wallet;
  try {
    wallet = await getWalletService().get(user.id, id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const activity = await getTransactionService().list(user.id, { walletId: id, limit: 20 });

  return (
    <div>
      <Link href="/destinations" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back to destinations
      </Link>

      <PageHeader
        title={wallet.name}
        description={`${categoryLabel(wallet.category)} wallet · created ${dateLabel(wallet.createdAt)}`}
        action={
          wallet.rule ? (
            <Button asChild variant="outline">
              <Link href={`/rules/${wallet.rule.id}/edit`}>
                View linked rule <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-white p-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Balance</p>
                <p className="text-4xl font-semibold tracking-[-0.03em]">{naira(wallet.balanceMinor)}</p>
              </div>
              {wallet.targetMinor ? (
                <div className="w-full max-w-xs">
                  <ProgressBar
                    value={bpsToPercentNumber(wallet.targetProgressBps)}
                    label={`Target: ${naira(wallet.targetMinor)}`}
                  />
                </div>
              ) : null}
            </div>
            {wallet.description ? (
              <p className="mt-4 text-sm text-muted-foreground">{wallet.description}</p>
            ) : null}
          </section>

          <section className="rounded-2xl border border-border bg-white">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-sm font-medium">Wallet activity</h2>
            </div>
            {activity.transactions.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="No activity yet"
                  description="Allocations into this wallet and moves back to salary will appear here."
                />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activity.transactions.map((transaction) => (
                    <TableRow key={transaction.id}>
                      <TableCell>
                        <Link href={`/transactions/${transaction.id}`} className="hover:underline">
                          {dateTimeLabel(transaction.createdAt)}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{transaction.description}</TableCell>
                      <TableCell><StatusPill status={transaction.status} /></TableCell>
                      <TableCell
                        className={`text-right font-medium ${
                          transaction.direction === "IN" ? "text-[#0f7a1c]" : "text-primary"
                        }`}
                      >
                        {signedNaira(transaction.amountMinor, transaction.direction)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-border bg-white p-5">
            <h2 className="text-sm font-medium">Linked split rule</h2>
            {wallet.rule ? (
              <div className="mt-3 space-y-2 text-sm">
                <p className="font-medium">{wallet.rule.name}</p>
                <p className="text-muted-foreground">
                  {wallet.rule.method === "PERCENT"
                    ? `${(wallet.rule.percentBps ?? 0) / 100}% of each salary`
                    : naira(wallet.rule.fixedMinor)}
                </p>
                <p className="flex items-center gap-2">
                  <StatusPill status={wallet.rule.status} />
                  <span className="text-xs text-muted-foreground">Priority {wallet.rule.priority}</span>
                </p>
                <Button asChild variant="outline" size="sm" className="mt-2">
                  <Link href={`/rules/${wallet.rule.id}/edit`}>Manage rule</Link>
                </Button>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-sm text-muted-foreground">
                  No rule sends money to this wallet yet.
                </p>
                <Button asChild size="sm" className="mt-2">
                  <Link href="/rules/new">Create a rule</Link>
                </Button>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-white p-5">
            <MoveToSalaryForm walletId={wallet.id} balanceMinor={wallet.balanceMinor} />
          </section>
        </aside>
      </div>
    </div>
  );
}
