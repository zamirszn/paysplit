"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Bell,
  CheckCheck,
  Loader2,
  PieChart,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

import { lagosDateKey } from "@/core/time";
import { apiFetch, errorMessage } from "@/lib/api";
import { dateLabel, dateTimeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { NotificationView } from "@/server/services/notifications";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

type Filter = "all" | "unread" | "read";

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "read", label: "Read" },
];

const ICON_BY_TYPE: Record<string, { icon: LucideIcon; bg: string; fg: string }> = {
  SALARY_RECEIVED: { icon: Banknote, bg: "bg-[#e9f8ec]", fg: "text-[#0f7a1c]" },
  TRANSFER_SUCCEEDED: { icon: ArrowUpRight, bg: "bg-[#ebf6fe]", fg: "text-[#1f6493]" },
  TRANSFER_FAILED: { icon: ArrowDownLeft, bg: "bg-[#fdecea]", fg: "text-[#a83423]" },
  TRANSFER_REVERSED: { icon: RotateCcw, bg: "bg-[#fff4e8]", fg: "text-[#9a5300]" },
  SPLIT_SUMMARY: { icon: PieChart, bg: "bg-[#f3ebff]", fg: "text-[#6b22c9]" },
  KYC_APPROVED: { icon: ShieldCheck, bg: "bg-[#ebf6fe]", fg: "text-[#1f6493]" },
  KYC_REJECTED: { icon: ShieldAlert, bg: "bg-[#fdecea]", fg: "text-[#a83423]" },
  SECURITY_NOTICE: { icon: ShieldAlert, bg: "bg-[#fff4e8]", fg: "text-[#9a5300]" },
};

const DEFAULT_ICON = { icon: Bell, bg: "bg-[#ebf6fe]", fg: "text-[#1f6493]" };

function NotificationIcon({ type }: { type: string }) {
  const tone = ICON_BY_TYPE[type] ?? DEFAULT_ICON;
  const Icon = tone.icon;
  return (
    <span
      className={cn("grid size-9 shrink-0 place-items-center rounded-full", tone.bg, tone.fg)}
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
  );
}

export function NotificationList({
  initial,
  initialUnreadCount,
  nextCursor: initialNextCursor = null,
  todayKey,
  yesterdayKey,
}: {
  initial: NotificationView[];
  initialUnreadCount?: number;
  nextCursor?: string | null;
  todayKey: string;
  yesterdayKey: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [nextCursor, setNextCursor] = useState(initialNextCursor);
  const [unreadCount, setUnreadCount] = useState(
    initialUnreadCount ?? initial.filter((item) => !item.readAt).length,
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [pending, setPending] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible = useMemo(
    () =>
      items.filter((item) => {
        if (filter === "unread") return !item.readAt;
        if (filter === "read") return Boolean(item.readAt);
        return true;
      }),
    [items, filter],
  );

  const groups = useMemo(() => {
    const grouped = new Map<string, NotificationView[]>();
    for (const item of visible) {
      const key = lagosDateKey(new Date(item.createdAt));
      const label =
        key === todayKey ? "Today" : key === yesterdayKey ? "Yesterday" : dateLabel(item.createdAt);
      const list = grouped.get(label) ?? [];
      list.push(item);
      grouped.set(label, list);
    }
    return Array.from(grouped.entries());
  }, [visible, todayKey, yesterdayKey]);

  async function markRead(id: string) {
    setPending(id);
    setError(null);
    try {
      const before = items.find((item) => item.id === id);
      const result = await apiFetch<{ notification: NotificationView }>(
        `/api/notifications/${id}/read`,
        { method: "POST" },
      );
      setItems((current) =>
        current.map((item) => (item.id === id ? result.notification : item)),
      );
      if (before && !before.readAt) {
        setUnreadCount((current) => Math.max(0, current - 1));
      }
      router.refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(null);
    }
  }

  async function markAll() {
    setPending("all");
    setError(null);
    try {
      await apiFetch("/api/notifications/read-all", { method: "POST" });
      const now = new Date().toISOString();
      setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? now })));
      setUnreadCount(0);
      router.refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(null);
    }
  }

  async function loadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    setError(null);
    try {
      const result = await apiFetch<{
        notifications: NotificationView[];
        nextCursor: string | null;
        unreadCount: number;
      }>(`/api/notifications?${new URLSearchParams({ cursor: nextCursor, limit: "50" }).toString()}`);
      setItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...result.notifications.filter((item) => !seen.has(item.id))];
      });
      setNextCursor(result.nextCursor);
      setUnreadCount(result.unreadCount);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
        <div
          role="group"
          aria-label="Filter notifications"
          className="inline-flex rounded-lg border border-border bg-white p-1"
        >
          {FILTERS.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(tab.key)}
                className={cn(
                  "inline-flex h-9 items-center rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  active
                    ? "bg-secondary text-foreground"
                    : "text-[#555653] hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <p className="text-sm text-[#555653]" role="status" aria-live="polite">
            {unreadCount === 0 ? "You're all caught up." : `${unreadCount} unread`}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11"
            disabled={pending !== null || unreadCount === 0}
            onClick={markAll}
          >
            {pending === "all" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <CheckCheck className="size-4" aria-hidden />
            )}
            Mark all read
          </Button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="border-b border-border px-5 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {items.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="Salary credits, transfers and identity updates will appear here."
            action={
              <Button asChild size="sm" variant="outline" className="h-11">
                <Link href="/dashboard">Go to dashboard</Link>
              </Button>
            }
          />
        </div>
      ) : visible.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon={Bell}
            title={filter === "unread" ? "You're all caught up" : "Nothing here yet"}
            description={
              filter === "unread"
                ? "You have no unread notifications."
                : "Read notifications will appear here once you open them."
            }
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-11"
                onClick={() => setFilter("all")}
              >
                Show all notifications
              </Button>
            }
          />
        </div>
      ) : (
        <div className="space-y-6 bg-surface p-4 sm:p-5">
          {groups.map(([label, groupItems]) => (
            <section key={label} aria-label={label}>
              <h2 className="mb-3 text-sm font-medium text-foreground">{label}</h2>
              <ul className="space-y-3">
                {groupItems.map((item) => {
                  const link =
                    typeof item.data.link === "string" && item.data.link.startsWith("/")
                      ? item.data.link
                      : null;
                  return (
                    <li key={item.id}>
                      <article
                        className={cn(
                          "flex gap-3 rounded-xl border p-4 transition-colors",
                          item.readAt
                            ? "border-border bg-white"
                            : "border-[#addcfb] bg-[#f6fbff]",
                        )}
                      >
                        <NotificationIcon type={item.type} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-foreground">
                                {!item.readAt ? (
                                  <span className="sr-only">Unread: </span>
                                ) : null}
                                {item.title}
                              </h3>
                              <p className="mt-1 whitespace-pre-line break-words text-sm text-[#555653]">
                                {item.body}
                              </p>
                            </div>
                            {!item.readAt ? (
                              <span
                                className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary"
                                aria-hidden
                              />
                            ) : null}
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span className="text-[#555653]">
                              {dateTimeLabel(item.createdAt)}
                            </span>
                            {item.mandatory ? (
                              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#555653]">
                                Important
                              </span>
                            ) : null}
                            {link ? (
                              <Link
                                href={link}
                                className="inline-flex min-h-11 items-center font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                              >
                                View details
                              </Link>
                            ) : null}
                            {!item.readAt ? (
                              <button
                                type="button"
                                onClick={() => markRead(item.id)}
                                disabled={pending !== null}
                                aria-label={`Mark "${item.title}" as read`}
                                className="inline-flex min-h-11 items-center gap-1.5 font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                              >
                                {pending === item.id ? (
                                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                                ) : null}
                                {pending === item.id ? "Marking…" : "Mark as read"}
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {nextCursor ? (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                className="h-11"
                disabled={loadingMore}
                onClick={loadMore}
              >
                {loadingMore ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : null}
                {loadingMore ? "Loading…" : "Load older notifications"}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
