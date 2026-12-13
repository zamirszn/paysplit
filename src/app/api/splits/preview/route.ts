import { requireUser } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { getSplitService } from "@/server/services/splits";

/** What Run Now would do, without writing anything. */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    return { preview: await getSplitService().preview(user.id) };
  });
}
