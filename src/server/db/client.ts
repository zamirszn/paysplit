import "server-only";

import { attachDatabasePool } from "@vercel/functions";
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

/**
 * Shared pg pool. Lazy so importing this module never opens a connection.
 *
 * Neon guidance (neon-postgres skill): on Vercel use `pg` (node-postgres) and
 * `attachDatabasePool` so Fluid reuses the pool and releases idle connections
 * cleanly. Connections to Neon carry `sslmode=require` in `DATABASE_URL`; when
 * running against a local Postgres (docker compose / CI) there is no TLS and
 * `sslmode` is absent, which is fine. `PG_SSL=true` can still force TLS on.
 */
export function getPool(): Pool {
  if (!globalForDb.__paysplitPool) {
    const pool = new Pool({
      connectionString: connectionString(),
      max: Number(process.env.PG_POOL_MAX ?? 10),
      // Neon and other managed providers use TLS; keep verification on.
      ssl: process.env.PG_SSL === "true" ? { rejectUnauthorized: true } : undefined,
    });
    // On Vercel Fluid compute, tie idle connection release to the request so
    // pools are not left open between invocations. No-op off Vercel.
    attachDatabasePool(pool);
    globalForDb.__paysplitPool = pool;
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
