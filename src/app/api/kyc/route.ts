import { requireUser } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { handle } from "@/server/http/handler";
import { getEligibility } from "@/server/services/eligibility";
import { getKycService } from "@/server/services/kyc";

/** KYC status + next step + eligibility. Does not require provider credentials. */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const kyc = await getKycService().getStatus(user.id);
    const eligibility = await getEligibility(getDb(), user.id);
    return { kyc, eligibility };
  });
}
