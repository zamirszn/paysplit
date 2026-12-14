import { cn } from "@/lib/utils";

export function ProgressBar({
  value,
  tone = "dark",
  label,
  className,
}: {
  /** 0–100, clamped for display only. */
  value: number | null;
  tone?: "dark" | "brand";
  label?: string;
  className?: string;
}) {
  const clamped = value === null ? 0 : Math.min(Math.max(value, 0), 100);
  return (
    <div className={className}>
      {label ? (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">{label}</span>
          <span className="font-medium">{value === null ? "—" : `${Math.round(clamped)}%`}</span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value === null ? undefined : Math.round(clamped)}
        aria-label={label ?? "Progress"}
        className="h-2 w-full overflow-hidden rounded-full bg-[#ebebeb]"
      >
        <div
          className={cn(
            "h-full rounded-full",
            tone === "brand" ? "bg-primary" : "bg-[#323232]",
          )}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
