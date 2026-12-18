export const instant = false;

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { ResetPasswordForm } from "@/components/features/auth-forms";

export const metadata: Metadata = {
  title: "Reset password — PaySplit",
  description: "Set a new password for your PaySplit account.",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <div>
      <div className="mb-4 sm:hidden">
        <Link
          href="/login"
          aria-label="Back to login"
          className="grid size-11 place-items-center rounded-full bg-white text-[#171918] shadow-[0_2px_8px_rgba(23,25,24,0.08)] ring-1 ring-[#eef1f3] transition-colors hover:bg-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2271a3]"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
      </div>

      <div className="text-center">
        <h1 className="text-2xl font-semibold leading-tight tracking-[-0.02em] text-[#171918]">
          Reset Password
        </h1>
        <p className="mt-1.5 text-sm leading-5 text-[#555653]">
          Kindly enter your new password
        </p>
      </div>
      <div className="mt-6">
        <ResetPasswordForm token={token ?? ""} />
      </div>
    </div>
  );
}
