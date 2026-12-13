import type { ExtractTablesWithRelations } from "drizzle-orm";
import type { NodePgDatabase, NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgTransaction } from "drizzle-orm/pg-core";

import * as schema from "@/server/db/schema";

export type AppDb = NodePgDatabase<typeof schema>;
export type DbTransaction = PgTransaction<
  NodePgQueryResultHKT,
  typeof schema,
  ExtractTablesWithRelations<typeof schema>
>;

/** Any executor usable inside a transaction: the client or an open tx handle. */
export type DbExecutor = Pick<AppDb, "select" | "insert" | "execute">;

/** True for Postgres unique-violation errors (code 23505), even when wrapped. */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    if (typeof current === "object" && "code" in current && current.code === "23505") {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** True for Postgres check-violation errors (code 23514). */
export function isCheckViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    if (typeof current === "object" && "code" in current && current.code === "23514") {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
