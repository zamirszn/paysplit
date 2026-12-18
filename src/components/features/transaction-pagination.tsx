import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function TransactionPagination({
  shown,
  page,
  hasPrevious,
  hasNext,
  previousHref,
  nextHref,
  periodLabel,
}: {
  shown: number;
  page: number;
  hasPrevious: boolean;
  hasNext: boolean;
  previousHref?: string;
  nextHref?: string;
  periodLabel?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-[#555653] sm:px-5">
      <p>
        Showing {shown} activity {shown === 1 ? "entry" : "entries"}
        {periodLabel ? ` · ${periodLabel}` : ""}
      </p>
      <nav aria-label="Transaction pagination" className="flex items-center gap-2">
        {hasPrevious && previousHref ? (
          <Link
            href={previousHref}
            aria-label="Previous page"
            className="grid size-11 place-items-center rounded-full border border-border bg-white text-[#414141] transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </Link>
        ) : (
          <button
            type="button"
            disabled
            aria-label="Previous page"
            className="grid size-11 place-items-center rounded-full border border-border bg-white text-[#c2c2c2] disabled:cursor-not-allowed"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
        )}
        <span
          aria-current="page"
          aria-label={`Page ${page}`}
          className="grid size-11 place-items-center rounded-full bg-ink text-sm font-medium text-white"
        >
          {page}
        </span>
        {hasNext && nextHref ? (
          <Link
            href={nextHref}
            aria-label="Next page"
            className="grid size-11 place-items-center rounded-full border border-border bg-white text-[#414141] transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : (
          <button
            type="button"
            disabled
            aria-label="Next page"
            className="grid size-11 place-items-center rounded-full border border-border bg-white text-[#c2c2c2] disabled:cursor-not-allowed"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        )}
      </nav>
    </div>
  );
}
