import { naira, ratioPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Destination segment palette from the Figma allocation bars. */
export const ALLOCATION_PALETTE = [
  "#33a7f5",
  "#2ed3d3",
  "#171918",
  "#1f6493",
  "#2986c4",
  "#5cb9f7",
  "#8a38f5",
  "#ff9538",
] as const;

export interface AllocationSegment {
  key: string;
  label: string;
  valueMinor: string;
  color: string;
}

export function SegmentedAllocationBar({
  segments,
  totalMinor,
  ariaLabel,
  className,
}: {
  segments: AllocationSegment[];
  totalMinor: string;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      className={cn("flex h-6 w-full overflow-hidden rounded-full bg-[#d7d7d7]", className)}
      role="img"
      aria-label={ariaLabel}
    >
      {segments.map((segment) => {
        const width = ratioPercent(segment.valueMinor, totalMinor);
        if (width <= 0) return null;
        return (
          <span
            key={segment.key}
            className="h-full"
            style={{
              width: `${width}%`,
              backgroundColor: segment.color,
              backgroundImage:
                "repeating-linear-gradient(135deg, rgba(255,255,255,0.16) 0px, rgba(255,255,255,0.16) 2px, transparent 2px, transparent 8px)",
            }}
          />
        );
      })}
    </div>
  );
}

export function RuleSummaryCard({
  baselineMinor,
  allocatedMinor,
  remainderMinor,
  legend,
  periodLabel,
}: {
  baselineMinor: string;
  allocatedMinor: string;
  remainderMinor: string;
  legend: AllocationSegment[];
  periodLabel: string;
}) {
  const progress = ratioPercent(allocatedMinor, baselineMinor);
  const progressRounded = Math.round(progress);
  const segments: AllocationSegment[] = [
    ...legend,
    {
      key: "spend-balance",
      label: "Spend Balance",
      valueMinor: remainderMinor,
      color: "#d7d7d7",
    },
  ];

  const legendItems = (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#323232]">
      {segments.map((segment) => (
        <li key={segment.key} className="flex items-center gap-2">
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: segment.color }}
            aria-hidden
          />
          <span>{segment.label}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <section
      className="rounded-2xl border border-[#cfe8fb] bg-[#ebf6fe] p-5 sm:p-7"
      aria-labelledby="allocation-summary-heading"
    >
      <h2 id="allocation-summary-heading" className="sr-only">
        Salary allocation summary
      </h2>

      {/* Mobile layout (390px frames): progress first, then 2x2 metric cards. */}
      <div className="sm:hidden">
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <span className="text-[#555653]">Allocation Progress</span>
          <span className="font-semibold tabular-nums text-foreground">
            {progressRounded}% of Salary
          </span>
        </div>
        <SegmentedAllocationBar
          segments={segments}
          totalMinor={baselineMinor}
          ariaLabel={`Allocation progress ${progressRounded}% of salary`}
          className="mt-2"
        />
        <div className="mt-3">{legendItems}</div>
        {baselineMinor === "0" ? (
          <p className="mt-3 text-xs text-[#555653]">
            No confirmed salary in {periodLabel} yet.
          </p>
        ) : null}
        <dl className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white/80 p-3.5">
            <dt className="text-[11px] font-medium text-[#555653]">Monthly Salary Baseline</dt>
            <dd className="mt-1.5 text-xl font-semibold tabular-nums">{naira(baselineMinor)}</dd>
          </div>
          <div className="rounded-xl bg-white/80 p-3.5">
            <dt className="text-[11px] font-medium text-[#555653]">Spend Account Remainder</dt>
            <dd className="mt-1.5 text-xl font-semibold tabular-nums text-[#0f7a1c]">
              {naira(remainderMinor)}
            </dd>
          </div>
          <div className="rounded-xl bg-white/80 p-3.5">
            <dt className="text-[11px] font-medium text-[#555653]">Total Allocated</dt>
            <dd className="mt-1.5 text-xl font-semibold tabular-nums">{naira(allocatedMinor)}</dd>
          </div>
          <div className="rounded-xl bg-white/80 p-3.5">
            <dt className="text-[11px] font-medium text-[#555653]">Total Unallocated</dt>
            <dd className="mt-1.5 text-xl font-semibold tabular-nums">{naira(remainderMinor)}</dd>
          </div>
        </dl>
      </div>

      {/* Desktop layout matching split-rules.png. */}
      <div className="hidden sm:block">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[#555653]">Monthly Salary Baseline</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.03em] tabular-nums sm:text-[32px]">
              {naira(baselineMinor)}
            </p>
            {baselineMinor === "0" ? (
              <p className="mt-1 text-xs text-[#555653]">
                No confirmed salary in {periodLabel} yet.
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-8 sm:gap-12">
            <div>
              <p className="text-xs font-medium text-[#555653]">Total Allocated</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{naira(allocatedMinor)}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#555653]">Spend Account Remainder</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-[#0f7a1c]">
                {naira(remainderMinor)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <p className="text-[#555653]">
              Allocation Progress:{" "}
              <span className="font-semibold tabular-nums text-foreground">
                {progressRounded}% of Salary
              </span>
            </p>
            <p className="tabular-nums text-[#555653]">{naira(remainderMinor)} unallocated</p>
          </div>
          <SegmentedAllocationBar
            segments={segments}
            totalMinor={baselineMinor}
            ariaLabel={`Allocation progress ${progressRounded}% of salary`}
          />
          <div className="mt-4">{legendItems}</div>
        </div>
      </div>
    </section>
  );
}
