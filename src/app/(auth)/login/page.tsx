export const instant = false;

import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getSessionUserFromHeaders } from "@/server/auth/page-session";
import { LoginForm } from "@/components/features/login-form";

export const metadata: Metadata = {
  title: "Log in — PaySplit",
  description: "Sign in to manage your PaySplit salary split, wallets and beneficiaries.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getSessionUserFromHeaders();
  if (user) redirect("/dashboard");

  const { next } = await searchParams;
  // Only allow same-origin absolute paths; reject protocol-relative ("//"),
  // backslash tricks ("/\\") and whitespace/control characters (open redirect).
  const safeNext = next && /^\/(?![/\\])[^\s]*$/.test(next) ? next : "/dashboard";

  return <LoginForm next={safeNext} />;
}
