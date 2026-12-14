export const instant = false;

import { redirect } from "next/navigation";

import { getSessionUserFromHeaders } from "@/server/auth/page-session";
import { RegisterForm } from "@/components/features/register-form";


export default async function RegisterPage() {
  const user = await getSessionUserFromHeaders();
  if (user) redirect("/dashboard");

  return <RegisterForm />;
}
