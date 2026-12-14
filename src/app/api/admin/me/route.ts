import { z } from "zod";

import { requireAdmin } from "@/server/auth/session";
import {
  assertSameOrigin,
  clientIp,
  handle,
  parseJson,
  requestUserAgent,
} from "@/server/http/handler";
import { getAdminService } from "@/server/services/admin";

const bodySchema = z.object({
  firstName: z.string().trim().min(1).max(50),
  lastName: z.string().trim().min(1).max(50),
  phone: z.string().trim().max(20).nullable(),
});

/** Admin profile (FR-33); name/phone changes are audit-logged. */
export async function PATCH(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const admin = await requireAdmin(request);
    const body = await parseJson(request, bodySchema);

    const profile = await getAdminService().updateProfile(admin.id, body, {
      ip: clientIp(request),
      userAgent: requestUserAgent(request),
    });

    return { profile };
  });
}
