import { requireUser } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { getDashboardService } from "@/server/services/dashboard";

/** FR-21 read model. Every value is derived from the ledger and split records. */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    return { dashboard: await getDashboardService().get(user.id) };
  });
}
