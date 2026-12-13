import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import {
  assertSameOrigin,
  clientIp,
  handle,
  parseJson,
  requestUserAgent,
} from "@/server/http/handler";
import { getProfileService } from "@/server/services/profile";

const salaryDaySchema = z.object({
  expectedSalaryDay: z.number().int().min(1).max(31),
});

/** Expected salary day is planning metadata; it never triggers a split. */
export async function PUT(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const body = await parseJson(request, salaryDaySchema);

    const profile = await getProfileService().updateSalaryDay(
      user.id,
      body.expectedSalaryDay,
      { ip: clientIp(request), userAgent: requestUserAgent(request) },
    );

    return { profile };
  });
}
