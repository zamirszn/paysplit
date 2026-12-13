import { eq } from "drizzle-orm";

import { requireUser } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema/auth";
import { handle } from "@/server/http/handler";
import { nextSalaryDate, nextSplitDate } from "@/core/schedule";

/** Expected salary/split dates. Informational only; splits are event-driven. */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const [row] = await getDb()
      .select({ expectedSalaryDay: users.expectedSalaryDay })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);

    const day = row?.expectedSalaryDay ?? null;
    if (day === null) {
      return { expectedSalaryDay: null, nextSalaryDate: null, nextSplitDate: null };
    }

    const now = new Date();
    return {
      expectedSalaryDay: day,
      nextSalaryDate: nextSalaryDate(day, now),
      nextSplitDate: nextSplitDate(day, now),
    };
  });
}
