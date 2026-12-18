export const instant = false;

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { ResendVerificationForm } from "@/components/features/auth-forms";

export const metadata: Metadata = {
  title: "Verify your email — PaySplit",
  description: "Confirm your email address to activate your PaySplit account.",
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;
  const address = email?.trim();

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
          <span className="sm:hidden">Check Your Email</span>
          <span className="hidden sm:inline">Please check your email</span>
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-[#555653]">
          {address ? (
            <>
              We have sent a verification link to{" "}
              <span className="break-words font-medium text-primary">{address}</span>
            </>
          ) : (
            <>We have sent a verification link to your email address.</>
          )}
        </p>
      </div>
      <div className="mt-6">
        <ResendVerificationForm initialEmail={address ?? ""} />
      </div>
    </div>
  );
}
