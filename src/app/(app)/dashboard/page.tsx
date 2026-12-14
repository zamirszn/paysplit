export const instant = false;

import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Plus,
  Wallet,
} from "lucide-react";

import { compare, formatMinor, money, subtract } from "@/core/money";
import { getDashboardService, type DashboardView } from "@/server/services/dashboard";
import { requirePageUser } from "@/server/auth/page-session";
import {
  dateLabel,
  dateTimeLabel,
  naira,
  percentLabel,
  ratioPercent,
  signedNaira,
  todayLabel,
} from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import { EmptyState } from "@/components/app/empty-state";
import { RunNowButton } from "@/components/features/run-now-button";
import { SalaryAccountCard } from "@/components/features/salary-account-card";
import { WalletMiniRow } from "@/components/app/wallet-card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";


const PROMPT_LINK: Record<string, { href: string; cta: string }> = {
  VERIFY_EMAIL: { href: "/verify-email", cta: "Verify email" },
  COMPLETE_PROFILE: { href: "/onboarding", cta: "Complete profile" },
  VERIFY_IDENTITY: { href: "/onboarding", cta: "Verify identity" },
  COMPLETE_LIVENESS: { href: "/onboarding", cta: "Finish liveness" },
  AWAIT_REVIEW: { href: "/onboarding", cta: "View status" },
  RESTART_VERIFICATION: { href: "/onboarding", cta: "Try again" },
  CONTACT_SUPPORT: { href: "/settings", cta: "Contact support" },
  PROVISION_SALARY_ACCOUNT: { href: "/settings", cta: "Create account" },
  KYC_REQUIRED: { href: "/onboarding", cta: "Verify identity" },
  ADD_SPLIT_RULE: { href: "/rules/new", cta: "Add a rule" },
};

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Africa/Lagos",
    }).format(new Date()),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function AllocationBar({
  walletMinor,
  beneficiaryMinor,
  remainderMinor,
  totalMinor,
}: {
  walletMinor: string;
  beneficiaryMinor: string;
  remainderMinor: string;
  totalMinor: string;
}) {
  const segments = [
    { key: "wallets", label: "Wallets", value: walletMinor, className: "bg-primary" },
    {
      key: "beneficiaries",
      label: "Beneficiaries",
      value: beneficiaryMinor,
      className: "bg-[#171918]",
    },
    {
      key: "remainder",
      label: "Remaining in salary",
      value: remainderMinor,
      className: "bg-[#d7d7d7]",
    },
  ];

  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#ebebeb]" role="img" aria-label="Salary allocation breakdown">
        {segments.map((segment) => {
          const width = ratioPercent(segment.value, totalMinor);
          if (width <= 0) return null;
          return (
            <span
              key={segment.key}
              className={segment.className}
              style={{ width: `${width}%` }}
            />
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs">
        {segments.map((segment) => (
          <li key={segment.key} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${segment.className}`} aria-hidden />
            <span className="text-muted-foreground">{segment.label}</span>
            <span className="font-medium">{naira(segment.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PartitionDonut({ allocated, salary }: { allocated: string; salary: string }) {
  const allocatedPct = ratioPercent(allocated, salary);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const allocatedLength = (circumference * allocatedPct) / 100;

  return (
    <div className="flex flex-col items-center">
      <svg width="160" height="160" viewBox="0 0 160 160" role="img" aria-label={`${percentLabel(allocatedPct)} of salary allocated`}>
        <circle cx="80" cy="80" r={radius} fill="none" stroke="#ebebeb" strokeWidth="16" />
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="#33a7f5"
          strokeWidth="16"
          strokeDasharray={`${circumference - allocatedLength} ${allocatedLength}`}
          strokeLinecap="round"
          transform="rotate(-90 80 80)"
        />
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="#171918"
          strokeWidth="16"
          strokeDasharray={`${allocatedLength} ${circumference - allocatedLength}`}
          strokeLinecap="round"
          transform={`rotate(${-90 + (360 * (circumference - allocatedLength)) / circumference} 80 80)`}
          opacity="0.9"
        />
        <text x="80" y="74" textAnchor="middle" className="fill-[#171918]" style={{ fontSize: 16, fontWeight: 600 }}>
          {percentLabel(allocatedPct)}
        </text>
        <text x="80" y="94" textAnchor="middle" className="fill-[#555653]" style={{ fontSize: 11 }}>
          allocated
        </text>
      </svg>
    </div>
  );
}

export default async function DashboardPage() {
  const user = await requirePageUser("/dashboard");
  const dashboard: DashboardView = await getDashboardService().get(user.id);

  const { periodActivity, balances, salaryAccount, setup, nextDates } = dashboard;
  const allocationPct = ratioPercent(periodActivity.allocatedMinor, periodActivity.salaryReceivedMinor);
  const latestPrompt = setup.prompts[0];
  const salaryRemainder = compare(
    money(BigInt(periodActivity.allocatedMinor)),
    money(BigInt(periodActivity.salaryReceivedMinor)),
  ) > 0
    ? 0n
    : subtract(
        money(BigInt(periodActivity.salaryReceivedMinor)),
        money(BigInt(periodActivity.allocatedMinor)),
      ).minor;
  const remainderMinor = salaryRemainder > 0n ? salaryRemainder.toString() : "0";
  const remainderLabel = formatMinor(salaryRemainder > 0n ? salaryRemainder : 0n);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        action={
          <>
            <Button variant="outline" asChild>
              <Link href="/transactions">
                Export <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            </Button>
            <Button asChild>
              <Link href="/destinations/wallets/new">
                <Plus className="size-4" aria-hidden /> Create wallet
              </Link>
            </Button>
          </>
        }
      />

      <section className="relative overflow-hidden rounded-2xl bg-[linear-gradient(105deg,#0f324a_0%,#171918_72%)] px-6 py-8 text-white sm:px-8">
        <div className="grid gap-6 md:grid-cols-[1fr_320px] md:items-center">
          <div>
            <p className="text-2xl font-medium tracking-[-0.02em] sm:text-3xl">
              {greeting()}, {dashboard.profile.firstName || "there"}!
            </p>
            <p className="mt-1 text-sm text-white/70">{todayLabel()}</p>
          </div>

          <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-medium">
                <Bell className="size-3.5" aria-hidden /> Notification
              </span>
              <Link href="/notifications" className="flex items-center gap-0.5 text-xs text-[#85caf9] hover:underline">
                View <ChevronRight className="size-3" aria-hidden />
              </Link>
            </div>
            {latestPrompt ? (
              <>
                <p className="mt-2 text-sm text-white/90">{latestPrompt.message}</p>
                <Link
                  href={PROMPT_LINK[latestPrompt.code]?.href ?? "/onboarding"}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#85caf9] hover:underline"
                >
                  {PROMPT_LINK[latestPrompt.code]?.cta ?? "Continue"}
                  <ArrowRight className="size-3" aria-hidden />
                </Link>
              </>
            ) : (
              <p className="mt-2 text-sm text-white/90">
                You&apos;re all set. Your next salary will be split automatically.
              </p>
            )}
          </div>
        </div>
      </section>

      {setup.prompts.length > 0 ? (
        <section aria-label="Setup checklist" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {setup.prompts.slice(0, 4).map((prompt) => {
            const link = PROMPT_LINK[prompt.code];
            return (
              <div key={prompt.code} className="rounded-xl border border-border bg-white p-4">
                <p className="text-sm font-medium">{prompt.message}</p>
                {link ? (
                  <Link href={link.href} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                    {link.cta} <ArrowRight className="size-3" aria-hidden />
                  </Link>
                ) : null}
              </div>
            );
          })}
        </section>
      ) : null}

      <section id="salary-account" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SalaryAccountCard
          initial={{
            account: salaryAccount,
            balanceMinor: balances.salaryMinor,
            currency: "NGN",
          }}
          canProvision={setup.kycStatus === "APPROVED" && !salaryAccount}
        />

        <div className="rounded-2xl border border-border bg-[#ebf6fe] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Split Allocation</h2>
            <Link href="/rules" aria-label="View split rules">
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{naira(periodActivity.allocatedMinor)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {periodActivity.splitCount} {periodActivity.splitCount === 1 ? "split" : "splits"} this month ·{" "}
            <span className="font-medium text-[#0f7a1c]">{percentLabel(allocationPct)} of salary</span>
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-[#f3ebff] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Total in Wallets</h2>
            <Link href="/destinations" aria-label="View wallets">
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{naira(balances.walletsTotalMinor)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {dashboard.wallets.length} active {dashboard.wallets.length === 1 ? "wallet" : "wallets"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-[#fff0ea] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Expected Next Split Run</h2>
            <RunNowButton available={dashboard.runNow.available} />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
            {nextDates.splitDate ? dateLabel(nextDates.splitDate) : "Set payday"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {nextDates.splitDate
              ? "We run the split when your salary arrives."
              : "Add your expected salary day in settings."}
          </p>
          {!dashboard.runNow.available && dashboard.runNow.reason === "READY" ? null : null}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-medium">Salary Allocation &amp; Split</h2>
                <p className="text-xs text-muted-foreground">{dashboard.period.label}</p>
              </div>
              <p className="text-sm font-medium">{naira(periodActivity.salaryReceivedMinor)} received</p>
            </div>
            <div className="mt-5">
              <AllocationBar
                walletMinor={periodActivity.walletAllocatedMinor}
                beneficiaryMinor={periodActivity.beneficiaryAllocatedMinor}
                remainderMinor={remainderMinor}
                totalMinor={periodActivity.salaryReceivedMinor}
              />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {remainderLabel} of this month&apos;s salary stays available in your salary account.
            </p>
          </section>

          <section className="rounded-2xl border border-border bg-white">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h2 className="text-sm font-medium">Recent Activity &amp; Splits</h2>
              <Link href="/transactions" className="text-sm font-medium text-primary hover:underline">
                View full ledger
              </Link>
            </div>
            {dashboard.recentTransactions.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Wallet}
                  title="No transactions yet"
                  description="Your salary splits and transfers will appear here once your first salary arrives."
                  action={
                    <Button asChild size="sm">
                      <Link href="/destinations">Set up destinations</Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Destination</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dashboard.recentTransactions.map((transaction) => (
                    <TableRow key={transaction.id}>
                      <TableCell>
                        <Link href={`/transactions/${transaction.id}`} className="font-medium hover:underline">
                          {transaction.destination.label}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{transaction.description}</TableCell>
                      <TableCell className="text-muted-foreground">{dateLabel(transaction.createdAt)}</TableCell>
                      <TableCell><StatusPill status={transaction.status} /></TableCell>
                      <TableCell
                        className={`text-right font-medium ${
                          transaction.direction === "IN"
                            ? "text-[#0f7a1c]"
                            : transaction.direction === "OUT"
                              ? "text-destructive"
                              : "text-primary"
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

        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Salary Partition</h2>
              <Link href="/rules" className="text-sm font-medium text-primary hover:underline">
                See rules
              </Link>
            </div>
            <div className="mt-4">
              <PartitionDonut
                allocated={periodActivity.allocatedMinor}
                salary={periodActivity.salaryReceivedMinor}
              />
            </div>
            <div className="mt-4 grid grid-cols-2 divide-x divide-border text-center">
              <div>
                <p className="text-lg font-semibold">{naira(periodActivity.walletAllocatedMinor)}</p>
                <p className="text-xs text-muted-foreground">Wallets</p>
              </div>
              <div>
                <p className="text-lg font-semibold">{naira(periodActivity.beneficiaryAllocatedMinor)}</p>
                <p className="text-xs text-muted-foreground">Beneficiaries</p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Wallets</h2>
              <Link href="/destinations" aria-label="All wallets">
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            </div>
            {dashboard.wallets.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                No wallets yet.{" "}
                <Link href="/destinations/wallets/new" className="font-medium text-primary hover:underline">
                  Create one
                </Link>
                .
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {dashboard.wallets.slice(0, 4).map((wallet) => (
                  <WalletMiniRow key={wallet.id} wallet={wallet} />
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Recent splits</h2>
              <Link href="/splits" className="text-xs font-medium text-primary hover:underline">
                View all
              </Link>
            </div>
            {dashboard.recentSplits.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No splits run yet.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {dashboard.recentSplits.slice(0, 3).map((execution) => (
                  <li key={execution.id} className="text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/splits/${execution.id}`} className="font-medium hover:underline">
                        {dateTimeLabel(execution.startedAt)}
                      </Link>
                      <StatusPill status={execution.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {naira(execution.allocatedMinor)} allocated · {naira(execution.remainderMinor)} left
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
