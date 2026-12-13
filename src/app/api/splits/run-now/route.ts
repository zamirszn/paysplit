import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handle } from "@/server/http/handler";
import { getSplitService } from "@/server/services/splits";

/**
 * Execute the latest unallocated salary credit manually. The unique
 * salary_credit_id on split_executions makes this safe against duplicates.
 */
export async function POST(request: Request): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const execution = await getSplitService().runNow(user.id);
    return Response.json({ data: { execution } }, { status: 201 });
  });
}
