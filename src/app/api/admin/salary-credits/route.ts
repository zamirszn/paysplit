import { z } from "zod";

import { requireAdmin } from "@/server/auth/session";
import { handle } from "@/server/http/handler";
import { parseQuery } from "@/server/http/query";
import { getAdminService } from "@/server/services/admin";

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD");

const querySchema = z.object({
  q: z.string().trim().max(120).optional(),
  userId: z.string().uuid().optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

/** Platform-wide salary credit history (FR-31). */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    await requireAdmin(request);
    const query = parseQuery(request, querySchema);

    const from = query.from ? new Date(`${query.from}T00:00:00+01:00`) : undefined;
    const to = query.to ? new Date(`${query.to}T23:59:59.999+01:00`) : undefined;

    return getAdminService().listSalaryCredits({
      ...(query.q ? { q: query.q } : {}),
      ...(query.userId ? { userId: query.userId } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      ...(query.page ? { page: query.page } : {}),
      ...(query.pageSize ? { pageSize: query.pageSize } : {}),
    });
  });
}
