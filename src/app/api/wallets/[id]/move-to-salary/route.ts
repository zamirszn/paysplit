import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { parseRouteId } from "@/server/http/params";
import { getWalletService } from "@/server/services/wallets";

const moveSchema = z.object({
  amountMinor: z
    .string()
    .regex(/^\d{1,18}$/, "Enter an amount in minor units.")
    .transform((value) => BigInt(value)),
});

type Context = { params: Promise<{ id: string }> };

/** Move wallet funds back to the user's salary account (internal ledger move). */
export async function POST(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    const body = await parseJson(request, moveSchema);
    const idempotencyKey = request.headers.get("idempotency-key") ?? "";

    return getWalletService().moveToSalary(user.id, id, body.amountMinor, idempotencyKey);
  });
}
