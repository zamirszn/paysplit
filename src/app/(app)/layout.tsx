export const instant = false;

import { getNotificationService } from "@/server/services/notifications";
import { requirePageUser } from "@/server/auth/page-session";
import { AppShell } from "@/components/app/app-shell";


export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();

  let unreadCount = 0;
  try {
    const inbox = await getNotificationService().list(user.id, { limit: 1 });
    unreadCount = inbox.unreadCount;
  } catch {
    // Navigation must not fail if the inbox is temporarily unavailable.
  }

  return (
    <AppShell user={user} unreadCount={unreadCount}>
      {children}
    </AppShell>
  );
}
