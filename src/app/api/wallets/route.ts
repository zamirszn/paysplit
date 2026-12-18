import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { walletCategoryEnum } from "@/server/db/schema/destinations";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { parseQuery } from "@/server/http/query";
import { getWalletService } from "@/server/services/wallets";

const minorString = z
  .string()
  .regex(/^\d{1,18}$/, "Enter an amount in minor units.")
  .transform((value) => BigInt(value));

const createWalletSchema = z.object({
  name: z.string().trim().min(1).max(80),
  category: z.enum(walletCategoryEnum.enumValues),
  targetMinor: minorString.nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

const listWalletsQuerySchema = z.object({
  includeArchived: z.enum(["true", "false"]).optional(),
});

export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const query = parseQuery(request, listWalletsQuerySchema);
    return {
      wallets: await getWalletService().list(user.id, {
        includeArchived: query.includeArchived === "true",
      }),
    };
  });
}

export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const body = await parseJson(request, createWalletSchema);
    const wallet = await getWalletService().create(user.id, body);
    return Response.json({ data: { wallet } }, { status: 201 });
  });
}
