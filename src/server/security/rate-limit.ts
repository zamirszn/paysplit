import "server-only";

import { sql } from "drizzle-orm";

import type { DbExecutor } from "@/server/db/types";

export interface RateLimitRule {
  /** Maximum requests allowed in one window. */
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Atomic fixed-window limiter stored in Postgres. Safe across serverless
 * instances: the UPSERT both starts a window and increments it in one
 * statement. Keys must not contain PII.
 */
export async function consumeRateLimit(
  executor: DbExecutor,
  key: string,
  rule: RateLimitRule,
): Promise<RateLimitResult> {
  if (typeof key !== "string" || key.trim().length === 0 || key.length > 200) {
    throw new RangeError("rate-limit key must be 1-200 characters");
  }
  if (!Number.isInteger(rule.limit) || rule.limit < 1) {
    throw new RangeError("rate-limit limit must be a positive integer");
  }
  if (!Number.isInteger(rule.windowSeconds) || rule.windowSeconds < 1) {
    throw new RangeError("rate-limit window must be a positive integer");
  }

  const result = await executor.execute<{ count: number; retry_after: number }>(sql`
    WITH win AS (
      SELECT to_timestamp(
        floor(extract(epoch FROM now()) / ${rule.windowSeconds}::double precision)
        * ${rule.windowSeconds}::double precision
      ) AS window_start
    )
    INSERT INTO rate_limits (key, window_start, count)
    SELECT ${key}, win.window_start, 1 FROM win
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN rate_limits.window_start = EXCLUDED.window_start THEN rate_limits.count + 1
        ELSE 1
      END,
      window_start = EXCLUDED.window_start
    RETURNING
      count,
      GREATEST(
        1,
        ceil(extract(epoch FROM (
          window_start + make_interval(secs => ${rule.windowSeconds}::double precision) - now()
        )))
      )::int AS retry_after
  `);

  const row = result.rows[0];
  const count = Number(row?.count ?? 0);
  const allowed = count <= rule.limit;
  return {
    allowed,
    limit: rule.limit,
    remaining: Math.max(0, rule.limit - count),
    retryAfterSeconds: allowed ? 0 : Math.max(1, Number(row?.retry_after ?? rule.windowSeconds)),
  };
}
