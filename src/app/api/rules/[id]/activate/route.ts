import { requireUser } from "@/server/auth/session";
import { assertSameOrigin, handle } from "@/server/http/handler";
import { parseRouteId } from "@/server/http/params";
import { getRuleService } from "@/server/services/rules";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context): Promise<Response> {
  return handle(request, async () => {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const id = await parseRouteId(context);
    return { rule: await getRuleService().activate(user.id, id) };
  });
}
