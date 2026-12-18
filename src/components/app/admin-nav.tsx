"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, Loader2, LogOut, Search } from "lucide-react";

import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { Logo } from "./logo";

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Manage Users" },
  { href: "/admin/settings", label: "Settings" },
] as const;

function isActive(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
}

export function AdminNav({
  name,
  fullName,
  email,
}: {
  name: string;
  fullName: string;
  email: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
        credentials: "same-origin",
      });
    } catch {
      // Still send the admin back to the login screen; the session cookie may
      // already be cleared, and the login page re-checks the session server-side.
    }
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center px-4 sm:px-6 lg:px-9">
        <div className="flex min-w-0 flex-1 items-center">
          <Link
            href="/admin"
            aria-label="PaySplit admin overview"
            className="inline-flex min-h-11 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Logo />
            <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#555653]">
              Admin
            </span>
          </Link>
        </div>

        <nav aria-label="Admin" className="hidden h-16 items-center gap-1 md:flex">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative inline-flex h-16 items-center rounded-md px-3 text-sm font-medium text-[#555653] transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:px-4",
                  active && "text-foreground",
                )}
              >
                {item.label}
                {active ? (
                  <span
                    className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary lg:inset-x-3"
                    aria-hidden
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-1 items-center justify-end gap-1.5 sm:gap-2">
          <Link
            href="/admin/users"
            aria-label="Search users"
            title="Search users"
            className="hidden size-11 place-items-center rounded-[10px] border border-border text-[#414141] hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:grid"
          >
            <Search className="size-[18px]" aria-hidden />
          </Link>
          <Link
            href="/admin/salaries"
            aria-label="Salary transactions"
            title="Salary transactions"
            className="hidden size-11 place-items-center rounded-[10px] border border-border text-[#414141] hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:grid"
          >
            <Bell className="size-[18px]" aria-hidden />
          </Link>
          <Link
            href="/admin/settings"
            aria-label={`Admin settings for ${fullName}`}
            title={email}
            className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-border px-1.5 text-sm font-medium text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:px-2.5"
          >
            <span
              className="grid size-8 shrink-0 place-items-center rounded-full bg-[#171918] text-xs font-semibold text-white"
              aria-hidden
            >
              {initials(fullName) || "AD"}
            </span>
            <span className="hidden max-w-28 truncate lg:inline">{name}</span>
          </Link>
          <button
            type="button"
            aria-label="Sign out of admin"
            title="Sign out"
            disabled={signingOut}
            onClick={handleSignOut}
            className="grid size-11 place-items-center rounded-[10px] border border-border text-[#414141] hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
          >
            {signingOut ? (
              <Loader2 className="size-[18px] animate-spin" aria-hidden />
            ) : (
              <LogOut className="size-[18px]" aria-hidden />
            )}
          </button>
        </div>
      </div>

      <nav
        aria-label="Admin mobile"
        className="flex gap-1 overflow-x-auto border-t border-border px-4 py-1.5 md:hidden"
      >
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm text-[#555653] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active && "bg-accent font-medium text-accent-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
