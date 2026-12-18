"use client";

import { useEffect, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { Loader2, LogOut, MonitorSmartphone, RefreshCw, Trash2 } from "lucide-react";

import { errorMessage } from "@/lib/api";
import { dateLabel } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const authClient = createAuthClient();

interface SessionRow {
  id: string;
  token: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  expiresAt: string | Date;
  ipAddress?: string | null;
  userAgent?: string | null;
}

function describeDevice(userAgent: string | null | undefined): string {
  if (!userAgent) return "Unknown device";
  const ua = userAgent;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X/.test(ua)
            ? "macOS"
            : /Linux/.test(ua)
              ? "Linux"
              : "Unknown OS";
  return `${browser} on ${os}`;
}

function lastSeen(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return dateLabel(date);
}

async function loadSessions(): Promise<{
  sessions: SessionRow[];
  currentToken: string | null;
}> {
  const [listResult, sessionResult] = await Promise.all([
    authClient.listSessions(),
    authClient.getSession(),
  ]);
  if (listResult.error) {
    throw new Error(listResult.error.message ?? "Could not load your devices.");
  }
  const current = sessionResult.data as { session?: { token?: string } } | null;
  return {
    sessions: (listResult.data ?? []) as unknown as SessionRow[],
    currentToken: current?.session?.token ?? null,
  };
}

/**
 * Active sessions backed by Better Auth. Shows the current session as the
 * active device; other sessions can be revoked individually or all at once.
 */
export function SettingsDeviceManagement() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [currentToken, setCurrentToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const result = await loadSessions();
        if (cancelled) return;
        setSessions(result.sessions);
        setCurrentToken(result.currentToken);
        setError(null);
      } catch (cause) {
        if (!cancelled) setError(errorMessage(cause));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  async function retry() {
    setLoading(true);
    setError(null);
    try {
      const result = await loadSessions();
      setSessions(result.sessions);
      setCurrentToken(result.currentToken);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  async function revoke(token: string, device: string) {
    setPending(token);
    setError(null);
    setSaved(null);
    try {
      const result = await authClient.revokeSession({ token });
      if (result.error) {
        setError(result.error.message ?? "Could not sign out that device.");
        return;
      }
      setSessions((current) => current.filter((session) => session.token !== token));
      setSaved(`Signed out ${device}.`);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(null);
    }
  }

  async function revokeOthers() {
    setPending("others");
    setError(null);
    setSaved(null);
    try {
      const result = await authClient.revokeOtherSessions();
      if (result.error) {
        setError(result.error.message ?? "Could not sign out other devices.");
        return;
      }
      setSessions((current) =>
        current.filter((session) => session.token === currentToken),
      );
      setSaved("All other devices have been signed out.");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading active devices">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="rounded-xl border border-border bg-white p-4">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-2 h-3 w-56" />
          </div>
        ))}
      </div>
    );
  }

  if (error && sessions.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-white p-4">
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
        <Button type="button" variant="outline" className="mt-3 h-11" onClick={() => void retry()}>
          <RefreshCw className="size-4" aria-hidden /> Try again
        </Button>
      </div>
    );
  }

  const otherSessions = sessions.filter((session) => session.token !== currentToken);

  return (
    <div className="space-y-3">
      {sessions.length === 0 ? (
        <p className="text-sm text-[#555653]">No active sessions were found.</p>
      ) : (
        <ul className="space-y-3">
          {sessions.map((session) => {
            const isCurrent = session.token === currentToken;
            const device = describeDevice(session.userAgent);
            return (
              <li
                key={session.id}
                className="rounded-xl border border-border bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-primary"
                      aria-hidden
                    >
                      <MonitorSmartphone className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold">{device}</p>
                        {isCurrent ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#e9f8ec] px-2 py-0.5 text-[11px] font-medium text-[#0f7a1c]">
                            <span className="size-1.5 rounded-full bg-[#0f7a1c]" aria-hidden />
                            Active device
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-[#555653]">
                        {session.ipAddress ? `${session.ipAddress} · ` : ""}
                        Last seen {lastSeen(session.updatedAt ?? session.createdAt)}
                      </p>
                    </div>
                  </div>
                  {!isCurrent ? (
                    <button
                      type="button"
                      aria-label={`Log out ${device}`}
                      disabled={pending !== null}
                      onClick={() => void revoke(session.token, device)}
                      className="grid size-11 shrink-0 place-items-center rounded-lg text-destructive transition-colors hover:bg-[#fdecea] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                    >
                      {pending === session.token ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden />
                      ) : (
                        <Trash2 className="size-4" aria-hidden />
                      )}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-[#0f7a1c]">
          {saved}
        </p>
      ) : null}

      <Button
        type="button"
        variant="outline"
        disabled={pending !== null || otherSessions.length === 0}
        onClick={() => void revokeOthers()}
        className="h-11 w-full border-[#f6c9c2] bg-[#fdecea] text-destructive hover:bg-[#fbdcd6] hover:text-destructive sm:w-auto"
      >
        {pending === "others" ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <LogOut className="size-4" aria-hidden />
        )}
        Log out all other devices
      </Button>
    </div>
  );
}
