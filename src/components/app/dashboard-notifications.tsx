"use client";

import Link from "next/link";
import { ArrowRight, Bell, ChevronRight } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

export interface HeroNotification {
  id: string;
  message: string;
  href?: string;
  cta?: string;
}

export function DashboardNotifications({ slides }: { slides: HeroNotification[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = Math.min(activeIndex, Math.max(slides.length - 1, 0));
  const slide = slides[safeIndex];

  if (!slide) return null;

  return (
    <div className="relative mx-auto w-full max-w-[430px]">
      {/* Stacked cards behind the active notification, as in the Figma frame. */}
      <div
        aria-hidden
        className="absolute inset-x-6 -top-2 h-full rounded-2xl border border-white/10 bg-white/[0.04]"
      />
      <div
        aria-hidden
        className="absolute inset-x-3 -top-1 h-full rounded-2xl border border-white/10 bg-white/[0.06]"
      />

      <div className="relative rounded-2xl border border-white/10 bg-[#0c1d28]/90 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.35)] backdrop-blur-md">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-xs font-medium text-white/90">
            <Bell className="size-4" aria-hidden /> Notification
          </span>
          <Link
            href="/notifications"
            className="-my-3 inline-flex min-h-11 items-center gap-0.5 rounded-md px-1 text-xs font-medium text-brand-300 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            View <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        </div>

        <div className="mt-2 min-h-[84px]" aria-live={slides.length > 1 ? "polite" : undefined}>
          <p className="text-[15px] leading-6 text-white/90">{slide.message}</p>
          {slide.href && slide.cta ? (
            <Link
              href={slide.href}
              className="mt-3 inline-flex min-h-11 items-center gap-1 rounded-md text-xs font-medium text-brand-300 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300"
            >
              {slide.cta}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          ) : null}
        </div>

        {slides.length > 1 ? (
          <div className="mt-1 flex items-center justify-center">
            {slides.map((item, index) => {
              const active = index === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-label={`Show notification ${index + 1} of ${slides.length}`}
                  aria-current={active ? "true" : undefined}
                  className="grid size-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "block h-1.5 rounded-full transition-all",
                      active ? "w-7 bg-white" : "size-1.5 bg-white/40",
                    )}
                  />
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
