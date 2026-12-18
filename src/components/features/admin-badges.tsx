import { cn } from "@/lib/utils";
import { StatusPill } from "@/components/app/status-pill";
import {
  KYC_TONE_CLASS,
  kycSummary,
  splitStatusForPill,
} from "@/components/features/admin-display";

/**
 * ADR-018: admin test credits are never presented as provider receipts.
 * Every admin surface that shows a salary credit uses this badge.
 */
export function AdminSourceBadge({
  source,
  className,
}: {
  source: string;
  className?: string;
}) {
  const isTest = source === "admin_test";
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium",
        isTest ? "bg-[#fff4e8] text-[#9a5300]" : "bg-[#e9f8ec] text-[#0f7a1c]",
        className,
      )}
    >
      {isTest ? "Admin test credit" : "Provider receipt"}
    </span>
  );
}

export function AdminKycPill({
  status,
  className,
}: {
  status: string | null | undefined;
  className?: string;
}) {
  const summary = kycSummary(status);
  const toneClass =
    summary.tone === "verified"
      ? "bg-[#e9f8ec] text-[#0f7a1c]"
      : summary.tone === "pending"
        ? "bg-[#fff4e8] text-[#9a5300]"
        : summary.tone === "danger"
          ? "bg-[#fdecea] text-[#a83423]"
          : "bg-secondary text-[#555653]";
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
        toneClass,
        className,
      )}
    >
      {summary.label}
    </span>
  );
}

export function AdminKycLabel({
  status,
  showDetail = true,
  className,
}: {
  status: string | null | undefined;
  showDetail?: boolean;
  className?: string;
}) {
  const summary = kycSummary(status);
  return (
    <span className={cn("flex flex-col gap-0.5", className)}>
      <span className={cn("text-[13px] font-medium", KYC_TONE_CLASS[summary.tone])}>
        {summary.label}
      </span>
      {showDetail ? (
        <span className="text-[11px] leading-tight text-[#555653]">{summary.detail}</span>
      ) : null}
    </span>
  );
}

export function AdminSplitStatus({
  status,
  emptyLabel = "Not run",
  className,
}: {
  status: string | null | undefined;
  emptyLabel?: string;
  className?: string;
}) {
  const display = splitStatusForPill(status);
  if (!display) {
    return <span className={cn("text-[13px] text-[#555653]", className)}>{emptyLabel}</span>;
  }
  return <StatusPill status={display} className={className} />;
}
