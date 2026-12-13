import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "@/server/db/schema";

export type AppDb = NodePgDatabase<typeof schema>;

interface DbGlobal {
  __paysplitPool?: Pool;
  __paysplitDb?: AppDb;
}

const globalForDb = globalThis as unknown as DbGlobal;

function connectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and configure it.");
  }
  return url;
}

/** Shared pg pool. Lazy so importing this module never opens a connection. */
export function getPool(): Pool {
  if (!globalForDb.__paysplitPool) {
    globalForDb.__paysplitPool = new Pool({
      connectionString: connectionString(),
      max: Number(process.env.PG_POOL_MAX ?? 10),
      // Neon and other managed providers use TLS; keep verification on.
      ssl: process.env.PG_SSL === "true" ? { rejectUnauthorized: true } : undefined,
    });
  }
  return globalForDb.__paysplitPool;
}

/** Drizzle client bound to the shared pool (reused across Next.js HMR reloads). */
export function getDb(): AppDb {
  if (!globalForDb.__paysplitDb) {
    globalForDb.__paysplitDb = drizzle(getPool(), { schema });
  }
  return globalForDb.__paysplitDb;
}

/** Close the pool. Used by tests and one-off scripts. */
export async function closeDb(): Promise<void> {
  if (globalForDb.__paysplitPool) {
    await globalForDb.__paysplitPool.end();
    globalForDb.__paysplitPool = undefined;
    globalForDb.__paysplitDb = undefined;
  }
}
