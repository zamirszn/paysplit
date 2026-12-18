import Link from "next/link";
import { ArrowUp, ChevronRight } from "lucide-react";

import { naira, percentLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RunNowButton } from "@/components/features/run-now-button";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function MetricCard({
  id,
  title,
  href,
  linkLabel,
  className,
  children,
}: {
  id: string;
  title: string;
  href: string;
  linkLabel: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "flex min-h-[120px] flex-col justify-between rounded-2xl border border-[#dbeaf5] bg-[linear-gradient(180deg,#f8fcff_0%,#edf6fd_100%)] p-4 transition-shadow hover:shadow-[0_8px_24px_rgba(15,50,74,0.07)] sm:min-h-[156px] sm:p-5",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="text-sm font-medium text-[#323232]">
          {title}
        </h2>
        <Link
          href={href}
          aria-label={linkLabel}
          className={cn(
            "-mr-2 -mt-2 grid size-11 place-items-center rounded-full text-[#414141] transition-colors hover:bg-white/80",
            FOCUS_RING,
          )}
        >
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      {children}
    </section>
  );
}

export function DashboardStatCards({
  splitAllocatedMinor,
  splitCount,
  allocationPct,
  walletsTotalMinor,
  targetWalletCount,
  nextSplitDateLabel,
  fundAvailable,
  runNowAvailable,
  className,
}: {
  splitAllocatedMinor: string;
  splitCount: number;
  allocationPct: number;
  walletsTotalMinor: string;
  targetWalletCount: number;
  nextSplitDateLabel: string | null;
  fundAvailable: boolean;
  runNowAvailable: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid gap-3 sm:grid-cols-2 xl:grid-cols-3 xl:gap-4",
        className,
      )}
    >
      <MetricCard
        id="split-allocation-heading"
        title="Split Allocation"
        href="/rules"
        linkLabel="View split rules"
      >
        <div>
          <p className="mt-2 text-[30px] font-semibold leading-none tracking-[-0.03em] text-[#171918] sm:text-[32px]">
            {naira(splitAllocatedMinor)}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#555653]">
            <span>
              {splitCount} {splitCount === 1 ? "Split" : "Splits"} running
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-[#0f7a1c]">
              <ArrowUp className="size-3.5" aria-hidden />
              {percentLabel(allocationPct)} of Salary
            </span>
          </div>
        </div>
      </MetricCard>

      <MetricCard
        id="wallets-total-heading"
        title="Total in Wallets"
        href="/destinations"
        linkLabel="View wallets"
      >
        <div>
          <p className="mt-2 text-[30px] font-semibold leading-none tracking-[-0.03em] text-[#171918] sm:text-[32px]">
            {naira(walletsTotalMinor)}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#555653]">
            <span>Active wallets</span>
            <span className="font-medium text-[#323232]">
              {targetWalletCount} Target {targetWalletCount === 1 ? "wallet" : "wallets"}
            </span>
          </div>
        </div>
      </MetricCard>

      <MetricCard
        id="next-split-heading"
        title="Expected Next Split Run"
        href="/settings"
        linkLabel="Salary and payday settings"
      >
        <div>
          <p className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.03em] text-[#171918] sm:text-[30px]">
            {nextSplitDateLabel ? (
              nextSplitDateLabel
            ) : (
              <Link
                href="/settings"
                className={cn("rounded-md text-primary hover:underline", FOCUS_RING)}
              >
                Set payday
              </Link>
            )}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#555653]">
            <span className="inline-flex items-center gap-2">
              Fund Status:
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                  fundAvailable
                    ? "bg-[#e9f8ec] text-[#0f7a1c]"
                    : "bg-[#fdecea] text-[#a83423]",
                )}
              >
                {fundAvailable ? "Available" : "Unavailable"}
              </span>
            </span>
            {runNowAvailable ? (
              <span className="ml-auto [&_button]:min-h-11">
                <RunNowButton available />
              </span>
            ) : null}
          </div>
        </div>
      </MetricCard>
    </div>
  );
}
