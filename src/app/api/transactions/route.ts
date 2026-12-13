import { z } from "zod";

import { requireUser } from "@/server/auth/session";
import { lagosDateRange, lagosDateStartUtc } from "@/core/time";
import { handle } from "@/server/http/handler";
import { parseQuery } from "@/server/http/query";
import { ValidationError } from "@/server/services/errors";
import {
  getTransactionService,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
} from "@/server/services/transactions";

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD");

const querySchema = z.object({
  type: z.enum(TRANSACTION_TYPES).optional(),
  status: z.enum(TRANSACTION_STATUSES).optional(),
  walletId: z.string().uuid().optional(),
  beneficiaryId: z.string().uuid().optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  q: z.string().trim().max(120).optional(),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

function rangeFrom(from?: string, to?: string): { from?: Date; to?: Date } {
  try {
    if (from && to) {
      const range = lagosDateRange(from, to);
      return { from: range.from, to: range.to };
    }
    return {
      ...(from ? { from: lagosDateStartUtc(from) } : {}),
      ...(to ? { to: lagosDateRange(to, to).to } : {}),
    };
  } catch {
    throw new ValidationError("Choose a valid date range.", {
      from: ["must be a valid date on or before the end date"],
    });
  }
}

/** Unified ledger-derived transaction feed (FR-22). */
export async function GET(request: Request): Promise<Response> {
  return handle(request, async () => {
    const user = await requireUser(request);
    const query = parseQuery(request, querySchema);
    const dates = rangeFrom(query.from, query.to);

    return getTransactionService().list(user.id, {
      ...(query.type ? { type: query.type } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.walletId ? { walletId: query.walletId } : {}),
      ...(query.beneficiaryId ? { beneficiaryId: query.beneficiaryId } : {}),
      ...dates,
      ...(query.q ? { q: query.q } : {}),
      ...(query.cursor ? { cursor: query.cursor } : {}),
      ...(query.limit ? { limit: query.limit } : {}),
    });
  });
}
