import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { splitMethodEnum } from "@/server/db/schema/destinations";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { parseRouteId } from "@/server/http/params";
import { getRuleService } from "@/server/services/rules";

const minorString = z
  .string()
  .regex(/^\d{1,18}$/, "Enter an amount in minor units.")
  .transform((value) => BigInt(value));

const updateRuleSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  method: z.enum(splitMethodEnum.enumValues).optional(),
  fixedMinor: minorString.nullable().optional(),
  percentBps: z.number().int().min(1).max(10_000).nullable().optional(),
  priority: z.number().int().min(1).max(10).optional(),
});

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    return { rule: await getRuleService().get(user.id, id) };
  });
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    const body = await parseJson(request, updateRuleSchema);
    return { rule: await getRuleService().update(user.id, id, body) };
  });
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    return { rule: await getRuleService().remove(user.id, id) };
  });
}
