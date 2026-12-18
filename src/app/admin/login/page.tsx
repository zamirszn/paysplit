export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";
import { Globe } from "lucide-react";

import { getSessionUserFromHeaders } from "@/server/auth/page-session";
import { Logo } from "@/components/app/logo";
import { AdminLoginForm } from "@/components/features/admin-login-form";

/** Decorative brand marks; rendered to match the captured reference frame. */
function HeaderSocialMarks() {
  return (
    <span className="hidden items-center gap-5 text-[#171918] sm:flex" aria-hidden>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M14 8.5V6.8c0-.8.5-1 1-1h2.3V3h-3.1C11.4 3 10 4.9 10 7.2v1.3H7.5v3H10V21h4v-9.5h2.8l.5-3H14Z" />
      </svg>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
        <circle cx="12" cy="12" r="3.8" />
        <circle cx="17.2" cy="6.9" r="1" fill="currentColor" stroke="none" />
      </svg>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M4 4h4.6l4 5.4L17.6 4H20l-6.2 8L20.4 20H16l-4.3-5.8L6.4 20H4l6.5-8.4L4 4Z" />
      </svg>
    </span>
  );
}

export default async function AdminLoginPage() {
  const user = await getSessionUserFromHeaders();
  if (user?.role === "admin") redirect("/admin");

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="border-b border-border">
        <div className="mx-auto flex h-[72px] w-full max-w-[1400px] items-center justify-between px-4 sm:px-8">
          <Link
            href="/"
            aria-label="PaySplit home"
            className="inline-flex min-h-11 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Logo />
          </Link>
          <div className="flex items-center gap-4">
            <span className="rounded-full bg-[#171918] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
              Admin
            </span>
            <HeaderSocialMarks />
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-12 sm:items-center sm:px-6 sm:py-16">
        <section
          aria-labelledby="admin-login-heading"
          className="w-full max-w-[472px]"
        >
          <AdminLoginForm />
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 px-4 py-6 text-[13px] text-[#555653] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="font-medium text-foreground">PaySplit 2026</span>
            <span>Terms of Use</span>
            <span>Privacy Policy</span>
          </div>
          <div className="flex items-center gap-2">
            <Globe className="size-4" aria-hidden />
            <span className="text-foreground">English</span>
            <span>United States</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
