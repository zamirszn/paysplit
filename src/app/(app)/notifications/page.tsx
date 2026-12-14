export const instant = false;

import { requirePageUser } from "@/server/auth/page-session";
import { getNotificationService } from "@/server/services/notifications";
import { PageHeader } from "@/components/app/page-header";
import { NotificationList } from "@/components/features/notification-list";


export default async function NotificationsPage() {
  const user = await requirePageUser("/notifications");
  const inbox = await getNotificationService().list(user.id, { limit: 50 });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Notifications"
        description="Salary credits, transfer outcomes and account updates. Email copies follow your preferences."
      />
      <section className="overflow-hidden rounded-2xl border border-border bg-white">
        <NotificationList initial={inbox.notifications} />
      </section>
    </div>
  );
}
