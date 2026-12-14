"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCheck, Loader2 } from "lucide-react";

import { apiFetch, errorMessage } from "@/lib/api";
import { dateTimeLabel } from "@/lib/format";
import type { NotificationView } from "@/server/services/notifications";
import { Button } from "@/components/ui/button";

export function NotificationList({ initial }: { initial: NotificationView[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const unread = items.filter((item) => !item.readAt);

  async function markRead(id: string) {
    setPending(id);
    setError(null);
    try {
      const result = await apiFetch<{ notification: NotificationView }>(
        `/api/notifications/${id}/read`,
        { method: "POST" },
      );
      setItems((current) =>
        current.map((item) => (item.id === id ? result.notification : item)),
      );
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
      router.refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(null);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <p className="text-sm text-muted-foreground">
          {unread.length === 0 ? "You're all caught up." : `${unread.length} unread`}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending !== null || unread.length === 0}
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

      {error ? (
        <p role="alert" className="px-5 pt-3 text-sm text-destructive">{error}</p>
      ) : null}

      {items.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">
          No notifications yet. Salary credits, transfers and KYC outcomes will appear here.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item) => {
            const link =
              typeof item.data.link === "string" && item.data.link.startsWith("/")
                ? item.data.link
                : null;
            return (
              <li
                key={item.id}
                className={`flex gap-3 px-5 py-4 ${item.readAt ? "" : "bg-[#f6fbff]"}`}
              >
                <span
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${
                    item.readAt ? "bg-transparent" : "bg-primary"
                  }`}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">{item.title}</p>
                    {item.mandatory ? (
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#5f5f5f]">
                        Important
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{item.body}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                    <span className="text-muted-foreground">{dateTimeLabel(item.createdAt)}</span>
                    {link ? (
                      <Link href={link} className="font-medium text-primary hover:underline">
                        View details
                      </Link>
                    ) : null}
                    {!item.readAt ? (
                      <button
                        type="button"
                        onClick={() => markRead(item.id)}
                        disabled={pending !== null}
                        className="font-medium text-primary hover:underline disabled:opacity-50"
                      >
                        {pending === item.id ? "Marking…" : "Mark read"}
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
