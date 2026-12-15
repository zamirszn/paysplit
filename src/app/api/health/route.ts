import { sql } from "drizzle-orm";

import { getDb } from "@/server/db/client";

/**
 * Liveness/readiness probe for the host and uptime checks.
 *
 * Leaks nothing: no version string, no connection details, no env values.
 * The database round-trip is the only real dependency worth checking — the app
 * is useless without it, and a static "ok" would hide that.
 */
export async function GET(): Promise<Response> {
  let database: "ok" | "unavailable" = "ok";
  try {
    await getDb().execute(sql`SELECT 1`);
  } catch {
    database = "unavailable";
  }

  const healthy = database === "ok";
  return Response.json(
    { status: healthy ? "ok" : "degraded", database },
    {
      status: healthy ? 200 : 503,
      headers: { "cache-control": "no-store" },
    },
  );
}
