import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { formatCount } from "@/components/features/admin-display";

type PageItem = number | "ellipsis";

function pageItems(current: number, last: number): PageItem[] {
  if (last <= 7) {
    return Array.from({ length: last }, (_, index) => index + 1);
  }
  const items: PageItem[] = [1];
  const start = Math.max(2, Math.min(current - 1, last - 4));
  const end = Math.min(last - 1, Math.max(current + 1, 5));
  if (start > 2) items.push("ellipsis");
  for (let page = start; page <= end; page += 1) items.push(page);
  if (end < last - 1) items.push("ellipsis");
  items.push(last);
  return items;
}

const CONTROL_CLASS =
  "grid size-11 place-items-center rounded-full text-sm font-medium text-[#555653] hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const DISABLED_CLASS =
  "grid size-11 place-items-center rounded-full text-[#aeaeae]";

export function AdminPagination({
  page,
  pageSize,
  total,
  basePath,
  query,
  unitLabel = "activity entries",
  className,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  query?: Record<string, string | undefined>;
  unitLabel?: string;
  className?: string;
}) {
  const lastPage = Math.max(Math.ceil(total / pageSize), 1);
  const current = Math.min(Math.max(page, 1), lastPage);
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);

  const hrefFor = (target: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value) search.set(key, value);
    }
    if (target > 1) search.set("page", String(target));
    const suffix = search.toString();
    return suffix ? `${basePath}?${suffix}` : basePath;
  };

  const summary =
    total === 0
      ? `Showing 0 of 0 ${unitLabel}`
      : from === to
        ? `Showing ${formatCount(from)} of ${formatCount(total)} ${unitLabel}`
        : `Showing ${formatCount(from)}–${formatCount(to)} of ${formatCount(total)} ${unitLabel}`;

  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <p className="text-[13px] text-[#555653]">{summary}</p>

      {lastPage > 1 ? (
        <nav aria-label="Pagination" className="flex items-center gap-1">
          {current > 1 ? (
            <Link href={hrefFor(current - 1)} aria-label="Previous page" className={CONTROL_CLASS}>
              <ChevronLeft className="size-4" aria-hidden />
            </Link>
          ) : (
            <span aria-disabled="true" className={DISABLED_CLASS}>
              <ChevronLeft className="size-4" aria-hidden />
            </span>
          )}

          {pageItems(current, lastPage).map((item, index) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                className="grid size-11 place-items-center text-sm text-[#7c7c7c]"
                aria-hidden
              >
                …
              </span>
            ) : item === current ? (
              <span
                key={item}
                aria-current="page"
                className="grid size-11 place-items-center rounded-full bg-[#171918] text-sm font-semibold text-white"
              >
                {item}
              </span>
            ) : (
              <Link
                key={item}
                href={hrefFor(item)}
                aria-label={`Page ${item}`}
                className={CONTROL_CLASS}
              >
                {item}
              </Link>
            ),
          )}

          {current < lastPage ? (
            <Link href={hrefFor(current + 1)} aria-label="Next page" className={CONTROL_CLASS}>
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          ) : (
            <span aria-disabled="true" className={DISABLED_CLASS}>
              <ChevronRight className="size-4" aria-hidden />
            </span>
          )}
        </nav>
      ) : null}
    </div>
  );
}
