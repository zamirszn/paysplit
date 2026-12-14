import { requireAdmin } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { getAdminService } from "@/server/services/admin";

type Context = { params: Promise<{ id: string }> };

/** Full user view: profile, eligibility, salary account, destinations, rules and history. */
export async function GET(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    await requireAdmin(request);
    const { id } = await context.params;
    return { user: await getAdminService().getUserDetail(id) };
  });
}
