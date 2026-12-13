import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handle } from "@/server/http/handler";
import { getNotificationService } from "@/server/services/notifications";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const { id } = await context.params;
    return { notification: await getNotificationService().markRead(user.id, id) };
  });
}
