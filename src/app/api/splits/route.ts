import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { parseQuery } from "@/server/http/query";
import { getSplitService } from "@/server/services/splits";

const listSplitsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const { limit } = parseQuery(request, listSplitsQuerySchema);
    return {
      executions: await getSplitService().listExecutions(user.id, limit),
    };
  });
}
