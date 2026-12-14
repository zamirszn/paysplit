export const instant = false;

import Link from "next/link";

import { Logo } from "@/components/app/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f7f7f7]">
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(60%_70%_at_50%_0%,#d6edfd_0%,rgba(247,247,247,0)_70%)]" aria-hidden />
      <header className="mx-auto flex h-20 w-full max-w-[1200px] items-center px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label="PaySplit home">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-4 sm:px-6">
        <div className="w-full max-w-[520px] rounded-2xl border border-border bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,.04)] sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
