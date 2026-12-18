import { z } from "zod";

import { requireAdmin } from "@/server/auth/session";
import {
  assertSameOrigin,
  clientIp,
  handle,
  parseJson,
  requestUserAgent,
} from "@/server/http/handler";
import { parseRouteId } from "@/server/http/params";
import { getAdminService } from "@/server/services/admin";

const bodySchema = z.object({
  amountMinor: z
    .string()
    .regex(/^\d{1,18}$/, "Enter an amount in minor units.")
    .transform((value) => BigInt(value)),
});

type Context = { params: Promise<{ id: string }> };

/**
 * Record an **admin test** salary credit and run the split planner (FR-32).
 * Stored as `source=admin_test`; never presented as a live provider receipt.
 */
export async function POST(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const admin = await requireAdmin(request);
    const id = await parseRouteId(context);
    const body = await parseJson(request, bodySchema);

    const result = await getAdminService().recordTestCredit({
      adminUserId: admin.id,
      userId: id,
      amountMinor: body.amountMinor,
      ip: clientIp(request),
      userAgent: requestUserAgent(request),
    });

    return Response.json({ data: result }, { status: 201 });
  });
}
