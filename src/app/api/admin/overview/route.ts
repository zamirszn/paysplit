import { requireAdmin } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { getAdminService } from "@/server/services/admin";

/** Platform overview aggregates (FR-30). Admin-only. */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    await requireAdmin(request);
    return { overview: await getAdminService().overview() };
  });
}
