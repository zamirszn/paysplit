export const instant = false;

import { redirect } from "next/navigation";

import { requirePageUser } from "@/server/auth/page-session";
import { AdminShell } from "@/components/app/admin-shell";

export default async function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser("/admin");
  if (user.role !== "admin") redirect("/dashboard");

  return <AdminShell user={user}>{children}</AdminShell>;
}
