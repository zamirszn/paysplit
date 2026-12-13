import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { handle } from "@/server/http/handler";
import { parseQuery } from "@/server/http/query";
import { consumeRateLimit } from "@/server/security/rate-limit";
import { RateLimitError } from "@/server/services/errors";
import { getStatementService } from "@/server/services/statements";

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD");

const querySchema = z.object({
  from: dateOnly,
  to: dateOnly,
  format: z.enum(["csv", "pdf"]).default("csv"),
});

/** FR-23 account statement in CSV or PDF; totals reconcile with the rows shown. */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const query = parseQuery(request, querySchema);

    const limited = await consumeRateLimit(getDb(), `statements:${user.id}`, {
      limit: 20,
      windowSeconds: 60 * 60,
    });
    if (!limited.allowed) throw new RateLimitError(limited.retryAfterSeconds);

    const result = await getStatementService().generate(user.id, query);

    return new Response(
      typeof result.body === "string" ? result.body : Buffer.from(result.body),
      {
        status: 200,
        headers: {
          "content-type": result.contentType,
          "content-disposition": `attachment; filename="${result.filename}"`,
          "cache-control": "no-store",
        },
      },
    );
  });
}
