import { requireUser } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { parseRouteId } from "@/server/http/params";
import { getTransactionService } from "@/server/services/transactions";

type Context = { params: Promise<{ id: string }> };

/** FR-23 transaction detail. Other users' ids return 404. */
export async function GET(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    return { transaction: await getTransactionService().get(user.id, id) };
  });
}
