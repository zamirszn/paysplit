import { cn } from "@/lib/utils";

export function Logo({ className, tone = "brand" }: { className?: string; tone?: "brand" | "dark" | "light" }) {
  const fill =
    tone === "brand" ? "fill-[#33A7F5]" : tone === "dark" ? "fill-[#171918]" : "fill-white";
  const slash = tone === "light" ? "stroke-[#33A7F5]" : "stroke-white";
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        role="img"
        aria-label="PaySplit"
        className="shrink-0"
      >
        <circle cx="14" cy="14" r="13" className={fill} />
        <path d="M7.5 20.5 20.5 7.5" className={cn("stroke-[2.4]", slash)} strokeLinecap="round" />
      </svg>
      <span className="text-[20px] font-semibold tracking-[-0.02em]">PaySplit</span>
    </span>
  );
}
