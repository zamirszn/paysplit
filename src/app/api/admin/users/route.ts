import { z } from "zod";

import { requireAdmin } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { parseQuery } from "@/server/http/query";
import { getAdminService } from "@/server/services/admin";

const querySchema = z.object({
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

/** Searchable user list with verification and pay-in eligibility (FR-30). */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    await requireAdmin(request);
    const query = parseQuery(request, querySchema);
    return getAdminService().listUsers(query);
  });
}
