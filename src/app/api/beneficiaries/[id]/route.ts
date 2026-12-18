import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { beneficiaryCategoryEnum } from "@/server/db/schema/destinations";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { parseRouteId } from "@/server/http/params";
import { getBeneficiaryService } from "@/server/services/beneficiaries";

const updateBeneficiarySchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  category: z.enum(beneficiaryCategoryEnum.enumValues).optional(),
  bankCode: z.string().trim().min(1).optional(),
  accountNumber: z.string().trim().regex(/^\d{10}$/).optional(),
  narration: z.string().trim().max(100).nullable().optional(),
});

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    return { beneficiary: await getBeneficiaryService().get(user.id, id) };
  });
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    const body = await parseJson(request, updateBeneficiarySchema);
    return { beneficiary: await getBeneficiaryService().update(user.id, id, body) };
  });
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    return { beneficiary: await getBeneficiaryService().archive(user.id, id) };
  });
}
