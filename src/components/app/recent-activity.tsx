"use client";

import Link from "next/link";
import { ChevronRight, Search, Wallet } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CategoryChip, CategoryIcon, categoryLabel, categoryStyle } from "./category";
import { EmptyState } from "./empty-state";
import { StatusPill } from "./status-pill";

export interface ActivityRow {
  id: string;
  destinationLabel: string;
  description: string;
  category: string;
  dateLabel: string;
  status: string;
  amountLabel: string;
  direction: "IN" | "OUT" | "INTERNAL";
  group: "wallets" | "beneficiaries" | "other";
  reference: string;
}

const TABS = [
  { id: "all", label: "All Transactions" },
  { id: "wallets", label: "Wallets" },
  { id: "beneficiaries", label: "Beneficiaries" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function amountTone(direction: ActivityRow["direction"]): string {
  if (direction === "IN") return "text-[#0f7a1c]";
  if (direction === "OUT") return "text-destructive";
  return "text-primary";
}

export function RecentActivityTable({
  rows,
  className,
}: {
  rows: ActivityRow[];
  className?: string;
}) {
  const [tab, setTab] = useState<TabId>("all");
  const [query, setQuery] = useState("");
  const searchId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (tab !== "all" && row.group !== tab) return false;
      if (!needle) return true;
      const haystack = [
        row.destinationLabel,
        row.description,
        row.reference,
        row.status,
        categoryLabel(row.category),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [rows, tab, query]);

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    setTab(TABS[nextIndex]!.id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <section
      aria-labelledby="recent-activity-heading"
      className={cn("rounded-2xl border border-border bg-white", className)}
    >
      <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
        <h2 id="recent-activity-heading" className="text-base font-medium text-[#171918]">
          Recent Activity &amp; Splits
        </h2>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-48">
            <label htmlFor={searchId} className="sr-only">
              Search recent activity
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#5f5f5f]"
              aria-hidden
            />
            <Input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
              className="h-11 rounded-lg pl-9 text-sm"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter recent activity"
            className="inline-flex w-full shrink-0 rounded-lg border border-border bg-[#f5f5f5] p-0.5 sm:w-auto"
          >
            {TABS.map((item, index) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  id={`activity-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls="recent-activity-panel"
                  tabIndex={active ? 0 : -1}
                  onClick={() => setTab(item.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={cn(
                    "inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors sm:flex-none sm:text-sm",
                    active
                      ? "border border-border bg-white text-[#171918] shadow-sm"
                      : "border border-transparent text-[#555653] hover:text-foreground",
                    FOCUS_RING,
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div
        id="recent-activity-panel"
        role="tabpanel"
        aria-labelledby={`activity-tab-${tab}`}
      >
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Wallet}
              title="No activity yet"
              description="Activities will be displayed here once your salary is split."
              action={
                <Button asChild size="sm" className="min-h-11">
                  <Link href="/destinations">Set up destinations</Link>
                </Button>
              }
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
            <p className="text-sm text-[#555653]">
              No activity found{query.trim() ? ` for “${query.trim()}”` : ""} in this view.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setTab("all");
              }}
              className={cn(
                "mt-2 inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-primary hover:underline",
                FOCUS_RING,
              )}
            >
              Show all activity
            </button>
          </div>
        ) : (
          <Table>
            <caption className="sr-only">Recent activity and splits</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Destination / Rule</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead className="hidden sm:table-cell">Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="hidden w-12 sm:table-cell">
                  <span className="sr-only">Open</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => {
                const style = categoryStyle(row.category);
                return (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-normal">
                      <Link
                        href={`/transactions/${row.id}`}
                        className={cn(
                          "flex min-h-11 items-center gap-2.5 rounded-md font-medium hover:underline",
                          FOCUS_RING,
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "grid size-8 shrink-0 place-items-center rounded-lg",
                            style.bg,
                            style.fg,
                          )}
                        >
                          <CategoryIcon category={row.category} className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate">{row.destinationLabel}</span>
                          <span className="block truncate text-[11px] font-normal text-[#555653] sm:hidden">
                            {row.dateLabel}
                          </span>
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <CategoryChip category={row.category} />
                    </TableCell>
                    <TableCell className="hidden text-[#555653] sm:table-cell">
                      {row.dateLabel}
                    </TableCell>
                    <TableCell>
                      <StatusPill status={row.status} />
                    </TableCell>
                    <TableCell
                      className={cn("text-right font-medium", amountTone(row.direction))}
                    >
                      {row.amountLabel}
                    </TableCell>
                    <TableCell className="hidden text-right sm:table-cell">
                      <Link
                        href={`/transactions/${row.id}`}
                        aria-label={`View transaction ${row.reference}`}
                        className={cn(
                          "inline-grid size-11 place-items-center rounded-md text-[#5f5f5f] hover:bg-surface hover:text-foreground",
                          FOCUS_RING,
                        )}
                      >
                        <ChevronRight className="size-4" aria-hidden />
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        {rows.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-xs text-[#555653]">
            <span>
              Showing {filtered.length} of {rows.length} activity entries
            </span>
            <Link
              href="/transactions"
              className={cn(
                "inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-xs font-medium text-primary hover:underline",
                FOCUS_RING,
              )}
            >
              View Full Ledger
              <ChevronRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}
