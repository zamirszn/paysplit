import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { getKycService } from "@/server/services/kyc";

const livenessSchema = z.object({
  /** Base64 selfie captured via getUserMedia; a data: prefix is tolerated. */
  selfieBase64: z.string().min(1, "A selfie is required.").max(8_000_000),
});

/** Complete the liveness + face-match step. The image is never persisted. */
export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const body = await parseJson(request, livenessSchema);
    const kyc = await getKycService().submitLiveness(user.id, body);
    return { kyc };
  });
}
