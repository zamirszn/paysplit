export const instant = false;

import Link from "next/link";
import { X } from "lucide-react";

import { Logo } from "@/components/app/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#f7f8f9] sm:bg-[#f5f6f7]">
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block">
        <div className="absolute inset-0 bg-[linear-gradient(180deg,#f7f8f9_0%,#f1f4f7_60%,#eef3f8_100%)]" />
        <div className="absolute -left-40 -top-40 size-[520px] rounded-full bg-[#8ecdfa] opacity-55 blur-[120px]" />
        <div className="absolute -right-32 top-1/3 size-[460px] rounded-full bg-[#9a9da0] opacity-40 blur-[120px]" />
      </div>

      <a
        href="#auth-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-[#171918] focus:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2271a3]"
      >
        Skip to form
      </a>

      <main
        id="auth-main"
        className="relative flex flex-1 justify-center px-5 py-6 sm:items-center sm:px-6 sm:py-12"
      >
        <div className="relative w-full max-w-[540px] sm:rounded-[20px] sm:border sm:border-[#e9e9e9] sm:bg-white sm:shadow-[0_30px_80px_-32px_rgba(23,25,24,0.35)]">
          <Link
            href="/"
            aria-label="Close and return to homepage"
            className="absolute right-4 top-4 z-10 hidden size-11 place-items-center rounded-full text-[#5f5f5f] transition-colors hover:bg-[#f5f5f5] hover:text-[#171918] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2271a3] sm:grid"
          >
            <X className="size-6" aria-hidden />
          </Link>

          <div className="hidden justify-center px-6 pt-6 sm:flex">
            <Link
              href="/"
              aria-label="PaySplit home"
              className="inline-flex rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2271a3]"
            >
              <Logo tone="dark" showWordmark={false} iconClassName="size-12" />
            </Link>
          </div>

          <div className="pb-4 sm:px-6 sm:pb-7 sm:pt-4">{children}</div>
        </div>
      </main>
    </div>
  );
}
