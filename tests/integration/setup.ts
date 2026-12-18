import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and configure it.");
}

// Deterministic test-only secrets. Never used outside automated tests.
process.env.BETTER_AUTH_SECRET ??= "test-secret-".padEnd(40, "x");
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";
process.env.APP_URL ??= "http://localhost:3000";
process.env.HMAC_KEY ??= Buffer.alloc(32, 1).toString("base64");
process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 2).toString("base64");

// Integration tests run against local Postgres only and must never reach a
// real payment provider. Webhook/provider tests inject fakes through
// setPaymentProviderForTests; everything else must fail closed as unconfigured.
delete process.env.HEPAID_SECRET_KEY;
