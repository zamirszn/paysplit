import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { getRuleService } from "@/server/services/rules";

const reorderSchema = z.object({
  ruleIds: z.array(z.string().uuid()).min(1).max(10),
});

/** Assigns priority 1..n in the given order. */
export async function PUT(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const body = await parseJson(request, reorderSchema);
    return { rules: await getRuleService().reorder(user.id, body.ruleIds) };
  });
}
