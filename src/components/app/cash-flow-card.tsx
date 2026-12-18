"use client";

import Link from "next/link";
import { BarChart3, CalendarDays } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

export interface CashFlowSeriesItem {
  key: "wallets" | "beneficiaries" | "remaining";
  label: string;
  amountLabel: string;
  heightPct: number;
  dotClass: string;
}

const BAR_TONE: Record<CashFlowSeriesItem["key"], string> = {
  wallets: "bg-[#33a7f5] hover:bg-[#2986c4]",
  beneficiaries: "bg-[#171918] hover:bg-[#323232]",
  remaining: "bg-[#d7d7d7] hover:bg-[#c2c2c2]",
};

export function CashFlowCard({
  periodLabel,
  salaryLabel,
  splitCount,
  hasData,
  series,
  axisMaxLabel,
  className,
}: {
  periodLabel: string;
  salaryLabel: string;
  splitCount: number;
  hasData: boolean;
  series: CashFlowSeriesItem[];
  axisMaxLabel: string;
  className?: string;
}) {
  const [activeKey, setActiveKey] = useState<CashFlowSeriesItem["key"] | null>(null);

  return (
    <section
      aria-labelledby="cash-flow-heading"
      className={cn("rounded-2xl border border-border bg-white p-5", className)}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2 id="cash-flow-heading" className="text-base font-medium text-[#171918]">
            Salary Allocation &amp; Split Cash Flow
          </h2>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-[32px] font-semibold leading-none tracking-[-0.03em] text-[#171918]">
              {salaryLabel}
            </p>
            <p className="text-xs text-[#555653]">
              {periodLabel} · {splitCount} {splitCount === 1 ? "split" : "splits"} run
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ul className="flex items-center gap-4 text-xs text-[#555653]" aria-label="Chart legend">
            <li className="flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-[#33a7f5]" />
              Wallets
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-[#171918]" />
              Beneficiaries
            </li>
          </ul>
          <span className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-white px-3 text-xs font-medium text-[#323232]">
            <CalendarDays className="size-4 text-[#555653]" aria-hidden />
            {periodLabel}
          </span>
        </div>
      </div>

      {!hasData ? (
        <div className="mt-6 flex min-h-[240px] flex-col items-center justify-center rounded-xl bg-[#fbfbfb] p-6 text-center">
          <BarChart3 className="size-8 text-[#7c7c7c]" aria-hidden />
          <p className="mt-3 text-sm font-medium text-[#323232]">No Information Yet</p>
          <p className="mt-1 max-w-xs text-xs text-[#555653]">
            Your salary allocation chart will appear here once your first salary is credited.
          </p>
          <Link
            href="/rules"
            className="mt-2 inline-flex min-h-11 items-center rounded-md text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Review split rules
          </Link>
        </div>
      ) : (
        <figure className="mt-6">
          <div className="flex gap-3">
            <div
              aria-hidden
              className="flex h-[220px] w-12 shrink-0 flex-col justify-between text-right text-[10px] leading-none text-[#5f5f5f] sm:h-[240px]"
            >
              <span>{axisMaxLabel}</span>
              <span>₦0</span>
            </div>

            <div className="relative h-[220px] flex-1 border-b border-[#d7d7d7] sm:h-[240px]">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                {[25, 50, 75, 100].map((pct) => (
                  <div
                    key={pct}
                    className="absolute inset-x-0 border-t border-dashed border-[#ececec]"
                    style={{ bottom: `${pct}%` }}
                  />
                ))}
              </div>

              <div className="absolute inset-0 flex items-end justify-around gap-4 px-2 sm:gap-12">
                {series.map((item) => {
                  const height = Math.max(item.heightPct, 2);
                  const active = activeKey === item.key;
                  return (
                    <div
                      key={item.key}
                      className="relative flex h-full w-full max-w-[110px] items-end justify-center"
                    >
                      {active ? (
                        <div
                          className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-white px-3 py-2 text-xs shadow-lg"
                          style={{ bottom: `calc(${height}% + 10px)` }}
                        >
                          <span className="block text-[11px] text-[#555653]">{item.label}</span>
                          <span className="mt-0.5 flex items-center gap-1.5 font-medium text-[#171918]">
                            <span aria-hidden className={cn("size-2 rounded-full", item.dotClass)} />
                            {item.amountLabel}
                          </span>
                        </div>
                      ) : null}
                      <button
                        type="button"
                        aria-label={`${item.label}: ${item.amountLabel}`}
                        onMouseEnter={() => setActiveKey(item.key)}
                        onMouseLeave={() => setActiveKey((current) => (current === item.key ? null : current))}
                        onFocus={() => setActiveKey(item.key)}
                        onBlur={() => setActiveKey((current) => (current === item.key ? null : current))}
                        onClick={() =>
                          setActiveKey((current) => (current === item.key ? null : item.key))
                        }
                        className={cn(
                          "w-full rounded-t-lg transition-[height,background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          BAR_TONE[item.key],
                        )}
                        style={{ height: `${height}%` }}
                      >
                        <span className="sr-only">
                          {item.label}: {item.amountLabel}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="ml-[60px] mt-2 flex justify-around gap-4 px-2 text-xs sm:gap-12">
            {series.map((item) => (
              <span
                key={item.key}
                className="max-w-[110px] flex-1 text-center text-[#555653]"
              >
                {item.label}
              </span>
            ))}
          </div>

          <figcaption className="sr-only">
            Salary received in {periodLabel}: {salaryLabel}. Allocation across wallets,
            beneficiaries and the salary account remainder.
          </figcaption>
        </figure>
      )}
    </section>
  );
}
