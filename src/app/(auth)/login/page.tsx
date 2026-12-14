export const instant = false;

import { redirect } from "next/navigation";

import { getSessionUserFromHeaders } from "@/server/auth/page-session";
import { LoginForm } from "@/components/features/login-form";


export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getSessionUserFromHeaders();
  if (user) redirect("/dashboard");

  const { next } = await searchParams;

  return <LoginForm next={next ?? "/dashboard"} />;
}
