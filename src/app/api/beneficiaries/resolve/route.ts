import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handle, parseJson } from "@/server/http/handler";
import { getBeneficiaryService } from "@/server/services/beneficiaries";

const resolveSchema = z.object({
  bankCode: z.string().trim().min(1),
  accountNumber: z.string().trim().regex(/^\d{10}$/, "Enter a 10-digit account number."),
});

/** Name enquiry. Nothing is persisted; the user confirms the returned name. */
export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const body = await parseJson(request, resolveSchema);
    return { account: await getBeneficiaryService().resolve(user.id, body) };
  });
}
