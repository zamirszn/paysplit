import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import {
  assertSameOrigin,
  clientIp,
  handle,
  parseJson,
  requestUserAgent,
} from "@/server/http/handler";
import { getEligibility } from "@/server/services/eligibility";
import { getProfileService } from "@/server/services/profile";

const profileSchema = z.object({
  country: z.string().trim().length(2, "Use a two-letter country code."),
  phone: z.string().trim().min(7, "Enter your phone number.").max(20),
});

/** Set country + phone. KYC cannot start until this is saved. */
export async function PUT(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const body = await parseJson(request, profileSchema);

    const profile = await getProfileService().updateProfile(user.id, body, {
      ip: clientIp(request),
      userAgent: requestUserAgent(request),
    });
    const eligibility = await getEligibility(getDb(), user.id);

    return { profile, eligibility };
  });
}
