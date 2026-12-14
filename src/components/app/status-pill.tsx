import { cn } from "@/lib/utils";
import { humanise } from "@/lib/format";

type Tone = "success" | "pending" | "danger" | "neutral";

function toneFor(status: string): Tone {
  const value = status.toUpperCase();
  if (["SUCCESS", "SUCCESSFUL", "ACTIVE", "COMPLETED", "PAID", "SENT", "APPROVED"].includes(value)) {
    return "success";
  }
  if (["PENDING", "HELD", "SUBMITTED", "DRAFT", "PROCESSING", "AWAIT_REVIEW"].includes(value)) {
    return "pending";
  }
  if (["FAILED", "REVERSED", "REJECTED", "DECLINED", "PAUSED"].includes(value)) {
    return "danger";
  }
  return "neutral";
}

const TONE_CLASS: Record<Tone, string> = {
  success: "bg-[#e9f8ec] text-[#0f7a1c]",
  pending: "bg-[#fff4e8] text-[#9a5300]",
  danger: "bg-[#fdecea] text-[#a83423]",
  neutral: "bg-secondary text-[#5f5f5f]",
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const tone = toneFor(status);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        TONE_CLASS[tone],
        className,
      )}
    >
      {humanise(status)}
    </span>
  );
}
