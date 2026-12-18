import Link from "next/link";
import { ArrowUpRight, Bell, Plus } from "lucide-react";

import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DashboardNotifications, type HeroNotification } from "./dashboard-notifications";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300";

function greetingFor(now: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Africa/Lagos",
    }).format(now),
  );
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function ordinal(day: number): string {
  const remainder100 = day % 100;
  if (remainder100 >= 11 && remainder100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

/** "Saturday, December 25th, 2025" in Lagos time (DESIGN-NOTES §6). */
function dashboardDate(now: Date, month: "long" | "short" = "long"): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    month,
    day: "numeric",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const day = Number(value("day"));
  return `${value("weekday")}, ${value("month")} ${ordinal(day)}, ${value("year")}`;
}

export function DashboardHero({
  firstName,
  slides,
  exportHref,
}: {
  firstName: string;
  slides: HeroNotification[];
  exportHref: string;
}) {
  const now = new Date();
  const greeting = greetingFor(now);
  const dateText = dashboardDate(now, "long");
  const shortDateText = dashboardDate(now, "short");
  const displayName = firstName || "there";

  return (
    <section
      aria-label="Dashboard overview"
      className="relative overflow-hidden bg-[#0f2433] text-white"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_130%_at_12%_0%,rgba(51,167,245,0.22)_0%,rgba(51,167,245,0)_55%),linear-gradient(102deg,#0f324a_0%,#0c202c_46%,#151819_100%)]"
      />
      <div className="relative mx-auto w-full max-w-[1400px] px-4 pb-16 pt-4 sm:px-6 md:pb-12 md:pt-8 lg:px-8">
        {/* Mobile header: avatar, greeting, date and notification bell (390px frames). */}
        <div className="flex items-start justify-between gap-3 pb-5 md:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/settings"
              aria-label="Profile and settings"
              className={cn(
                "grid size-11 shrink-0 place-items-center rounded-full bg-[#f1e6d7] text-sm font-semibold text-[#6b4f2a]",
                FOCUS_RING,
              )}
            >
              {initials(displayName) || "PS"}
            </Link>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold leading-tight text-white">
                Hello, {displayName}!
              </h2>
              <p className="mt-0.5 truncate text-xs text-white/75">{shortDateText}</p>
            </div>
          </div>
          <Link
            href="/notifications"
            aria-label="Notifications"
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-full border border-white/10 bg-white/10 text-white transition-colors hover:bg-white/20",
              FOCUS_RING,
            )}
          >
            <Bell className="size-5" aria-hidden />
          </Link>
        </div>

        <div className="flex flex-col gap-5 md:grid md:min-h-[300px] md:grid-cols-[minmax(0,1fr)_minmax(0,430px)_minmax(0,1fr)] md:items-end md:gap-6">
          <div className="hidden md:col-start-1 md:row-start-1 md:block md:pb-1">
            <h2
              id="dashboard-greeting"
              className="text-4xl font-medium leading-tight tracking-[-0.02em] text-white xl:text-[38px]"
            >
              {greeting}, {displayName}!
            </h2>
            <p className="mt-2 text-sm text-white/80">{dateText}</p>
          </div>

          <div className="order-1 md:order-none md:col-start-2 md:row-start-1 md:self-start">
            <DashboardNotifications slides={slides} />
          </div>

          <div className="order-2 flex flex-wrap items-center justify-center gap-3 md:order-none md:col-start-3 md:row-start-1 md:justify-end md:justify-self-end md:pb-1">
            <a
              href={exportHref}
              className={cn(
                "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-white/35 bg-transparent px-4 text-sm font-medium text-white transition-colors hover:bg-white/10 sm:px-5",
                FOCUS_RING,
              )}
            >
              Export
              <ArrowUpRight className="size-4" aria-hidden />
            </a>
            <Link
              href="/destinations/wallets/new"
              className={cn(
                "inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:px-5",
                FOCUS_RING,
              )}
            >
              <Plus className="size-4" aria-hidden />
              Create Wallet
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
