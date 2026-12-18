import { requireUser } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { parseRouteId } from "@/server/http/params";
import { getSplitService } from "@/server/services/splits";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    return { execution: await getSplitService().getExecution(user.id, id) };
  });
}
