export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { getSessionUserFromHeaders } from "@/server/auth/page-session";
import { Logo } from "@/components/app/logo";
import { AdminLoginForm } from "@/components/features/admin-login-form";

export default async function AdminLoginPage() {
  const user = await getSessionUserFromHeaders();
  if (user?.role === "admin") redirect("/admin");

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f7f7]">
      <header className="mx-auto flex h-20 w-full max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label="PaySplit home">
          <Logo />
        </Link>
        <span className="rounded-full bg-[#171918] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
          Admin
        </span>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-6">
        <div className="w-full max-w-[460px] rounded-2xl border border-border bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,.04)] sm:p-8">
          <AdminLoginForm />
        </div>
      </main>
    </div>
  );
}
