export const instant = false;

import Link from "next/link";
import { Eye, Receipt, ShieldAlert } from "lucide-react";

import { getAdminService } from "@/server/services/admin";
import { requirePageUser } from "@/server/auth/page-session";
import { dateTimeLabel, naira } from "@/lib/format";
import { EmptyState } from "@/components/app/empty-state";
import { AdminPageHeader } from "@/components/features/admin-page-header";
import { AdminPagination } from "@/components/features/admin-pagination";
import { AdminSourceBadge, AdminSplitStatus } from "@/components/features/admin-badges";
import { formatCount, shortReference } from "@/components/features/admin-display";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const ICON_LINK =
  "inline-grid size-11 shrink-0 place-items-center rounded-lg text-[#5f5f5f] hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminSalariesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageUser("/admin/salaries");
  const params = await searchParams;
  const q = param(params.q)?.trim() || undefined;
  const fromRaw = param(params.from);
  const toRaw = param(params.to);
  const from = fromRaw && DATE_PATTERN.test(fromRaw) ? fromRaw : undefined;
  const to = toRaw && DATE_PATTERN.test(toRaw) ? toRaw : undefined;
  const dateRangeInvalid = Boolean(from && to && from > to);
  const page = Math.max(Number(param(params.page) ?? "1") || 1, 1);

  const service = getAdminService();
  const buildQuery = (targetPage: number) => ({
    ...(q ? { q } : {}),
    ...(from && !dateRangeInvalid ? { from: new Date(`${from}T00:00:00+01:00`) } : {}),
    ...(to && !dateRangeInvalid ? { to: new Date(`${to}T23:59:59.999+01:00`) } : {}),
    page: targetPage,
    pageSize: PAGE_SIZE,
  });

  let result = await service.listSalaryCredits(buildQuery(page));
  const lastPage = Math.max(Math.ceil(result.total / PAGE_SIZE), 1);
  let currentPage = Math.min(page, lastPage);
  if (result.salaries.length === 0 && result.total > 0 && page > lastPage) {
    result = await service.listSalaryCredits(buildQuery(lastPage));
    currentPage = lastPage;
  }

  const hasFilters = Boolean(q || from || to);

  return (
    <div>
      <AdminPageHeader
        title="Salary transactions"
        crumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Manage Users", href: "/admin/users" },
          { label: "Salary transactions" },
        ]}
      />

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#f3d7b5] bg-[#fff9f1] px-4 py-3 text-[13px] leading-relaxed text-[#7a4200]">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>
          <strong className="font-semibold">Admin test credits</strong> are ledger-backed test
          activity recorded because the HePaid sandbox has no pay-in API. They are labelled here,
          never presented as provider receipts, and excluded from Total Salary Paid.
        </p>
      </div>

      <section
        aria-labelledby="salary-receipts-heading"
        className="overflow-hidden rounded-2xl border border-border bg-white"
      >
        <div className="flex flex-col gap-4 px-4 pb-4 pt-4 sm:px-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 id="salary-receipts-heading" className="text-base font-medium">
              All salary transactions
            </h2>
            <p className="mt-0.5 text-xs text-[#555653]">
              {formatCount(result.total)} receipt{result.total === 1 ? "" : "s"}
            </p>
          </div>

          <form
            action="/admin/salaries"
            method="get"
            role="search"
            aria-label="Filter salary transactions"
            className="flex flex-wrap items-end gap-2"
          >
            <div className="w-full sm:w-auto">
              <Label htmlFor="salary-q" className="mb-1 block text-xs text-[#555653]">
                User or reference
              </Label>
              <Input
                id="salary-q"
                name="q"
                type="search"
                defaultValue={q ?? ""}
                placeholder="Search"
                className="h-11 w-full rounded-lg sm:w-48"
              />
            </div>
            <div>
              <Label htmlFor="salary-from" className="mb-1 block text-xs text-[#555653]">
                From
              </Label>
              <Input
                id="salary-from"
                name="from"
                type="date"
                defaultValue={from ?? ""}
                className="h-11 rounded-lg"
              />
            </div>
            <div>
              <Label htmlFor="salary-to" className="mb-1 block text-xs text-[#555653]">
                To
              </Label>
              <Input
                id="salary-to"
                name="to"
                type="date"
                defaultValue={to ?? ""}
                className="h-11 rounded-lg"
              />
            </div>
            <Button type="submit" className="h-11 rounded-lg px-5">
              Apply
            </Button>
            {hasFilters ? (
              <Button asChild variant="ghost" className="h-11 rounded-lg px-3">
                <Link href="/admin/salaries">Clear</Link>
              </Button>
            ) : null}
          </form>
        </div>

        {dateRangeInvalid ? (
          <p
            role="alert"
            className="mx-4 mb-3 rounded-lg bg-[#fdecea] px-3 py-2.5 text-sm text-destructive sm:mx-5"
          >
            The end date must be on or after the start date. Date filters were not applied.
          </p>
        ) : null}

        {result.salaries.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              icon={Receipt}
              title={hasFilters ? "No salary receipts match these filters" : "No salary receipts yet"}
              description={
                hasFilters
                  ? "Try a different search term or date range."
                  : "Confirmed salary credits and admin test credits will appear here."
              }
              action={
                hasFilters ? (
                  <Button asChild variant="outline" className="h-11">
                    <Link href="/admin/salaries">Clear filters</Link>
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableCaption className="sr-only">Salary transactions</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Pay ID</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Confirmed</TableHead>
                  <TableHead>Split</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.salaries.map((credit) => (
                  <TableRow key={credit.id}>
                    <TableCell>
                      <Link
                        href={`/admin/users/${credit.userId}?tab=transactions#salary-receipts`}
                        className="block max-w-[190px] truncate font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {credit.userName}
                      </Link>
                      <p className="max-w-[190px] truncate text-xs text-[#555653]">
                        {credit.userEmail}
                      </p>
                    </TableCell>
                    <TableCell>
                      <span
                        className="block max-w-52 truncate font-mono text-xs text-[#414141]"
                        title={credit.providerReference}
                      >
                        {shortReference(credit.providerReference, 26)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <AdminSourceBadge source={credit.source} />
                    </TableCell>
                    <TableCell className="text-[13px] font-medium">
                      {naira(credit.amountMinor)}
                    </TableCell>
                    <TableCell className="text-[13px] text-[#414141]">
                      {dateTimeLabel(credit.confirmedAt)}
                    </TableCell>
                    <TableCell>
                      <AdminSplitStatus status={credit.executionStatus} emptyLabel="Not run" />
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/admin/users/${credit.userId}?tab=transactions#salary-receipts`}
                        aria-label={`View ${credit.userName}'s salary receipt`}
                        className={ICON_LINK}
                      >
                        <Eye className="size-[18px]" aria-hidden />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <AdminPagination
              page={currentPage}
              pageSize={PAGE_SIZE}
              total={result.total}
              basePath="/admin/salaries"
              query={{ q, from, to }}
              unitLabel="salary receipts"
            />
          </>
        )}
      </section>
    </div>
  );
}
