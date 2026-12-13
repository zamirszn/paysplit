import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { splitMethodEnum, splitRuleStatusEnum } from "@/server/db/schema/destinations";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { getRuleService } from "@/server/services/rules";

const minorString = z
  .string()
  .regex(/^\d{1,18}$/, "Enter an amount in minor units.")
  .transform((value) => BigInt(value));

const createRuleSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    destinationType: z.enum(["WALLET", "BENEFICIARY"]),
    walletId: z.string().uuid().optional(),
    beneficiaryId: z.string().uuid().optional(),
    method: z.enum(splitMethodEnum.enumValues),
    fixedMinor: minorString.optional(),
    percentBps: z.number().int().min(1).max(10_000).optional(),
    priority: z.number().int().min(1).max(10),
  })
  .refine(
    (data) =>
      data.destinationType === "WALLET" ? Boolean(data.walletId) : Boolean(data.beneficiaryId),
    { path: ["destination"], message: "Choose a destination of the selected type." },
  );

export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const statusParam = new URL(request.url).searchParams.get("status");
    const status = statusParam
      ? splitRuleStatusEnum.enumValues.find((value) => value === statusParam)
      : undefined;
    return { rules: await getRuleService().list(user.id, status ? { status } : {}) };
  });
}

export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const body = await parseJson(request, createRuleSchema);
    const rule = await getRuleService().create(user.id, body);
    return Response.json({ data: { rule } }, { status: 201 });
  });
}
