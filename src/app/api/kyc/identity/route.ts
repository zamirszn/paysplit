import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { getKycService } from "@/server/services/kyc";

const identitySchema = z.object({
  idType: z.enum(["NIN", "BVN"]),
  idNumber: z
    .string()
    .trim()
    .regex(/^\d{11}$/, "Enter an 11-digit BVN or NIN."),
});

/** Submit a BVN or NIN for provider lookup. Raw identifiers are never stored. */
export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const body = await parseJson(request, identitySchema);
    const kyc = await getKycService().startIdentity(user.id, body);
    return { kyc };
  });
}
