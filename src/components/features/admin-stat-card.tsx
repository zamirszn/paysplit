import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

const CARD_BASE =
  "flex min-h-[168px] w-full flex-col justify-between rounded-2xl border border-[#dcecf7] bg-gradient-to-b from-[#e8f4fe] to-[#fbfdff] p-5 text-left shadow-[0_1px_2px_rgba(0,0,0,.03)]";

export function AdminStatCard({
  label,
  value,
  hint,
  href,
  linkLabel,
  className,
}: {
  label: string;
  value: string;
  hint: string;
  href?: string;
  linkLabel?: string;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[15px] font-medium text-foreground">{label}</p>
        {href ? (
          <ChevronRight className="mt-0.5 size-4 shrink-0 text-[#5f5f5f]" aria-hidden />
        ) : null}
      </div>
      <p className="mt-4 break-words text-[30px] font-semibold leading-none tracking-[-0.03em] text-foreground sm:text-[32px]">
        {value}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[#555653]">{hint}</p>
        {linkLabel ? (
          <span className="text-[13px] font-medium text-primary underline underline-offset-2 group-hover:decoration-2">
            {linkLabel}
          </span>
        ) : null}
      </div>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={cn(
          "group block rounded-2xl transition-shadow hover:shadow-[0_2px_12px_rgba(15,50,74,.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          CARD_BASE,
          className,
        )}
      >
        {body}
      </Link>
    );
  }

  return <div className={cn(CARD_BASE, className)}>{body}</div>;
}
