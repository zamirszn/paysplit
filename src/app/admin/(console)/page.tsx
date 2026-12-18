export const instant = false;

import Link from "next/link";
import { ArrowDownToLine, ArrowRight, Eye, Receipt, ShieldAlert, Users } from "lucide-react";

import { getAdminService } from "@/server/services/admin";
import { requirePageUser } from "@/server/auth/page-session";
import { dateLabel, naira, signedNaira } from "@/lib/format";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
import { AdminSearchForm } from "@/components/features/admin-search-form";
import { AdminSourceBadge, AdminSplitStatus } from "@/components/features/admin-badges";
import { AdminStatCard } from "@/components/features/admin-stat-card";
import {
  formatCount,
  greetingDateParts,
  greetingForNow,
  kycSummary,
  shortReference,
  verificationRatePercent,
} from "@/components/features/admin-display";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ICON_LINK =
  "inline-grid size-11 place-items-center rounded-lg text-[#5f5f5f] hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export default async function AdminOverviewPage() {
  const user = await requirePageUser("/admin");
  const overview = await getAdminService().overview();
  const { totals } = overview;

  const firstName = user.firstName || user.name.split(/\s+/)[0] || "Admin";
  const greeting = greetingForNow();
  const today = greetingDateParts();
  const rate = verificationRatePercent(totals.kycApproved, totals.users);

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em] sm:text-[36px]">
          {greeting}, {firstName}!
        </h1>
        <p className="mt-2 text-sm text-[#414141]">
          <span className="font-semibold">{today.weekday},</span> {today.rest}
        </p>
      </header>

      <section aria-label="Platform overview" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Total Users"
          value={formatCount(totals.users)}
          hint="Enrolled Employees"
          href="/admin/users"
          linkLabel="Browse/view all"
        />
        <AdminStatCard
          label="Verified Users"
          value={formatCount(totals.kycApproved)}
          hint={`${rate}% verification rate`}
          href="/admin/users?verification=verified"
        />
        <AdminStatCard
          label="Pending Verification"
          value={formatCount(totals.kycPending)}
          hint="Pending compliance ID review"
          href="/admin/users?verification=unverified"
        />
        <AdminStatCard
          label="Total Salary Paid"
          value={naira(totals.salaryPaidMinor)}
          hint="Disbursed from provider receipts"
          href="/admin/salaries"
        />
      </section>

      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#555653]">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4e8] px-2.5 py-0.5 font-medium text-[#9a5300]">
          <ShieldAlert className="size-3.5" aria-hidden />
          Admin test credits
        </span>
        <span>
          Excluded from Total Salary Paid:{" "}
          <strong className="font-medium text-foreground">{naira(totals.adminTestPaidMinor)}</strong>.
        </span>
        <span>
          Platform totals: {formatCount(totals.salaryCredits)} salary receipt
          {totals.salaryCredits === 1 ? "" : "s"} · {formatCount(totals.wallets)} wallets ·{" "}
          {formatCount(totals.beneficiaries)} beneficiaries · {formatCount(totals.activeRules)} active
          rules.
        </span>
      </p>

      <div className="mt-7 rounded-2xl border border-border bg-white p-4 sm:p-5">
        <div className="grid gap-4 xl:grid-cols-2">
          <section
            aria-labelledby="recent-users-heading"
            className="flex flex-col rounded-xl border border-border bg-white"
          >
            <div className="flex flex-col gap-3 px-4 pb-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 id="recent-users-heading" className="text-base font-medium">
                Recent Users
              </h2>
              <AdminSearchForm
                action="/admin/users"
                id="overview-user-search"
                label="Search users"
                placeholder="Search"
                className="w-full sm:w-[180px]"
                inputClassName="w-full"
              />
            </div>

            {overview.recentUsers.length === 0 ? (
              <div className="flex-1 p-4">
                <EmptyState
                  icon={Users}
                  title="No users yet"
                  description="Registered employees will appear here as they join PaySplit."
                />
              </div>
            ) : (
              <div className="flex-1">
                <Table>
                  <TableCaption className="sr-only">Recent users</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead>Verification</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overview.recentUsers.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>
                          <Link
                            href={`/admin/users/${row.id}`}
                            className="font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            {row.name}
                          </Link>
                          <p className="mt-0.5 max-w-[180px] truncate text-xs text-[#555653]">
                            {row.email}
                          </p>
                        </TableCell>
                        <TableCell className="text-[#414141]">{dateLabel(row.createdAt)}</TableCell>
                        <TableCell>
                          <span className="text-[13px] font-medium text-foreground">
                            {kycSummary(row.kycStatus).label}
                          </span>
                        </TableCell>
                        <TableCell>
                          <StatusPill status={row.emailVerified ? "ACTIVE" : "PENDING"} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Link
                            href={`/admin/users/${row.id}`}
                            aria-label={`View ${row.name}`}
                            className={ICON_LINK}
                          >
                            <Eye className="size-[18px]" aria-hidden />
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-[13px]">
              <p className="text-[#555653]">
                Showing {overview.recentUsers.length} of {formatCount(totals.users)} activity entries
              </p>
              <Link
                href="/admin/users"
                className="inline-flex min-h-11 items-center gap-1 rounded-md font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                View Full List <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          </section>

          <section
            aria-labelledby="recent-salary-heading"
            className="flex flex-col rounded-xl border border-border bg-white"
          >
            <div className="flex flex-col gap-3 px-4 pb-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 id="recent-salary-heading" className="text-base font-medium">
                Recent Salary payment
              </h2>
              <AdminSearchForm
                action="/admin/salaries"
                id="overview-salary-search"
                label="Search salary payments"
                placeholder="Search"
                className="w-full sm:w-[180px]"
                inputClassName="w-full"
              />
            </div>

            {overview.recentSalaries.length === 0 ? (
              <div className="flex-1 p-4">
                <EmptyState
                  icon={Receipt}
                  title="No salary payments yet"
                  description="Confirmed provider receipts and admin test credits will appear here."
                />
              </div>
            ) : (
              <div className="flex-1">
                <Table>
                  <TableCaption className="sr-only">Recent salary payments</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Pay ID</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overview.recentSalaries.map((credit) => (
                      <TableRow key={credit.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <span
                              className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-primary"
                              aria-hidden
                            >
                              <Receipt className="size-4" />
                            </span>
                            <div className="min-w-0">
                              <Link
                                href={`/admin/users/${credit.userId}?tab=transactions#salary-receipts`}
                                className="block max-w-[170px] truncate font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                              >
                                {credit.userName}
                              </Link>
                              <p className="max-w-[170px] truncate text-xs text-[#555653]">
                                {credit.userEmail}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className="max-w-[150px] truncate font-mono text-xs text-[#414141]"
                              title={credit.providerReference}
                            >
                              {shortReference(credit.providerReference, 20)}
                            </span>
                            {credit.source === "admin_test" ? (
                              <AdminSourceBadge source={credit.source} />
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <AdminSplitStatus status={credit.executionStatus} emptyLabel="No split" />
                        </TableCell>
                        <TableCell className="text-right font-medium text-primary">
                          {signedNaira(credit.amountMinor, "OUT")}
                        </TableCell>
                        <TableCell className="text-right">
                          <Link
                            href={`/admin/users/${credit.userId}?tab=transactions#salary-receipts`}
                            aria-label={`View ${credit.userName}'s salary payment`}
                            className={ICON_LINK}
                          >
                            <ArrowDownToLine className="size-[18px]" aria-hidden />
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-[13px]">
              <p className="text-[#555653]">
                Showing {overview.recentSalaries.length} of {formatCount(totals.salaryCredits)} activity
                entries
              </p>
              <Link
                href="/admin/salaries"
                className="inline-flex min-h-11 items-center gap-1 rounded-md font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                View Full Ledger <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
