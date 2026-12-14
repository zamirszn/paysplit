export const instant = false;

import Link from "next/link";

import { getAdminService } from "@/server/services/admin";
import { requirePageUser } from "@/server/auth/page-session";
import { dateTimeLabel, naira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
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

export default async function AdminSalariesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageUser("/admin/salaries");
  const params = await searchParams;
  const q = param(params.q)?.trim() || undefined;
  const from = param(params.from);
  const to = param(params.to);
  const page = Math.max(Number(param(params.page) ?? "1") || 1, 1);

  const result = await getAdminService().listSalaryCredits({
    ...(q ? { q } : {}),
    ...(from ? { from: new Date(`${from}T00:00:00+01:00`) } : {}),
    ...(to ? { to: new Date(`${to}T23:59:59.999+01:00`) } : {}),
    page,
    pageSize: 25,
  });
  const lastPage = Math.max(Math.ceil(result.total / result.pageSize), 1);

  const pageLink = (target: number) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (from) search.set("from", from);
    if (to) search.set("to", to);
    if (target > 1) search.set("page", String(target));
    const suffix = search.toString();
    return suffix ? `/admin/salaries?${suffix}` : "/admin/salaries";
  };

  return (
    <div>
      <PageHeader
        title="Salary transactions"
        description="Every confirmed salary receipt across the platform, including admin test credits (labelled)."
        action={
          <Button asChild variant="outline">
            <Link href="/admin">Back to overview</Link>
          </Button>
        }
      />

      <section className="rounded-2xl border border-border bg-white">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-sm text-muted-foreground">{result.total} receipt{result.total === 1 ? "" : "s"}</p>
          <form action="/admin/salaries" method="get" className="flex flex-wrap items-end gap-2" role="search">
            <div>
              <Label htmlFor="salary-q" className="mb-1 block text-xs">User or reference</Label>
              <Input id="salary-q" name="q" defaultValue={q ?? ""} placeholder="Search" className="h-10 w-44" />
            </div>
            <div>
              <Label htmlFor="salary-from" className="mb-1 block text-xs">From</Label>
              <Input id="salary-from" name="from" type="date" defaultValue={from ?? ""} className="h-10" />
            </div>
            <div>
              <Label htmlFor="salary-to" className="mb-1 block text-xs">To</Label>
              <Input id="salary-to" name="to" type="date" defaultValue={to ?? ""} className="h-10" />
            </div>
            <Button type="submit" variant="outline" className="h-10">Apply</Button>
          </form>
        </div>

        {result.salaries.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No salary receipts" description="Confirmed salary credits will appear here." />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Provider ref</TableHead>
                  <TableHead>Confirmed</TableHead>
                  <TableHead>Split</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.salaries.map((credit) => (
                  <TableRow key={credit.id}>
                    <TableCell>
                      <Link href={`/admin/users/${credit.userId}`} className="font-medium hover:underline">
                        {credit.userName}
                      </Link>
                      <p className="text-xs text-muted-foreground">{credit.userEmail}</p>
                    </TableCell>
                    <TableCell className="font-medium">{naira(credit.amountMinor)}</TableCell>
                    <TableCell>
                      <StatusPill status={credit.source === "admin_test" ? "ADMIN TEST" : "PROVIDER"} />
                    </TableCell>
                    <TableCell className="max-w-52 truncate font-mono text-xs" title={credit.providerReference}>
                      {credit.providerReference}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{dateTimeLabel(credit.confirmedAt)}</TableCell>
                    <TableCell>
                      {credit.executionId ? (
                        <StatusPill status={credit.executionStatus ?? "PENDING"} />
                      ) : (
                        <span className="text-xs text-muted-foreground">Not run</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
              <span>Page {result.page} of {lastPage}</span>
              <div className="flex gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={pageLink(Math.max(page - 1, 1))} aria-disabled={page <= 1}>Previous</Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href={pageLink(Math.min(page + 1, lastPage))} aria-disabled={page >= lastPage}>Next</Link>
                </Button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
