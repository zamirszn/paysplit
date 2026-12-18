"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Check,
  Copy,
  History,
  Home,
  ListChecks,
  Loader2,
  LogOut,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Logo } from "./logo";

const DESKTOP_NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/transactions", label: "Transactions" },
  { href: "/destinations", label: "Destination" },
  { href: "/rules", label: "Split Rules" },
] as const;

const MOBILE_NAV = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/transactions", label: "History", icon: History },
  { href: "/destinations", label: "Destination", icon: Wallet },
  { href: "/rules", label: "Split Rules", icon: ListChecks },
] as const;

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

interface AccountResponse {
  account: {
    accountNumber: string | null;
    accountName: string | null;
    bankName: string | null;
    status: string;
  } | null;
  balanceMinor: string;
  currency: string;
}

export function TopNav({
  name,
  email,
  unreadCount,
}: {
  name: string;
  email: string;
  unreadCount: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [account, setAccount] = useState<AccountResponse | null>(null);
  const [accountLoaded, setAccountLoaded] = useState(false);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handlePointerDown(event: MouseEvent | TouchEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
        setConfirmSignOut(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setConfirmSignOut(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  async function loadAccount() {
    if (accountLoaded || loadingAccount) return;
    setLoadingAccount(true);
    try {
      const result = await apiFetch<AccountResponse>("/api/salary-account");
      setAccount(result);
    } catch {
      setAccount(null);
    } finally {
      setAccountLoaded(true);
      setLoadingAccount(false);
    }
  }

  function toggleMenu() {
    const next = !menuOpen;
    setMenuOpen(next);
    setConfirmSignOut(false);
    if (next) void loadAccount();
  }

  function closeMenu() {
    setMenuOpen(false);
    setConfirmSignOut(false);
  }

  async function signOut() {
    closeMenu();
    await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      credentials: "same-origin",
    });
    router.push("/login");
    router.refresh();
  }

  const isDashboard = pathname === "/dashboard";
  const accountNumber = account?.account?.accountNumber ?? null;

  return (
    <>
      <header className="sticky top-0 z-40 hidden border-b border-border bg-white md:block">
        <div className="mx-auto flex h-16 w-full max-w-[1400px] items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/dashboard"
            className={cn("flex min-h-11 items-center gap-2 rounded-md", FOCUS_RING)}
            aria-label="PaySplit dashboard"
          >
            <Logo />
          </Link>

          <nav
            aria-label="Primary"
            className="ml-4 hidden h-16 flex-1 items-center justify-center gap-1 md:flex"
          >
            {DESKTOP_NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-16 items-center px-3 text-sm font-medium transition-colors",
                    active ? "text-foreground" : "text-[#5f5f5f] hover:text-foreground",
                    FOCUS_RING,
                  )}
                >
                  {item.label}
                  {active ? (
                    <span
                      aria-hidden
                      className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/transactions"
              aria-label="Search transactions"
              className={cn(
                "grid size-11 place-items-center rounded-full border border-border bg-white text-[#5f5f5f] transition-colors hover:bg-surface hover:text-foreground",
                FOCUS_RING,
              )}
            >
              <Search className="size-5" aria-hidden />
            </Link>
            <Link
              href="/notifications"
              aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
              className={cn(
                "relative grid size-11 place-items-center rounded-full border border-border bg-white text-[#5f5f5f] transition-colors hover:bg-surface hover:text-foreground",
                FOCUS_RING,
              )}
            >
              <Bell className="size-5" aria-hidden />
              {unreadCount > 0 ? (
                <span
                  aria-hidden
                  className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-white"
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : null}
            </Link>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={toggleMenu}
                aria-expanded={menuOpen}
                aria-haspopup="dialog"
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-full border border-border bg-white py-1 pl-1 pr-2 text-sm font-medium transition-colors hover:bg-surface sm:pr-3",
                  FOCUS_RING,
                )}
              >
                <span
                  aria-hidden
                  className="grid size-8 place-items-center rounded-full bg-[#f1e6d7] text-xs font-semibold text-[#6b4f2a]"
                >
                  {initials(name) || "PS"}
                </span>
                <span className="sr-only">Account menu</span>
                <span className="hidden max-w-[96px] truncate sm:inline">{name || "Account"}</span>
              </button>

              {menuOpen ? (
                confirmSignOut ? (
                  <div
                    role="alertdialog"
                    aria-labelledby="signout-heading"
                    className="absolute right-0 z-50 mt-2 w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-white p-4 shadow-xl"
                  >
                    <h2 id="signout-heading" className="text-base font-semibold text-[#171918]">
                      Sign out of Paysplit?
                    </h2>
                    <p className="mt-1 text-sm leading-5 text-[#555653]">
                      If you sign out you&apos;ll need to sign in again to access your account.
                    </p>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        onClick={() => setConfirmSignOut(false)}
                      >
                        Cancel
                      </Button>
                      <Button type="button" className="min-h-11" onClick={signOut}>
                        Sign out
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    role="dialog"
                    aria-label="Account details"
                    className="absolute right-0 z-50 mt-2 w-[320px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border bg-white shadow-xl"
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden
                          className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f1e6d7] text-sm font-semibold text-[#6b4f2a]"
                        >
                          {initials(name) || "PS"}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-base font-semibold leading-tight text-[#171918]">
                            {name}
                          </p>
                          <p className="truncate text-xs text-[#555653]">{email}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={closeMenu}
                        aria-label="Close account menu"
                        className={cn(
                          "grid size-11 shrink-0 place-items-center rounded-full text-[#5f5f5f] hover:bg-surface",
                          FOCUS_RING,
                        )}
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </div>

                    <div className="space-y-3 px-4 py-4 text-sm">
                      <div>
                        <p className="text-xs text-[#555653]">Account Number:</p>
                        {loadingAccount ? (
                          <Loader2 className="mt-2 size-5 animate-spin text-[#5f5f5f]" aria-label="Loading account" />
                        ) : accountNumber ? (
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-lg font-medium tracking-wide text-[#171918]">
                              {accountNumber}
                            </p>
                            <button
                              type="button"
                              aria-label="Copy account number"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(accountNumber);
                                  setCopied(true);
                                  setTimeout(() => setCopied(false), 2000);
                                } catch {
                                  /* clipboard may be unavailable */
                                }
                              }}
                              className={cn(
                                "grid size-11 shrink-0 place-items-center rounded-full text-[#0f9523] hover:bg-surface",
                                FOCUS_RING,
                              )}
                            >
                              {copied ? (
                                <Check className="size-4" aria-hidden />
                              ) : (
                                <Copy className="size-4" aria-hidden />
                              )}
                            </button>
                            {copied ? (
                              <span role="status" className="sr-only">
                                Account number copied
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <p className="mt-1 text-xs text-[#555653]">
                            No salary account created yet.
                          </p>
                        )}
                      </div>
                      <div>
                        <p className="text-xs text-[#555653]">Account Name:</p>
                        <p className="mt-0.5 font-medium text-[#171918]">
                          {account?.account?.accountName ?? "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#555653]">Bank Name:</p>
                        <p className="mt-0.5 font-medium text-[#171918]">
                          {account?.account?.bankName ?? "—"}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-border px-4 py-3">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        onClick={() => setConfirmSignOut(true)}
                      >
                        <LogOut className="size-4" aria-hidden />
                        Log Out
                      </Button>
                      <Button asChild className="min-h-11">
                        <Link href="/settings" onClick={closeMenu}>
                          View Profile
                        </Link>
                      </Button>
                    </div>
                  </div>
                )
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile top bar for all non-dashboard screens (dashboard has its own hero header). */}
      {!isDashboard ? (
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-white px-4 md:hidden">
          <Link
            href="/dashboard"
            className={cn("flex min-h-11 items-center gap-2 rounded-md", FOCUS_RING)}
            aria-label="PaySplit dashboard"
          >
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/notifications"
              aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
              className={cn(
                "relative grid size-11 place-items-center rounded-full border border-border bg-white text-[#5f5f5f]",
                FOCUS_RING,
              )}
            >
              <Bell className="size-5" aria-hidden />
              {unreadCount > 0 ? (
                <span
                  aria-hidden
                  className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-white"
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : null}
            </Link>
            <Link
              href="/settings"
              className={cn(
                "grid size-11 place-items-center rounded-full bg-[#f1e6d7] text-xs font-semibold text-[#6b4f2a]",
                FOCUS_RING,
              )}
            >
              <span aria-hidden>{initials(name) || "PS"}</span>
              <span className="sr-only">Profile and settings</span>
            </Link>
          </div>
        </header>
      ) : null}

      <nav
        aria-label="Primary mobile"
        className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-full border border-border bg-white/95 px-2 py-1.5 shadow-[0_10px_30px_rgba(15,50,74,0.16)] backdrop-blur md:hidden"
      >
        <ul className="flex items-center justify-between gap-1">
          {MOBILE_NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 text-[11px] font-medium transition-colors",
                    active ? "text-primary" : "text-[#5f5f5f] hover:text-foreground",
                    FOCUS_RING,
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-8 place-items-center rounded-full transition-colors",
                      active && "bg-accent",
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
