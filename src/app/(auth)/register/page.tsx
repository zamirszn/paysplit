export const instant = false;

import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getSessionUserFromHeaders } from "@/server/auth/page-session";
import { RegisterForm } from "@/components/features/register-form";

export const metadata: Metadata = {
  title: "Create an account — PaySplit",
  description: "Create your PaySplit account and start splitting your salary automatically.",
};

export default async function RegisterPage() {
  const user = await getSessionUserFromHeaders();
  if (user) redirect("/dashboard");

  return <RegisterForm />;
}
