import type { SessionUser } from "@/server/auth";
import { AdminNav } from "./admin-nav";

export function AdminShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const fullName = `${user.firstName || user.name} ${user.lastName || ""}`.trim();
  const shortName = user.firstName || user.name.split(/\s+/)[0] || "Admin";

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
      >
        Skip to main content
      </a>
      <AdminNav name={shortName} fullName={fullName} email={user.email} />
      <main
        id="admin-main"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-9 lg:py-8"
      >
        {children}
      </main>
    </div>
  );
}
