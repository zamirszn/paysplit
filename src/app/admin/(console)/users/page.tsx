export const instant = false;

import Link from "next/link";
import { Eye, Users } from "lucide-react";

import { getAdminService } from "@/server/services/admin";
import { requirePageUser } from "@/server/auth/page-session";
import { dateTimeLabel, naira } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/app/empty-state";
import { AdminKycLabel } from "@/components/features/admin-badges";
import { AdminPageHeader } from "@/components/features/admin-page-header";
import { AdminPagination } from "@/components/features/admin-pagination";
import { AdminSearchForm } from "@/components/features/admin-search-form";
import { AdminStatCard } from "@/components/features/admin-stat-card";
import {
  formatCount,
  hasNonZeroAmount,
  verificationRatePercent,
} from "@/components/features/admin-display";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const PAGE_SIZE = 10;
const FILTER_FETCH_LIMIT = 100;

const ICON_LINK =
  "inline-grid size-11 shrink-0 place-items-center rounded-lg text-[#5f5f5f] hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const FILTERS = [
  { label: "All", value: undefined },
  { label: "Verified", value: "verified" },
  { label: "Unverified", value: "unverified" },
] as const;

function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function usersHref(input: { q?: string; verification?: string }): string {
  const search = new URLSearchParams();
  if (input.q) search.set("q", input.q);
  if (input.verification) search.set("verification", input.verification);
  const suffix = search.toString();
  return suffix ? `/admin/users?${suffix}` : "/admin/users";
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageUser("/admin/users");
  const params = await searchParams;
  const q = param(params.q)?.trim() || undefined;
  const page = Math.max(Number(param(params.page) ?? "1") || 1, 1);
  const verificationRaw = param(params.verification);
  const verification =
    verificationRaw === "verified" || verificationRaw === "unverified"
      ? verificationRaw
      : undefined;

  const service = getAdminService();
  const [overview, result] = await Promise.all([
    service.overview(),
    verification
      ? service.listUsers({ ...(q ? { q } : {}), page: 1, pageSize: FILTER_FETCH_LIMIT })
      : service.listUsers({ ...(q ? { q } : {}), page, pageSize: PAGE_SIZE }),
  ]);

  const filtered =
    verification === "verified"
      ? result.users.filter((row) => row.kycStatus === "APPROVED")
      : verification === "unverified"
        ? result.users.filter((row) => row.kycStatus !== "APPROVED")
        : result.users;

  const total = verification ? filtered.length : result.total;
  const lastPage = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  let currentPage = Math.min(page, lastPage);
  let rows = verification
    ? filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
    : result.users;

  // A stale page query beyond the last page is normalised to the last page.
  if (!verification && rows.length === 0 && result.total > 0 && page > lastPage) {
    const clamped = await service.listUsers({
      ...(q ? { q } : {}),
      page: lastPage,
      pageSize: PAGE_SIZE,
    });
    rows = clamped.users;
    currentPage = lastPage;
  }

  const filterCapped = Boolean(verification && result.total > FILTER_FETCH_LIMIT);
  const rate = verificationRatePercent(overview.totals.kycApproved, overview.totals.users);
  const hasFilters = Boolean(q || verification);

  return (
    <div>
      <AdminPageHeader
        title="Users"
        crumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Manage Users" }]}
      />

      <section aria-label="User totals" className="grid gap-5 md:grid-cols-3">
        <AdminStatCard
          label="Total Users"
          value={formatCount(overview.totals.users)}
          hint="Enrolled Employees"
          href="/admin/users"
        />
        <AdminStatCard
          label="Verified Users"
          value={formatCount(overview.totals.kycApproved)}
          hint={`${rate}% verification rate`}
          href="/admin/users?verification=verified"
        />
        <AdminStatCard
          label="Pending Verification"
          value={formatCount(overview.totals.kycPending)}
          hint="Pending compliance ID review"
          href="/admin/users?verification=unverified"
        />
      </section>

      <section
        aria-labelledby="all-employee-heading"
        className="mt-7 overflow-hidden rounded-2xl border border-border bg-white"
      >
        <div className="flex flex-col gap-3 px-4 pb-3 pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 id="all-employee-heading" className="text-base font-medium">
              All Employee
            </h2>
            {hasFilters ? (
              <p className="mt-0.5 text-xs text-[#555653]">
                {formatCount(total)} match{total === 1 ? "" : "es"}
                {q ? ` for “${q}”` : ""}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <AdminSearchForm
              action="/admin/users"
              id="user-search"
              defaultValue={q}
              label="Search employees"
              placeholder="Search"
              hidden={{ verification }}
              className="w-full sm:w-[190px]"
              inputClassName="w-full"
            />
            <nav
              aria-label="Filter employees by verification"
              className="inline-flex w-fit items-center rounded-lg bg-[#f5f5f5] p-1"
            >
              {FILTERS.map((filter) => {
                const active = verification === filter.value;
                return (
                  <Link
                    key={filter.label}
                    href={usersHref({ q, verification: filter.value })}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex h-11 items-center rounded-md px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      active
                        ? "bg-white text-foreground shadow-[0_1px_2px_rgba(0,0,0,.08)]"
                        : "text-[#555653] hover:text-foreground",
                    )}
                  >
                    {filter.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {filterCapped ? (
          <p className="mx-4 mb-3 rounded-lg bg-[#f5f5f5] px-3 py-2 text-xs text-[#555653]">
            Verification filtering applies to the first {FILTER_FETCH_LIMIT} matching users. Refine
            the search to narrow results.
          </p>
        ) : null}

        {rows.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Users}
              title={hasFilters ? "No employees match these filters" : "No employees yet"}
              description={
                hasFilters
                  ? "Try a different name, email or verification filter."
                  : "Registered employees will appear here once they create an account."
              }
              action={
                hasFilters ? (
                  <Button asChild variant="outline" className="h-11">
                    <Link href="/admin/users">Clear filters</Link>
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableCaption className="sr-only">All employees</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead>Date Joined</TableHead>
                  <TableHead>KYC Verification</TableHead>
                  <TableHead>Salary Account</TableHead>
                  <TableHead>Total Amount paid</TableHead>
                  <TableHead>Pay date</TableHead>
                  <TableHead>Salary Amount</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((employee) => {
                  const hasPaid = hasNonZeroAmount(employee.totalPaidMinor);
                  return (
                    <TableRow key={employee.id}>
                      <TableCell>
                        <Link
                          href={`/admin/users/${employee.id}`}
                          className="block max-w-[180px] truncate font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          {employee.name}
                        </Link>
                        <p
                          className="max-w-[180px] truncate text-xs text-[#555653]"
                          title={employee.email}
                        >
                          {employee.email}
                        </p>
                      </TableCell>
                      <TableCell className="text-[13px] text-[#414141]">
                        <span title="Not included in the employee list response">—</span>
                      </TableCell>
                      <TableCell className="text-[13px] text-[#414141]">
                        {dateTimeLabel(employee.createdAt)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <AdminKycLabel status={employee.kycStatus} />
                          {!employee.emailVerified ? (
                            <span className="text-[11px] font-medium text-[#a83423]">
                              Email unverified
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        {employee.salaryAccountMasked ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[13px] font-medium">PaySplit salary account</span>
                            <span className="font-mono text-[11px] text-[#555653]">
                              {employee.salaryAccountMasked} NGN
                            </span>
                          </div>
                        ) : (
                          <span className="text-[13px] text-[#555653]">Not created</span>
                        )}
                      </TableCell>
                      <TableCell className="text-[13px] font-medium">
                        {naira(employee.totalPaidMinor)}
                      </TableCell>
                      <TableCell className="text-[13px] text-[#555653]">
                        <span title="Not included in the employee list response">—</span>
                      </TableCell>
                      <TableCell className="text-[13px] text-[#555653]">
                        <span title="Not included in the employee list response">—</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          {hasPaid ? (
                            <span
                              className="text-[13px] font-medium text-[#0f7a1c]"
                              title="Has received at least one provider salary payment"
                            >
                              Paid
                            </span>
                          ) : employee.eligibleForPayIn ? (
                            <Button asChild className="h-11 rounded-lg px-4 text-[13px]">
                              <Link href={`/admin/users/${employee.id}?pay=1#admin-test-pay-in`}>
                                Pay salary
                              </Link>
                            </Button>
                          ) : (
                            <span
                              className="max-w-[150px] text-right text-[11px] leading-tight text-[#555653]"
                              title={employee.ineligibleReason ?? "Not eligible for a test pay-in"}
                            >
                              {employee.ineligibleReason ?? "Not eligible"}
                            </span>
                          )}
                          <Link
                            href={`/admin/users/${employee.id}`}
                            aria-label={`View ${employee.name}`}
                            className={ICON_LINK}
                          >
                            <Eye className="size-[18px]" aria-hidden />
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            <AdminPagination
              page={currentPage}
              pageSize={PAGE_SIZE}
              total={total}
              basePath="/admin/users"
              query={{ q, verification }}
              unitLabel="activity entries"
            />
          </>
        )}
      </section>
    </div>
  );
}
