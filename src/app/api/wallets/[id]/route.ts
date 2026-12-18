import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { walletCategoryEnum } from "@/server/db/schema/destinations";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { parseRouteId } from "@/server/http/params";
import { getWalletService } from "@/server/services/wallets";

const minorString = z
  .string()
  .regex(/^\d{1,18}$/, "Enter an amount in minor units.")
  .transform((value) => BigInt(value));

const updateWalletSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  category: z.enum(walletCategoryEnum.enumValues).optional(),
  targetMinor: minorString.nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    return { wallet: await getWalletService().get(user.id, id) };
  });
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    const body = await parseJson(request, updateWalletSchema);
    return { wallet: await getWalletService().update(user.id, id, body) };
  });
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    return { wallet: await getWalletService().archive(user.id, id) };
  });
}
