import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handle } from "@/server/http/handler";
import { getNotificationService } from "@/server/services/notifications";

export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    return getNotificationService().markAllRead(user.id);
  });
}
