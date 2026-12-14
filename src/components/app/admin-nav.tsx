"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { Logo } from "./logo";

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Manage Users" },
  { href: "/admin/settings", label: "Settings" },
] as const;

export function AdminNav({ name, email }: { name: string; email: string }) {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white">
      <div className="mx-auto flex h-16 w-full max-w-[1400px] items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/admin" className="flex items-center gap-2" aria-label="PaySplit admin">
          <Logo />
          <span className="rounded-full bg-[#171918] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
            Admin
          </span>
        </Link>

        <nav aria-label="Admin" className="ml-6 hidden flex-1 items-center gap-1 md:flex">
          {NAV.map((item) => {
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative rounded-md px-3 py-2 text-sm font-medium text-[#5f5f5f] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  active && "text-foreground",
                )}
              >
                {item.label}
                {active ? (
                  <span className="absolute inset-x-3 -bottom-[14px] h-0.5 rounded-full bg-primary" />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-right text-xs sm:block">
            <span className="block font-medium">{name}</span>
            <span className="block text-muted-foreground">{email}</span>
          </span>
          <span className="grid size-9 place-items-center rounded-full bg-[#171918] text-xs font-semibold text-white">
            {initials(name) || "AD"}
          </span>
          <button
            type="button"
            aria-label="Sign out"
            className="grid size-9 place-items-center rounded-full border border-border text-[#5f5f5f] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            onClick={async () => {
              await fetch("/api/auth/sign-out", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({}),
                credentials: "same-origin",
              });
              router.push("/admin/login");
              router.refresh();
            }}
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <nav aria-label="Admin mobile" className="flex gap-1 overflow-x-auto border-t border-border px-4 pb-2 md:hidden">
        {NAV.map((item) => {
          const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn("shrink-0 rounded-md px-3 py-1.5 text-sm text-[#5f5f5f]", active && "bg-accent font-medium text-accent-foreground")}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
