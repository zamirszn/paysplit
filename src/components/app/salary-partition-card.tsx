import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { naira, percentLabel, ratioPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function SalaryPartitionCard({
  salaryReceivedMinor,
  walletAllocatedMinor,
  beneficiaryAllocatedMinor,
  remainderMinor,
  className,
}: {
  salaryReceivedMinor: string;
  walletAllocatedMinor: string;
  beneficiaryAllocatedMinor: string;
  remainderMinor: string;
  className?: string;
}) {
  const hasSalary = BigInt(salaryReceivedMinor) > 0n;
  const remainingPct = ratioPercent(remainderMinor, salaryReceivedMinor);
  const walletPct = Math.min(100, Math.max(0, ratioPercent(walletAllocatedMinor, salaryReceivedMinor)));
  const beneficiaryPct = Math.min(
    100 - walletPct,
    Math.max(0, ratioPercent(beneficiaryAllocatedMinor, salaryReceivedMinor)),
  );

  const radius = 74;
  const circumference = 2 * Math.PI * radius;
  const walletLength = (circumference * walletPct) / 100;
  const beneficiaryLength = (circumference * beneficiaryPct) / 100;

  return (
    <section
      aria-labelledby="salary-partition-heading"
      className={cn("rounded-2xl border border-border bg-white p-5", className)}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="salary-partition-heading" className="text-base font-medium text-[#171918]">
          Salary Partition
        </h2>
        <Link
          href="/rules"
          className={cn(
            "-my-2 inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-sm font-medium text-primary hover:underline",
            FOCUS_RING,
          )}
        >
          See rules
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>

      <div className="mt-3 rounded-2xl border border-[#ededed] p-4">
        <div className="flex justify-center">
          <div className="relative size-[220px]">
            <svg viewBox="0 0 210 210" className="size-full" aria-hidden>
              <circle cx="105" cy="105" r={radius} fill="none" stroke="#e4e4e4" strokeWidth="18" />
              <circle
                cx="105"
                cy="105"
                r="56"
                fill="none"
                stroke="#e7e7e7"
                strokeWidth="1"
                strokeDasharray="3 5"
              />
              {walletLength > 0 ? (
                <circle
                  cx="105"
                  cy="105"
                  r={radius}
                  fill="none"
                  stroke="#33a7f5"
                  strokeWidth="18"
                  strokeLinecap="round"
                  strokeDasharray={`${walletLength} ${circumference - walletLength}`}
                  transform="rotate(-90 105 105)"
                />
              ) : null}
              {beneficiaryLength > 0 ? (
                <circle
                  cx="105"
                  cy="105"
                  r={radius}
                  fill="none"
                  stroke="#171918"
                  strokeWidth="18"
                  strokeLinecap="round"
                  strokeDasharray={`${beneficiaryLength} ${circumference - beneficiaryLength}`}
                  strokeDashoffset={-walletLength}
                  transform="rotate(-90 105 105)"
                />
              ) : null}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
              <span className="text-[11px] leading-tight text-[#555653]">
                <span className="hidden sm:inline">Salary Remaining</span>
                <span className="sm:hidden">Spend Account Remainder</span>
              </span>
              <span className="mt-1 text-[22px] font-semibold leading-none tracking-[-0.03em] text-[#171918]">
                {naira(remainderMinor)}
              </span>
              {hasSalary ? (
                <span className="mt-1.5 text-[11px] font-medium leading-tight text-[#0f7a1c]">
                  <span className="hidden sm:inline">{percentLabel(remainingPct)} Left</span>
                  <span className="sm:hidden">{percentLabel(remainingPct)} Left for Living</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link
            href="/destinations"
            className={cn(
              "group flex min-h-11 items-center justify-between gap-2 rounded-xl px-1 py-1 hover:bg-surface",
              FOCUS_RING,
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden className="h-10 w-1 shrink-0 rounded-full bg-[#33a7f5]" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-[#171918]">
                  {naira(walletAllocatedMinor)}
                </span>
                <span className="block truncate text-xs text-[#555653]">Wallets</span>
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-[#5f5f5f]" aria-hidden />
          </Link>

          <Link
            href="/destinations?tab=beneficiaries"
            className={cn(
              "group flex min-h-11 items-center justify-between gap-2 rounded-xl px-1 py-1 hover:bg-surface",
              FOCUS_RING,
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden className="h-10 w-1 shrink-0 rounded-full bg-[#171918]" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-[#171918]">
                  {naira(beneficiaryAllocatedMinor)}
                </span>
                <span className="block truncate text-xs text-[#555653]">Beneficiaries</span>
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-[#5f5f5f]" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
