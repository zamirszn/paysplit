import { fileURLToPath } from "node:url";

import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/**
 * Runs once per integration test run: applies SQL migrations to a real
 * Postgres (docker compose `db` locally, Neon in CI).
 */
export default async function globalSetup(): Promise<void> {
  config({ path: ".env.local" });
  config({ path: ".env" });

  // Migrations run over the direct/unpooled connection when one is provided
  // (Neon pools via PgBouncer in transaction mode, which migrations should
  // not use). Local Postgres and CI set both, so this is a no-op there.
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Start `docker compose up -d db` and create .env.local.");
  }

  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL("../../src/server/db/migrations", import.meta.url)),
    });
  } finally {
    await pool.end();
  }
}
