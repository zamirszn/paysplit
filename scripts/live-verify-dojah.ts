/**
 * Live verification for the Dojah adapter against the real sandbox API.
 *
 * Read-only: identity lookups and liveness/selfie checks do not move money.
 * Never prints credentials, BVN/NIN values, or raw selfie data.
 *
 * Usage (from the repo root, with DOJAH_APP_ID + DOJAH_SECRET_KEY in .env.local):
 *   pnpm exec tsx --conditions=react-server scripts/live-verify-dojah.ts
 *   pnpm exec tsx --conditions=react-server scripts/live-verify-dojah.ts --nin 70123456789
 *   pnpm exec tsx --conditions=react-server scripts/live-verify-dojah.ts --bvn 22222222222 --selfie path/to/selfie.jpg
 *   pnpm exec tsx --conditions=react-server scripts/live-verify-dojah.ts --lookup-only
 *
 * (`--conditions=react-server` lets the `server-only` guard resolve to the
 * server entry outside Next.js; never import these server modules from a client.)
 */
import { readFileSync } from "node:fs";
import { config } from "dotenv";

config({ path: ".env.local" });
config();

import { createDojahAdapter } from "../src/server/adapters/dojah";

/** 1x1 white JPEG, used only when no --selfie file is supplied. */
const PLACEHOLDER_JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set (add it to .env.local).`);
  return value;
}

function argValue(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (!value) throw new Error(`${flag} needs a value`);
  return value;
}

function summarise(result: Record<string, unknown>): string {
  return JSON.stringify(result);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const idType = args.includes("--bvn") ? "BVN" : "NIN";
  const idNumber = argValue(args, "--bvn") ?? argValue(args, "--nin") ?? (idType === "BVN" ? "22222222222" : "70123456789");

  const selfiePath = argValue(args, "--selfie");
  const selfieBase64 = selfiePath
    ? readFileSync(selfiePath).toString("base64")
    : PLACEHOLDER_JPEG_BASE64;

  const provider = createDojahAdapter({
    baseUrl: required("DOJAH_BASE_URL"),
    appId: required("DOJAH_APP_ID"),
    secretKey: required("DOJAH_SECRET_KEY"),
  });

  console.log(`environment: ${required("DOJAH_BASE_URL")}`);
  console.log(`identity: ${idType} (value hidden, ${idNumber.length} digits)`);

  const lookup = await provider.lookupIdentity({ idType, idNumber });
  console.log("lookupIdentity:", summarise(lookup as unknown as Record<string, unknown>));

  if (args.includes("--lookup-only")) return;

  if (!selfiePath) {
    console.log("note: no --selfie supplied; using a 1x1 placeholder JPEG (liveness will likely fail).");
  }
  const liveness = await provider.checkLiveness({ idType, idNumber, selfieBase64 });
  console.log("checkLiveness:", summarise(liveness as unknown as Record<string, unknown>));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`live verification failed: ${message}`);
  process.exitCode = 1;
});
