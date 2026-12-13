import { requireUser } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { getSplitService } from "@/server/services/splits";

export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const limit = Number(new URL(request.url).searchParams.get("limit") ?? "50");
    return {
      executions: await getSplitService().listExecutions(
        user.id,
        Number.isFinite(limit) ? limit : 50,
      ),
    };
  });
}
