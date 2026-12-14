export const instant = false;

import Link from "next/link";
import { ArrowRight, Banknote, ShieldCheck, UserRound, Users } from "lucide-react";

import { getAdminService } from "@/server/services/admin";
import { requirePageUser } from "@/server/auth/page-session";
import { dateTimeLabel, naira } from "@/lib/format";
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

export default async function AdminOverviewPage() {
  await requirePageUser("/admin");
  const overview = await getAdminService().overview();
  const { totals } = overview;

  const cards = [
    { label: "Total users", value: String(totals.users), icon: Users, hint: `${totals.emailVerified} email verified` },
    { label: "Verified users", value: String(totals.kycApproved), icon: ShieldCheck, hint: "KYC approved" },
    { label: "Pending verification", value: String(totals.kycPending), icon: UserRound, hint: "Not yet approved" },
    { label: "Total salary paid", value: naira(totals.salaryPaidMinor), icon: Banknote, hint: "Confirmed provider receipts only" },
  ];

  return (
    <div>
      <PageHeader
        title="Overview"
        description="Platform activity. Admin test credits are excluded from salary paid."
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-border bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">{card.label}</p>
              <span className="grid size-8 place-items-center rounded-lg bg-accent text-primary">
                <card.icon className="size-4" aria-hidden />
              </span>
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-[-0.03em]">{card.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{card.hint}</p>
          </div>
        ))}
      </section>

      <p className="mt-3 text-xs text-muted-foreground">
        Admin test credits recorded: {naira(totals.adminTestPaidMinor)} across{" "}
        {totals.salaryCredits} salary receipt{totals.salaryCredits === 1 ? "" : "s"} in total.{" "}
        {totals.wallets} wallets · {totals.beneficiaries} beneficiaries · {totals.activeRules} active rules.
      </p>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-border bg-white">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="text-sm font-medium">Recent users</h2>
            <Link href="/admin/users" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Manage users <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
          {overview.recentUsers.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">No users yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>KYC</TableHead>
                  <TableHead>Joined</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overview.recentUsers.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <Link href={`/admin/users/${user.id}`} className="font-medium hover:underline">
                        {user.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </TableCell>
                    <TableCell><StatusPill status={user.kycStatus} /></TableCell>
                    <TableCell className="text-muted-foreground">{dateTimeLabel(user.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-white">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="text-sm font-medium">Recent salary payments</h2>
            <Link href="/admin/salaries" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              View all <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
          {overview.recentSalaries.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">No salary receipts yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Split</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overview.recentSalaries.map((credit) => (
                  <TableRow key={credit.id}>
                    <TableCell>
                      <Link href={`/admin/users/${credit.userId}`} className="font-medium hover:underline">
                        {credit.userName}
                      </Link>
                      <p className="text-xs text-muted-foreground">{dateTimeLabel(credit.confirmedAt)}</p>
                    </TableCell>
                    <TableCell className="font-medium">{naira(credit.amountMinor)}</TableCell>
                    <TableCell>
                      <StatusPill status={credit.source === "admin_test" ? "ADMIN TEST" : "PROVIDER"} />
                    </TableCell>
                    <TableCell>
                      {credit.executionStatus ? (
                        <StatusPill status={credit.executionStatus} />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      </div>
    </div>
  );
}
