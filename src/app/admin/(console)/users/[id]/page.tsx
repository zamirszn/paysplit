export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";

import { NotFoundError } from "@/server/services/errors";
import { getAdminService } from "@/server/services/admin";
import { requirePageUser } from "@/server/auth/page-session";
import { dateLabel, dateTimeLabel, humanise, naira, signedNaira } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { CategoryChip } from "@/components/app/category";
import { AdminPayInForm } from "@/components/features/admin-pay-in-form";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageUser("/admin/users");
  const { id } = await params;

  let detail;
  try {
    detail = await getAdminService().getUserDetail(id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const { user, salaryAccount, eligibility } = detail;
  const stats = [
    { label: "Total salary paid", value: naira(user.totalPaidMinor) },
    { label: "Salary balance", value: naira(salaryAccount?.balanceMinor ?? "0") },
    { label: "Wallets", value: String(user.wallets) },
    { label: "Beneficiaries", value: String(user.beneficiaries) },
    { label: "Active rules", value: String(user.activeRules) },
  ];

  return (
    <div>
      <Link href="/admin/users" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back to users
      </Link>

      <PageHeader
        title={user.name}
        description={`${user.email} · joined ${dateLabel(user.createdAt)}`}
        action={<StatusPill status={user.kycStatus} />}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-white p-4">
            <p className="text-xs text-muted-foreground">{stat.label}</p>
            <p className="mt-1 text-lg font-semibold">{stat.value}</p>
          </div>
        ))}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-white p-5">
          <h2 className="text-sm font-medium">Admin test pay-in</h2>
          <p className="mb-3 text-xs text-muted-foreground">
            {user.eligibleForPayIn
              ? "Eligible: email verified, KYC approved and salary account active."
              : user.ineligibleReason}
          </p>
          <AdminPayInForm
            userId={user.id}
            eligible={user.eligibleForPayIn}
            ineligibleReason={user.ineligibleReason}
          />
        </section>

        <section className="space-y-4">
          <div className="rounded-2xl border border-border bg-white p-5">
            <h2 className="text-sm font-medium">Profile &amp; eligibility</h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div><dt className="text-xs text-muted-foreground">First name</dt><dd>{user.firstName}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Last name</dt><dd>{user.lastName}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Country</dt><dd>{user.country ?? "—"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Phone</dt><dd>{user.phone ?? "—"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Email verified</dt><dd>{user.emailVerified ? "Yes" : "No"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Role</dt><dd className="capitalize">{user.role}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Next step</dt><dd>{humanise(eligibility.nextStep)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Payday</dt><dd>{user.expectedSalaryDay ?? "—"}</dd></div>
            </dl>
            {eligibility.canUseFinancialFeatures ? (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-[#0f7a1c]">
                <ShieldCheck className="size-4" aria-hidden /> Financial features unlocked
              </p>
            ) : null}
          </div>

          <div className="rounded-2xl border border-border bg-white p-5">
            <h2 className="text-sm font-medium">Salary account</h2>
            {salaryAccount ? (
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Status</dt><dd className="capitalize">{salaryAccount.status}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Account</dt><dd className="font-mono">{salaryAccount.accountNumberMasked}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Name</dt><dd>{salaryAccount.accountName}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Bank</dt><dd>{salaryAccount.bankName}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Balance</dt><dd className="font-medium">{naira(salaryAccount.balanceMinor)}</dd></div>
              </dl>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">No salary account provisioned.</p>
            )}
          </div>
        </section>
      </div>

      <Section title="Split rules" count={detail.rules.length}>
        {detail.rules.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">No live rules.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rule</TableHead>
                <TableHead>Destination</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.rules.map((rule) => (
                <TableRow key={rule.id}>
                  <TableCell className="font-medium">{rule.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {rule.destination.name} ({rule.destinationType.toLowerCase()})
                  </TableCell>
                  <TableCell>{rule.method === "FIXED" ? naira(rule.fixedMinor) : `${(rule.percentBps ?? 0) / 100}%`}</TableCell>
                  <TableCell>{rule.priority}</TableCell>
                  <TableCell><StatusPill status={rule.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Wallets" count={detail.wallets.length}>
        {detail.wallets.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">No wallets.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Wallet</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.wallets.map((wallet) => (
                <TableRow key={wallet.id}>
                  <TableCell className="font-medium">
                    {wallet.name}
                    {wallet.archivedAt ? <span className="ml-2 text-xs text-muted-foreground">(archived)</span> : null}
                  </TableCell>
                  <TableCell><CategoryChip category={wallet.category} /></TableCell>
                  <TableCell className="font-medium">{naira(wallet.balanceMinor)}</TableCell>
                  <TableCell className="text-muted-foreground">{naira(wallet.targetMinor)}</TableCell>
                  <TableCell className="text-muted-foreground">{dateLabel(wallet.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Beneficiaries" count={detail.beneficiaries.length}>
        {detail.beneficiaries.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">No beneficiaries.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Bank</TableHead>
                <TableHead>Account</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.beneficiaries.map((beneficiary) => (
                <TableRow key={beneficiary.id}>
                  <TableCell className="font-medium">
                    {beneficiary.name}
                    {beneficiary.archivedAt ? <span className="ml-2 text-xs text-muted-foreground">(archived)</span> : null}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{beneficiary.bankName}</TableCell>
                  <TableCell className="font-mono text-xs">{beneficiary.accountNumberMasked}</TableCell>
                  <TableCell><CategoryChip category={beneficiary.category} /></TableCell>
                  <TableCell className="text-muted-foreground">{dateLabel(beneficiary.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Split executions" count={detail.executions.length}>
        {detail.executions.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">No splits have run.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Started</TableHead>
                <TableHead>Trigger</TableHead>
                <TableHead>Original</TableHead>
                <TableHead>Allocated</TableHead>
                <TableHead>Remaining</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.executions.map((execution) => (
                <TableRow key={execution.id}>
                  <TableCell className="text-muted-foreground">{dateTimeLabel(execution.startedAt)}</TableCell>
                  <TableCell>{humanise(execution.trigger)}</TableCell>
                  <TableCell>{naira(execution.originalMinor)}</TableCell>
                  <TableCell className="font-medium">{naira(execution.allocatedMinor)}</TableCell>
                  <TableCell>{naira(execution.remainderMinor)}</TableCell>
                  <TableCell><StatusPill status={execution.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Salary receipts" count={detail.salaryCredits.length}>
        {detail.salaryCredits.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">No salary receipts.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Confirmed</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Provider reference</TableHead>
                <TableHead>Split</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.salaryCredits.map((credit) => (
                <TableRow key={credit.id}>
                  <TableCell className="text-muted-foreground">{dateTimeLabel(credit.confirmedAt)}</TableCell>
                  <TableCell className="font-medium">{naira(credit.amountMinor)}</TableCell>
                  <TableCell>
                    <StatusPill status={credit.source === "admin_test" ? "ADMIN TEST" : "PROVIDER"} />
                  </TableCell>
                  <TableCell className="max-w-56 truncate font-mono text-xs" title={credit.providerReference}>
                    {credit.providerReference}
                  </TableCell>
                  <TableCell>
                    {credit.executionStatus ? <StatusPill status={credit.executionStatus} /> : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Recent transactions" count={detail.transactions.length}>
        {detail.transactions.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">No transactions.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Destination</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.transactions.map((transaction) => (
                <TableRow key={transaction.id}>
                  <TableCell className="text-muted-foreground">{dateTimeLabel(transaction.createdAt)}</TableCell>
                  <TableCell className="font-medium">{transaction.destination.label}</TableCell>
                  <TableCell className="text-muted-foreground">{transaction.description}</TableCell>
                  <TableCell><StatusPill status={transaction.status} /></TableCell>
                  <TableCell className="text-right font-medium">{signedNaira(transaction.amountMinor, transaction.direction)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-border bg-white">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h2 className="text-sm font-medium">{title}</h2>
        <span className="text-xs text-muted-foreground">{count}</span>
      </div>
      {children}
    </section>
  );
}
