export const instant = false;

import Link from "next/link";
import { Search } from "lucide-react";

import { getAdminService } from "@/server/services/admin";
import { requirePageUser } from "@/server/auth/page-session";
import { dateLabel, naira } from "@/lib/format";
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

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageUser("/admin/users");
  const params = await searchParams;
  const q = param(params.q)?.trim() || undefined;
  const page = Math.max(Number(param(params.page) ?? "1") || 1, 1);

  const result = await getAdminService().listUsers({
    ...(q ? { q } : {}),
    page,
    pageSize: 25,
  });
  const lastPage = Math.max(Math.ceil(result.total / result.pageSize), 1);

  const pageLink = (target: number) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (target > 1) search.set("page", String(target));
    const suffix = search.toString();
    return suffix ? `/admin/users?${suffix}` : "/admin/users";
  };

  return (
    <div>
      <PageHeader
        title="Manage Users"
        description="Search users, inspect verification and salary accounts, and run eligible test pay-ins."
      />

      <section className="rounded-2xl border border-border bg-white">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-medium">All users</h2>
            <p className="text-xs text-muted-foreground">{result.total} registered</p>
          </div>
          <form action="/admin/users" method="get" role="search" className="flex items-center gap-2">
            <Label htmlFor="user-search" className="sr-only">Search users</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-500" aria-hidden />
              <Input id="user-search" name="q" defaultValue={q ?? ""} placeholder="Name or email" className="h-10 w-full pl-9 sm:w-64" />
            </div>
            <Button type="submit" variant="outline" className="h-10">Search</Button>
            {q ? (
              <Button type="button" variant="ghost" className="h-10" asChild>
                <Link href="/admin/users">Reset</Link>
              </Button>
            ) : null}
          </form>
        </div>

        {result.users.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No users found"
              description={q ? "No user matches that search." : "No registered users yet."}
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead>KYC</TableHead>
                  <TableHead>Salary account</TableHead>
                  <TableHead>Total paid</TableHead>
                  <TableHead>Pay-in</TableHead>
                  <TableHead><span className="sr-only">Action</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <Link href={`/admin/users/${user.id}`} className="font-medium hover:underline">
                        {user.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{dateLabel(user.createdAt)}</TableCell>
                    <TableCell>
                      <StatusPill status={user.kycStatus} />
                      {!user.emailVerified ? (
                        <p className="mt-1 text-[11px] text-destructive">Email unverified</p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {user.salaryAccountMasked ? (
                        <span className="text-xs">
                          {user.salaryAccountMasked} ·{" "}
                          <span className="capitalize text-muted-foreground">{user.salaryAccountStatus}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">Not created</span>
                      )}
                    </TableCell>
                    <TableCell>{naira(user.totalPaidMinor)}</TableCell>
                    <TableCell>
                      {user.eligibleForPayIn ? (
                        <span className="rounded-full bg-[#e9f8ec] px-2 py-0.5 text-xs font-medium text-[#0f7a1c]">
                          Eligible
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">{user.ineligibleReason}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Link href={`/admin/users/${user.id}`} className="text-sm font-medium text-primary hover:underline">
                        Open
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
              <span>
                Page {result.page} of {lastPage} · {result.total} user{result.total === 1 ? "" : "s"}
              </span>
              <div className="flex gap-2">
                <Button asChild variant="outline" size="sm" disabled={page <= 1}>
                  <Link href={pageLink(Math.max(page - 1, 1))} aria-disabled={page <= 1}>
                    Previous
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" disabled={page >= lastPage}>
                  <Link href={pageLink(Math.min(page + 1, lastPage))} aria-disabled={page >= lastPage}>
                    Next
                  </Link>
                </Button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
