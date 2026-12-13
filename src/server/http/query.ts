import type { ZodType } from "zod";

import { ValidationError } from "@/server/services/errors";

/**
 * Validates URL search params at the edge. Unknown params are ignored by zod's
 * default object behaviour; known params are coerced/validated.
 */
export function parseQuery<T>(request: Request, schema: ZodType<T>): T {
  const params = Object.fromEntries(new URL(request.url).searchParams.entries());
  const parsed = schema.safeParse(params);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "_";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    throw new ValidationError("Check the query parameters.", fieldErrors);
  }
  return parsed.data;
}
