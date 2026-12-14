import type { SessionUser } from "@/server/auth";
import { AdminNav } from "./admin-nav";

export function AdminShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AdminNav
        name={`${user.firstName || user.name} ${user.lastName || ""}`.trim()}
        email={user.email}
      />
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {children}
      </main>
    </div>
  );
}
