export const instant = false;

import Link from "next/link";
import { ChevronRight, Wallet } from "lucide-react";

import { compare, money, subtract } from "@/core/money";
import { getDashboardService, type DashboardView } from "@/server/services/dashboard";
import { requirePageUser } from "@/server/auth/page-session";
import {
  dateLabel,
  dateTimeLabel,
  naira,
  ratioPercent,
  signedNaira,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { DashboardHero } from "@/components/app/dashboard-hero";
import { SalaryBalanceCard } from "@/components/app/salary-balance-card";
import { DashboardStatCards } from "@/components/app/dashboard-stat-cards";
import { SetupChecklist, PROMPT_LINK } from "@/components/app/setup-checklist";
import { CashFlowCard, type CashFlowSeriesItem } from "@/components/app/cash-flow-card";
import { SalaryPartitionCard } from "@/components/app/salary-partition-card";
import { RecentActivityTable, type ActivityRow } from "@/components/app/recent-activity";
import type { HeroNotification } from "@/components/app/dashboard-notifications";
import { StatusPill } from "@/components/app/status-pill";
import { WalletMiniRow } from "@/components/app/wallet-card";
import type { WalletView } from "@/server/services/wallets";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function buildSlides(dashboard: DashboardView): HeroNotification[] {
  const slides: HeroNotification[] = [];

  for (const prompt of dashboard.setup.prompts.slice(0, 2)) {
    const link = PROMPT_LINK[prompt.code];
    slides.push({
      id: prompt.code,
      message: prompt.message,
      ...(link ? { href: link.href, cta: link.cta } : {}),
    });
  }

  const { pending, failed, uncertain } = dashboard.transfers;
  if (pending > 0 || failed > 0 || uncertain > 0) {
    const parts: string[] = [];
    if (pending > 0) parts.push(`${pending} pending`);
    if (failed > 0) parts.push(`${failed} failed`);
    if (uncertain > 0) parts.push(`${uncertain} awaiting confirmation`);
    slides.push({
      id: "transfers",
      message: `Transfer status: ${parts.join(", ")}. We reconcile uncertain transfers before retrying.`,
      href: "/transactions",
      cta: "View transactions",
    });
  }

  const latestSplit = dashboard.recentSplits[0];
  if (latestSplit) {
    slides.push({
      id: `split-${latestSplit.id}`,
      message: `Your ${dateLabel(latestSplit.startedAt)} split allocated ${naira(latestSplit.allocatedMinor)} and left ${naira(latestSplit.remainderMinor)} in your salary account.`,
      href: `/splits/${latestSplit.id}`,
      cta: "View split",
    });
  }

  if (slides.length === 0) {
    slides.push({
      id: "all-set",
      message: "You're all set. Your next salary will be split automatically.",
      href: "/rules",
      cta: "Review split rules",
    });
  }

  return slides;
}

function buildActivityRows(dashboard: DashboardView, wallets: WalletView[]): ActivityRow[] {
  const walletCategories = new Map(wallets.map((wallet) => [wallet.id, wallet.category]));

  return dashboard.recentTransactions.map((transaction) => {
    const group: ActivityRow["group"] =
      transaction.walletId ||
      transaction.type === "WALLET_ALLOCATION" ||
      transaction.type === "WALLET_TO_SALARY"
        ? "wallets"
        : transaction.beneficiaryId || transaction.type === "BENEFICIARY_TRANSFER"
          ? "beneficiaries"
          : "other";

    const category =
      transaction.walletId && walletCategories.get(transaction.walletId)
        ? walletCategories.get(transaction.walletId)!
        : transaction.type;

    return {
      id: transaction.id,
      destinationLabel: transaction.destination.label,
      description: transaction.description,
      category,
      dateLabel: dateLabel(transaction.createdAt),
      status: transaction.status,
      amountLabel: signedNaira(transaction.amountMinor, transaction.direction),
      direction: transaction.direction,
      group,
      reference: transaction.reference,
    };
  });
}

function WalletsPanel({ wallets }: { wallets: WalletView[] }) {
  return (
    <section
      aria-labelledby="wallets-heading"
      className="rounded-2xl border border-border bg-white p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="wallets-heading" className="text-base font-medium text-[#171918]">
          Wallets
        </h2>
        <Link
          href="/destinations"
          aria-label="View all wallets"
          className={cn(
            "-my-2 -mr-2 grid size-11 place-items-center rounded-full text-[#414141] hover:bg-surface",
            FOCUS_RING,
          )}
        >
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>

      {wallets.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-border bg-[#fbfbfb] p-5 text-center">
          <Wallet className="mx-auto size-6 text-[#5f5f5f]" aria-hidden />
          <p className="mt-2 text-sm font-medium text-[#171918]">No wallet yet</p>
          <p className="mt-1 text-xs text-[#555653]">You have no wallet to display yet.</p>
          <Link
            href="/destinations/wallets/new"
            className={cn(
              "mt-1 inline-flex min-h-11 items-center rounded-md px-1 text-sm font-medium text-primary hover:underline",
              FOCUS_RING,
            )}
          >
            Create a wallet
          </Link>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {wallets.slice(0, 4).map((wallet) => (
            <li key={wallet.id}>
              <WalletMiniRow wallet={wallet} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function DashboardPage() {
  const user = await requirePageUser("/dashboard");
  const dashboard: DashboardView = await getDashboardService().get(user.id);

  const {
    periodActivity,
    balances,
    salaryAccount,
    setup,
    nextDates,
    wallets,
    recentSplits,
    runNow,
    period,
  } = dashboard;

  const salaryMoney = money(BigInt(periodActivity.salaryReceivedMinor));
  const allocatedMoney = money(BigInt(periodActivity.allocatedMinor));
  const remainderMoney =
    compare(allocatedMoney, salaryMoney) > 0 ? money(0n) : subtract(salaryMoney, allocatedMoney);
  const remainderMinor = remainderMoney.minor.toString();

  const allocationPct = ratioPercent(
    periodActivity.allocatedMinor,
    periodActivity.salaryReceivedMinor,
  );

  const walletAllocated = money(BigInt(periodActivity.walletAllocatedMinor));
  const beneficiaryAllocated = money(BigInt(periodActivity.beneficiaryAllocatedMinor));
  const maxMoney = [walletAllocated, beneficiaryAllocated, remainderMoney].reduce(
    (max, value) => (compare(value, max) > 0 ? value : max),
    money(0n),
  );
  const hasChartData = compare(maxMoney, money(0n)) > 0;
  const heightPct = (value: { minor: bigint }) =>
    maxMoney.minor > 0n ? ratioPercent(value.minor, maxMoney.minor) : 0;

  const chartSeries: CashFlowSeriesItem[] = [
    {
      key: "wallets",
      label: "Wallets",
      amountLabel: naira(walletAllocated.minor.toString()),
      heightPct: heightPct(walletAllocated),
      dotClass: "bg-[#33a7f5]",
    },
    {
      key: "beneficiaries",
      label: "Beneficiaries",
      amountLabel: naira(beneficiaryAllocated.minor.toString()),
      heightPct: heightPct(beneficiaryAllocated),
      dotClass: "bg-[#171918]",
    },
    {
      key: "remaining",
      label: "Remaining in salary",
      amountLabel: naira(remainderMinor),
      heightPct: heightPct(remainderMoney),
      dotClass: "bg-[#d7d7d7]",
    },
  ];

  const targetWalletCount = wallets.filter(
    (wallet) => wallet.targetMinor !== null && BigInt(wallet.targetMinor) > 0n,
  ).length;

  const activityRows = buildActivityRows(dashboard, wallets);
  const slides = buildSlides(dashboard);
  const exportHref = `/api/statements?from=${period.fromDate}&to=${period.toDate}&format=csv`;

  return (
    <div data-full-bleed className="pb-28 md:pb-0">
      <h1 className="sr-only">Dashboard</h1>

      <DashboardHero
        firstName={dashboard.profile.firstName}
        slides={slides}
        exportHref={exportHref}
      />

      <div className="relative z-10 mx-auto -mt-10 w-full max-w-[1400px] rounded-t-[28px] bg-[#fbfbfb] px-4 pb-6 pt-5 sm:px-6 md:-mt-6 md:pt-10 lg:px-8">
        <div className="flex flex-col gap-4">
          <SetupChecklist setup={setup} className="order-2 md:order-1" />

          <section
            aria-label="Account overview"
            className="order-1 grid gap-3 sm:grid-cols-2 md:order-2 xl:grid-cols-4 xl:gap-4"
          >
            <SalaryBalanceCard
              balanceMinor={balances.salaryMinor}
              account={
                salaryAccount
                  ? {
                      status: salaryAccount.status,
                      accountNumber: salaryAccount.accountNumber,
                      accountName: salaryAccount.accountName,
                      bankName: salaryAccount.bankName,
                    }
                  : null
              }
              canProvision={setup.kycStatus === "APPROVED" && !salaryAccount}
              className="sm:col-span-2 xl:col-span-1"
            />

            <DashboardStatCards
              splitAllocatedMinor={periodActivity.allocatedMinor}
              splitCount={periodActivity.splitCount}
              allocationPct={allocationPct}
              walletsTotalMinor={balances.walletsTotalMinor}
              targetWalletCount={targetWalletCount}
              nextSplitDateLabel={nextDates.splitDate ? dateLabel(nextDates.splitDate) : null}
              fundAvailable={runNow.available}
              runNowAvailable={runNow.available}
              className="sm:col-span-2 xl:col-span-3"
            />
          </section>

          <div className="order-3 flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)] xl:items-start xl:gap-4">
            <div className="contents xl:block xl:space-y-4">
              <div className="order-2 xl:order-none">
                <CashFlowCard
                  periodLabel={period.label}
                  salaryLabel={naira(periodActivity.salaryReceivedMinor)}
                  splitCount={periodActivity.splitCount}
                  hasData={hasChartData}
                  series={chartSeries}
                  axisMaxLabel={naira(maxMoney.minor.toString())}
                />
              </div>
              <div className="order-3 xl:order-none">
                <RecentActivityTable rows={activityRows} />
              </div>
            </div>

            <div className="contents xl:block xl:space-y-4">
              <div className="order-1 xl:order-none">
                <SalaryPartitionCard
                  salaryReceivedMinor={periodActivity.salaryReceivedMinor}
                  walletAllocatedMinor={periodActivity.walletAllocatedMinor}
                  beneficiaryAllocatedMinor={periodActivity.beneficiaryAllocatedMinor}
                  remainderMinor={remainderMinor}
                />
              </div>

              <div className="order-4 xl:order-none">
                <WalletsPanel wallets={wallets} />
              </div>

              <div className="order-5 xl:order-none">
                <section
                  aria-labelledby="recent-splits-heading"
                  className="rounded-2xl border border-border bg-white p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="recent-splits-heading"
                      className="text-base font-medium text-[#171918]"
                    >
                      Recent Splits
                    </h2>
                    <Link
                      href="/splits"
                      className={cn(
                        "-my-2 inline-flex min-h-11 items-center rounded-md px-1 text-sm font-medium text-primary hover:underline",
                        FOCUS_RING,
                      )}
                    >
                      View all
                    </Link>
                  </div>
                  {recentSplits.length === 0 ? (
                    <p className="mt-2 text-sm text-[#555653]">
                      No splits run yet. Splits appear here when your salary arrives or you run
                      one manually.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-border">
                      {recentSplits.slice(0, 3).map((execution) => (
                        <li key={execution.id} className="py-3 first:pt-1 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              href={`/splits/${execution.id}`}
                              className={cn(
                                "inline-flex min-h-11 items-center rounded-md text-sm font-medium hover:underline",
                                FOCUS_RING,
                              )}
                            >
                              {dateTimeLabel(execution.startedAt)}
                            </Link>
                            <StatusPill status={execution.status} />
                          </div>
                          <p className="text-xs text-[#555653]">
                            {naira(execution.allocatedMinor)} allocated ·{" "}
                            {naira(execution.remainderMinor)} left
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
