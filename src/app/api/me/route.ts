import { requireUser } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { handle } from "@/server/http/handler";
import { getEligibility } from "@/server/services/eligibility";
import { getProfileService } from "@/server/services/profile";

/** Current user profile + derived onboarding/KYC eligibility. */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const profile = await getProfileService().getProfile(user.id);
    const eligibility = await getEligibility(getDb(), user.id);
    return { profile, eligibility };
  });
}
