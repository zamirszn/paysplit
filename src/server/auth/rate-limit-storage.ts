import { createHash } from "node:crypto";

import type { DbExecutor } from "@/server/db/types";
import { consumeRateLimit } from "@/server/security/rate-limit";

export interface AuthRateLimitRule {
  window: number;
  max: number;
}

export interface AuthRateLimitDecision {
  allowed: boolean;
  retryAfter: number | null;
}

export interface AuthRateLimitStorage {
  consume(key: string, rule: AuthRateLimitRule): Promise<AuthRateLimitDecision>;
}

/**
 * Hashes Better Auth's `ip|path` rate-limit key so the `rate_limits` table
 * never stores raw client IPs and keys stay well under the 200-char limit.
 */
export function hashAuthRateLimitKey(key: string): string {
  return `auth:${createHash("sha256").update(key).digest("hex")}`;
}

/**
 * Postgres-backed Better Auth rate-limit storage shared across serverless
 * instances (replaces the per-process memory store).
 */
export function createPostgresAuthRateLimitStorage(
  executor: DbExecutor,
): AuthRateLimitStorage {
  return {
    async consume(key, rule) {
      const result = await consumeRateLimit(executor, hashAuthRateLimitKey(key), {
        limit: rule.max,
        windowSeconds: rule.window,
      });
      return {
        allowed: result.allowed,
        retryAfter: result.allowed ? null : result.retryAfterSeconds,
      };
    },
  };
}
