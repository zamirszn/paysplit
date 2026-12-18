import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { beneficiaryCategoryEnum } from "@/server/db/schema/destinations";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { parseQuery } from "@/server/http/query";
import { getBeneficiaryService } from "@/server/services/beneficiaries";

const createBeneficiarySchema = z.object({
  name: z.string().trim().min(1).max(80),
  category: z.enum(beneficiaryCategoryEnum.enumValues),
  bankCode: z.string().trim().min(1),
  accountNumber: z.string().trim().regex(/^\d{10}$/, "Enter a 10-digit account number."),
  narration: z.string().trim().max(100).nullable().optional(),
});

const listBeneficiariesQuerySchema = z.object({
  includeArchived: z.enum(["true", "false"]).optional(),
});

export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const query = parseQuery(request, listBeneficiariesQuerySchema);
    return {
      beneficiaries: await getBeneficiaryService().list(user.id, {
        includeArchived: query.includeArchived === "true",
      }),
    };
  });
}

export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const body = await parseJson(request, createBeneficiarySchema);
    const beneficiary = await getBeneficiaryService().create(user.id, body);
    return Response.json({ data: { beneficiary } }, { status: 201 });
  });
}
