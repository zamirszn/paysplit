import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import {
  assertSameOrigin,
  clientIp,
  handle,
  parseJson,
  requestUserAgent,
} from "@/server/http/handler";
import { getNotificationService } from "@/server/services/notifications";

const updateSchema = z
  .object({
    emailSalaryReceived: z.boolean().optional(),
    emailTransferSucceeded: z.boolean().optional(),
    emailTransferFailed: z.boolean().optional(),
    emailMonthlySummary: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Choose at least one notification preference.",
  });

export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    return { preferences: await getNotificationService().getPreferences(user.id) };
  });
}

/** Optional email toggles. Mandatory notices are unaffected (FR-24). */
export async function PUT(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const body = await parseJson(request, updateSchema);

    return {
      preferences: await getNotificationService().updatePreferences(user.id, body, {
        ip: clientIp(request),
        userAgent: requestUserAgent(request),
      }),
    };
  });
}
