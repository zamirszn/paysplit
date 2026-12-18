export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldAlert } from "lucide-react";

import { NotFoundError } from "@/server/services/errors";
import { getAdminService, type AdminUserDetail } from "@/server/services/admin";
import { requirePageUser } from "@/server/auth/page-session";
import {
  bpsToPercent,
  bpsToPercentNumber,
  dateLabel,
  dateTimeLabel,
  humanise,
  initials,
  naira,
  signedNaira,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { StatusPill } from "@/components/app/status-pill";
import { ProgressBar } from "@/components/app/progress-bar";
import { CategoryChip, categoryStyle } from "@/components/app/category";
import { AdminPayInForm } from "@/components/features/admin-pay-in-form";
import { AdminPageHeader } from "@/components/features/admin-page-header";
import { AdminSourceBadge, AdminSplitStatus, AdminKycPill } from "@/components/features/admin-badges";
import { AdminStatCard } from "@/components/features/admin-stat-card";
import { isoDateLabel, ordinalDay, shortReference } from "@/components/features/admin-display";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const TABS = [
  { key: "transactions", label: "Transactions" },
  { key: "split", label: "Split" },
  { key: "wallets", label: "Wallets" },
  { key: "beneficiaries", label: "Beneficiary" },
  { key: "profile", label: "Profile & Verification" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function normalizeTab(value: string | undefined): TabKey {
  return TABS.find((tab) => tab.key === value)?.key ?? "split";
}

function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function DetailPanel({
  id,
  title,
  description,
  count,
  children,
}: {
  id?: string;
  title: string;
  description?: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 overflow-hidden rounded-xl border border-border bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3.5 sm:px-5">
        <div>
          <h2 className="text-base font-medium">{title}</h2>
          {description ? <p className="mt-0.5 text-xs text-[#555653]">{description}</p> : null}
        </div>
        {count !== undefined ? (
          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-[#555653]">
            {count}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function DetailEmpty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-[#555653]">{children}</p>;
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-[#555653]">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-foreground">{children}</dd>
    </div>
  );
}

export default async function AdminUserDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageUser("/admin/users");
  const { id } = await params;
  const sp = await searchParams;
  const tab = normalizeTab(param(sp.tab));
  const autoFocusPayIn = param(sp.pay) === "1";

  let detail: AdminUserDetail;
  try {
    detail = await getAdminService().getUserDetail(id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const { user, salaryAccount, eligibility } = detail;
  const tabHref = (target: TabKey) => `/admin/users/${user.id}?tab=${target}`;

  const activeWallets = detail.wallets.filter((wallet) => !wallet.archivedAt);
  const activeBeneficiaries = detail.beneficiaries.filter((item) => !item.archivedAt);
  const walletCategoryCount = new Set(activeWallets.map((wallet) => wallet.category)).size;
  const beneficiaryCategoryCount = new Set(
    activeBeneficiaries.map((item) => item.category),
  ).size;

  return (
    <div>
      <AdminPageHeader
        title="Users"
        crumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Manage Users", href: "/admin/users" },
          { label: user.name },
        ]}
      />

      <section
        aria-labelledby="employee-heading"
        className="rounded-2xl border border-border bg-[#f8f9fa] p-5 sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <span
            className="grid size-20 shrink-0 place-items-center rounded-full bg-accent text-2xl font-semibold text-primary"
            aria-hidden
          >
            {initials(user.name) || "PS"}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="employee-heading"
                className="break-words text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[28px]"
              >
                {user.name}
              </h2>
              <AdminKycPill status={user.kycStatus} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#414141]">
              <span className="break-all">{user.email}</span>
              <span>
                Country: <span className="text-[#555653]">{user.country ?? "—"}</span>
              </span>
              <span>
                Joined: <span className="text-[#555653]">{isoDateLabel(user.createdAt)}</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Employee summary" className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Active Wallet"
          value={String(activeWallets.length)}
          hint={
            activeWallets.length === 0
              ? "No wallets yet"
              : `Across ${walletCategoryCount} ${walletCategoryCount === 1 ? "category" : "categories"}`
          }
          href={tabHref("wallets")}
        />
        <AdminStatCard
          label="Saved Beneficiaries"
          value={String(activeBeneficiaries.length)}
          hint={
            activeBeneficiaries.length === 0
              ? "No beneficiaries yet"
              : `Across ${beneficiaryCategoryCount} ${
                  beneficiaryCategoryCount === 1 ? "category" : "categories"
                }`
          }
          href={tabHref("beneficiaries")}
        />
        <AdminStatCard
          label="Active Split Rule"
          value={String(user.activeRules)}
          hint={user.activeRules === 0 ? "No active rules" : "Running on each salary credit"}
          href={tabHref("split")}
        />
        <AdminStatCard
          label="Expected Salary Date"
          value={
            user.expectedSalaryDay ? `${ordinalDay(user.expectedSalaryDay)} of month` : "Not set"
          }
          hint={user.expectedSalaryDay ? "Expected payday" : "No payday set yet"}
          href={tabHref("profile")}
        />
      </section>

      <div className="mt-6 overflow-x-auto pb-1">
        <nav
          aria-label="Employee sections"
          className="inline-flex w-max items-center gap-1 rounded-xl bg-[#f5f5f5] p-1"
        >
          {TABS.map((item) => {
            const active = item.key === tab;
            return (
              <Link
                key={item.key}
                href={tabHref(item.key)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center rounded-lg px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  active
                    ? "bg-white text-foreground shadow-[0_1px_2px_rgba(0,0,0,.08)]"
                    : "text-[#555653] hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
        {tab === "split" ? (
          <div className="space-y-5">
            <section
              id="admin-test-pay-in"
              className="scroll-mt-24 rounded-xl border border-border bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-medium">Admin test pay-in</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4e8] px-2.5 py-0.5 text-[11px] font-medium text-[#9a5300]">
                  <ShieldAlert className="size-3.5" aria-hidden />
                  Admin test credit only
                </span>
              </div>
              <p className="mt-1.5 text-sm text-[#555653]">
                {user.eligibleForPayIn
                  ? "Eligible: email verified, KYC approved and salary account active. Runs the live split planner against this employee's ledger."
                  : "A verified email, approved KYC and an active salary account are required to record a test credit."}
              </p>
              <div className="mt-4">
                <AdminPayInForm
                  userId={user.id}
                  eligible={user.eligibleForPayIn}
                  ineligibleReason={user.ineligibleReason}
                  autoFocusAmount={autoFocusPayIn}
                />
              </div>
            </section>

            <DetailPanel title="All Split Rules" count={detail.rules.length}>
              {detail.rules.length === 0 ? (
                <DetailEmpty>No split rules configured for this employee.</DetailEmpty>
              ) : (
                <Table>
                  <TableCaption className="sr-only">Split rules</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rule Name</TableHead>
                      <TableHead>Destination</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Date Created</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.rules.map((rule) => (
                      <TableRow key={rule.id}>
                        <TableCell className="font-medium">{rule.name}</TableCell>
                        <TableCell className="text-[13px] text-[#414141]">
                          {rule.destination.name}{" "}
                          <span className="text-[#555653]">
                            ({rule.destinationType === "WALLET" ? "wallet" : "beneficiary"})
                          </span>
                        </TableCell>
                        <TableCell className="text-[13px]">
                          {rule.method === "FIXED" ? naira(rule.fixedMinor) : bpsToPercent(rule.percentBps)}
                        </TableCell>
                        <TableCell className="text-[13px]">{rule.priority}</TableCell>
                        <TableCell className="text-[13px] text-[#414141]">
                          {dateTimeLabel(rule.createdAt)}
                        </TableCell>
                        <TableCell>
                          <StatusPill status={rule.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </DetailPanel>

            <DetailPanel title="Split Executions" count={detail.executions.length}>
              {detail.executions.length === 0 ? (
                <DetailEmpty>No splits have run for this employee yet.</DetailEmpty>
              ) : (
                <Table>
                  <TableCaption className="sr-only">Split executions</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Started</TableHead>
                      <TableHead>Reference</TableHead>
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
                        <TableCell className="text-[13px] text-[#414141]">
                          {dateTimeLabel(execution.startedAt)}
                        </TableCell>
                        <TableCell>
                          <span
                            className="block max-w-48 truncate font-mono text-xs text-[#414141]"
                            title={execution.reference}
                          >
                            {shortReference(execution.reference, 24)}
                          </span>
                        </TableCell>
                        <TableCell>
                          {execution.trigger === "ADMIN_TEST" ? (
                            <AdminSourceBadge source="admin_test" />
                          ) : (
                            <span className="text-[13px] text-[#414141]">
                              {humanise(execution.trigger)}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-[13px]">{naira(execution.originalMinor)}</TableCell>
                        <TableCell className="text-[13px] font-medium">
                          {naira(execution.allocatedMinor)}
                        </TableCell>
                        <TableCell className="text-[13px]">{naira(execution.remainderMinor)}</TableCell>
                        <TableCell>
                          <AdminSplitStatus status={execution.status} emptyLabel="—" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </DetailPanel>
          </div>
        ) : null}

        {tab === "wallets" ? (
          <div className="space-y-5">
            {detail.wallets.length === 0 ? (
              <DetailPanel title="Wallets" count={0}>
                <DetailEmpty>
                  No wallets yet. This employee has not created a savings wallet.
                </DetailEmpty>
              </DetailPanel>
            ) : (
              <>
                <section aria-label="Wallet overview" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {detail.wallets.map((wallet) => {
                    const style = categoryStyle(wallet.category);
                    return (
                      <article
                        key={wallet.id}
                        className={cn("rounded-2xl border border-black/5 p-4", style.bg)}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={cn(
                                "grid size-10 shrink-0 place-items-center rounded-lg bg-white/80 text-sm font-semibold",
                                style.fg,
                              )}
                              aria-hidden
                            >
                              {style.label.slice(0, 1)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{wallet.name}</p>
                              <p className="text-xs text-[#414141]">
                                {style.label}
                                {wallet.archivedAt ? " · Archived" : ""}
                              </p>
                            </div>
                          </div>
                          <p className="shrink-0 text-lg font-semibold text-foreground">
                            {naira(wallet.balanceMinor)}
                          </p>
                        </div>

                        <div className="mt-4">
                          {wallet.targetMinor ? (
                            <ProgressBar
                              value={bpsToPercentNumber(wallet.targetProgressBps)}
                              label={`Target: ${naira(wallet.targetMinor)}`}
                            />
                          ) : (
                            <p className="text-xs text-[#414141]">No savings target set.</p>
                          )}
                        </div>

                        <div className="mt-3 border-t border-black/10 pt-2.5 text-xs text-[#414141]">
                          Created: {dateLabel(wallet.createdAt)}
                        </div>
                      </article>
                    );
                  })}
                </section>

                <DetailPanel title="All Wallets" count={detail.wallets.length}>
                  <Table>
                    <TableCaption className="sr-only">Wallets</TableCaption>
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
                            {wallet.archivedAt ? (
                              <span className="ml-2 text-xs font-normal text-[#555653]">(archived)</span>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <CategoryChip category={wallet.category} />
                          </TableCell>
                          <TableCell className="text-[13px] font-medium">
                            {naira(wallet.balanceMinor)}
                          </TableCell>
                          <TableCell className="text-[13px] text-[#414141]">
                            {wallet.targetMinor ? naira(wallet.targetMinor) : "No target"}
                          </TableCell>
                          <TableCell className="text-[13px] text-[#414141]">
                            {dateLabel(wallet.createdAt)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </DetailPanel>
              </>
            )}
          </div>
        ) : null}

        {tab === "beneficiaries" ? (
          <DetailPanel title="All Beneficiary" count={detail.beneficiaries.length}>
            {detail.beneficiaries.length === 0 ? (
              <DetailEmpty>No beneficiaries saved yet.</DetailEmpty>
            ) : (
              <Table>
                <TableCaption className="sr-only">Beneficiaries</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Recipient / Entity</TableHead>
                    <TableHead>Bank Name</TableHead>
                    <TableHead>Account Number</TableHead>
                    <TableHead>Account Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.beneficiaries.map((beneficiary) => (
                    <TableRow key={beneficiary.id}>
                      <TableCell className="font-medium">
                        {beneficiary.name}
                        {beneficiary.archivedAt ? (
                          <span className="ml-2 text-xs font-normal text-[#555653]">(archived)</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-[13px] text-[#414141]">
                        {beneficiary.bankName}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-[#414141]">
                        {beneficiary.accountNumberMasked}
                      </TableCell>
                      <TableCell className="text-[13px] text-[#414141]">
                        {beneficiary.accountName}
                      </TableCell>
                      <TableCell>
                        <CategoryChip category={beneficiary.category} />
                      </TableCell>
                      <TableCell className="text-[13px] text-[#414141]">
                        {dateLabel(beneficiary.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </DetailPanel>
        ) : null}

        {tab === "transactions" ? (
          <div className="space-y-5">
            <DetailPanel
              id="salary-receipts"
              title="Salary Receipts"
              description="Provider receipts and admin test credits are labelled separately."
              count={detail.salaryCredits.length}
            >
              {detail.salaryCredits.length === 0 ? (
                <DetailEmpty>No salary receipts recorded for this employee yet.</DetailEmpty>
              ) : (
                <Table>
                  <TableCaption className="sr-only">Salary receipts</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Confirmed</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Split</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.salaryCredits.map((credit) => (
                      <TableRow key={credit.id}>
                        <TableCell className="text-[13px] text-[#414141]">
                          {dateTimeLabel(credit.confirmedAt)}
                        </TableCell>
                        <TableCell className="text-[13px] font-medium">
                          {naira(credit.amountMinor)}
                        </TableCell>
                        <TableCell>
                          <AdminSourceBadge source={credit.source} />
                        </TableCell>
                        <TableCell>
                          <span
                            className="block max-w-56 truncate font-mono text-xs text-[#414141]"
                            title={credit.providerReference}
                          >
                            {shortReference(credit.providerReference, 28)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <AdminSplitStatus status={credit.executionStatus} emptyLabel="Not run" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </DetailPanel>

            <DetailPanel
              id="recent-transactions"
              title="Recent Transactions"
              count={detail.transactions.length}
            >
              {detail.transactions.length === 0 ? (
                <DetailEmpty>No transactions recorded yet.</DetailEmpty>
              ) : (
                <Table>
                  <TableCaption className="sr-only">Recent transactions</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Transaction</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.transactions.map((transaction) => {
                      const amountTone =
                        transaction.direction === "IN"
                          ? "text-[#0f7a1c]"
                          : transaction.direction === "OUT"
                            ? "text-[#a83423]"
                            : "text-primary";
                      return (
                        <TableRow key={transaction.id}>
                          <TableCell className="text-[13px] text-[#414141]">
                            {dateTimeLabel(transaction.createdAt)}
                          </TableCell>
                          <TableCell>
                            <p className="font-medium">{transaction.destination.label}</p>
                            <p className="max-w-64 truncate text-xs text-[#555653]">
                              {transaction.description}
                            </p>
                            <p
                              className="max-w-56 truncate font-mono text-[11px] text-[#555653]"
                              title={transaction.reference}
                            >
                              {transaction.reference}
                            </p>
                          </TableCell>
                          <TableCell className="text-[13px] text-[#414141]">
                            {humanise(transaction.type)}
                          </TableCell>
                          <TableCell>
                            <StatusPill status={transaction.status} />
                          </TableCell>
                          <TableCell className={cn("text-right text-[13px] font-medium", amountTone)}>
                            {signedNaira(transaction.amountMinor, transaction.direction)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </DetailPanel>
          </div>
        ) : null}

        {tab === "profile" ? (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-5">
              <DetailPanel title="Profile & Verification">
                <dl className="grid grid-cols-1 gap-x-6 gap-y-3.5 px-4 py-4 sm:grid-cols-2 sm:px-5">
                  <DetailRow label="First name">{user.firstName}</DetailRow>
                  <DetailRow label="Last name">{user.lastName}</DetailRow>
                  <DetailRow label="Email">
                    <span className="break-all">{user.email}</span>
                  </DetailRow>
                  <DetailRow label="Phone">{user.phone ?? "—"}</DetailRow>
                  <DetailRow label="Country">{user.country ?? "—"}</DetailRow>
                  <DetailRow label="Role">
                    <span className="capitalize">{user.role}</span>
                  </DetailRow>
                  <DetailRow label="Email verified">{user.emailVerified ? "Yes" : "No"}</DetailRow>
                  <DetailRow label="Expected payday">
                    {user.expectedSalaryDay ? `${ordinalDay(user.expectedSalaryDay)} of month` : "—"}
                  </DetailRow>
                  <DetailRow label="KYC status">
                    <AdminKycPill status={user.kycStatus} />
                  </DetailRow>
                  <DetailRow label="Next step">{humanise(eligibility.nextStep)}</DetailRow>
                  <DetailRow label="Identity verified">
                    {eligibility.identityVerified ? "Yes" : "No"}
                  </DetailRow>
                  <DetailRow label="Liveness verified">
                    {eligibility.livenessVerified ? "Yes" : "No"}
                  </DetailRow>
                  <DetailRow label="Profile complete">
                    {eligibility.profileComplete ? "Yes" : "No"}
                  </DetailRow>
                  <DetailRow label="Financial access">
                    <span
                      className={
                        eligibility.canUseFinancialFeatures
                          ? "text-[#0f7a1c]"
                          : "text-[#555653]"
                      }
                    >
                      {eligibility.canUseFinancialFeatures ? "Unlocked" : "Locked"}
                    </span>
                  </DetailRow>
                </dl>
              </DetailPanel>

              <DetailPanel title="Salary Account">
                {salaryAccount ? (
                  <dl className="divide-y divide-border px-4 text-sm sm:px-5">
                    <div className="flex items-center justify-between gap-4 py-3">
                      <dt className="text-[#555653]">Status</dt>
                      <dd>
                        <StatusPill status={salaryAccount.status.toUpperCase()} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-3">
                      <dt className="text-[#555653]">Account number</dt>
                      <dd className="font-mono">{salaryAccount.accountNumberMasked ?? "—"}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-3">
                      <dt className="text-[#555653]">Account name</dt>
                      <dd className="text-right font-medium">{salaryAccount.accountName ?? "—"}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-3">
                      <dt className="text-[#555653]">Bank</dt>
                      <dd className="text-right font-medium">{salaryAccount.bankName ?? "—"}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-3">
                      <dt className="text-[#555653]">Salary balance</dt>
                      <dd className="text-right font-semibold">
                        {naira(salaryAccount.balanceMinor)}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <DetailEmpty>No salary account provisioned yet.</DetailEmpty>
                )}
              </DetailPanel>
            </div>

            <div className="space-y-5">
              <DetailPanel title="Salary & Activity">
                <dl className="divide-y divide-border px-4 text-sm sm:px-5">
                  <div className="flex items-center justify-between gap-4 py-3">
                    <div>
                      <dt className="text-[#555653]">Total salary paid</dt>
                      <dd className="text-[11px] text-[#555653]">
                        Provider receipts only; admin test credits excluded
                      </dd>
                    </div>
                    <dd className="text-right font-semibold">{naira(user.totalPaidMinor)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[#555653]">Salary account balance</dt>
                    <dd className="text-right font-semibold">
                      {naira(salaryAccount?.balanceMinor ?? "0")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[#555653]">Active wallets</dt>
                    <dd className="text-right font-medium">{user.wallets}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[#555653]">Active beneficiaries</dt>
                    <dd className="text-right font-medium">{user.beneficiaries}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[#555653]">Active split rules</dt>
                    <dd className="text-right font-medium">{user.activeRules}</dd>
                  </div>
                </dl>
              </DetailPanel>

              <DetailPanel title="Admin test activity">
                <div className="flex flex-col gap-3 px-4 py-4 text-sm sm:px-5">
                  <div className="flex items-center gap-2">
                    <AdminSourceBadge source="admin_test" />
                    <span className="text-[13px] text-[#555653]">
                      Labelled separately from provider receipts
                    </span>
                  </div>
                  <p className="text-[13px] leading-relaxed text-[#555653]">
                    Admin test credits record a salary credit with source = admin_test and run the
                    live split planner. They are excluded from Total Salary Paid and never shown to
                    the customer as a live provider receipt.
                  </p>
                  <Link
                    href={tabHref("split")}
                    className="inline-flex min-h-11 w-fit items-center text-[13px] font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    Go to admin test pay-in
                  </Link>
                </div>
              </DetailPanel>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
