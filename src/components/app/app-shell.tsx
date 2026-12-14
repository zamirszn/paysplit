import type { SessionUser } from "@/server/auth";
import { TopNav } from "./top-nav";

export function AppShell({
  user,
  unreadCount,
  children,
}: {
  user: SessionUser;
  unreadCount: number;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TopNav
        name={`${user.firstName || user.name}`.trim()}
        email={user.email}
        unreadCount={unreadCount}
      />
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {children}
      </main>
    </div>
  );
}
