import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { parseQuery } from "@/server/http/query";
import { getNotificationService } from "@/server/services/notifications";

const querySchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  unread: z.enum(["true", "false"]).optional(),
});

/** In-app notification inbox (FR-24). */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const query = parseQuery(request, querySchema);

    return getNotificationService().list(user.id, {
      ...(query.cursor ? { cursor: query.cursor } : {}),
      ...(query.limit ? { limit: query.limit } : {}),
      ...(query.unread === "true" ? { unreadOnly: true } : {}),
    });
  });
}
