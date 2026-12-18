import { z } from "zod";

import { ValidationError } from "@/server/services/errors";

/** Shared UUID schema for dynamic route parameters and related ids. */
export const uuidSchema = z.string().uuid();

/**
 * Validates a single dynamic route parameter (defaults to `id`) so malformed
 * ids fail at the edge with the standard 400 validation envelope instead of
 * reaching Postgres and surfacing a 500.
 */
export function parseUuidParam(value: string, field = "id"): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new ValidationError("Check the URL parameters.", {
      [field]: ["Enter a valid id."],
    });
  }
  return parsed.data;
}

/** Resolves and validates `context.params.id` for Next.js route handlers. */
export async function parseRouteId(context: {
  params: Promise<{ id: string }>;
}): Promise<string> {
  const { id } = await context.params;
  return parseUuidParam(id);
}
