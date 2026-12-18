/**
 * Live verification for the ZeptoMail SMTP adapter.
 *
 * Connects with the configured credentials and sends one test email through
 * the production adapter. Never prints credentials or the SMTP password.
 *
 * Usage (from the repo root, with SMTP_PASSWORD in .env.local):
 *   pnpm exec tsx --conditions=react-server scripts/live-verify-zeptomail.ts --to you@example.com
 */
import { config } from "dotenv";

config({ path: ".env.local" });
config();

import { zeptoMailAdapterFromEnv } from "../src/server/adapters/zeptomail-smtp";

function argValue(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (!value) throw new Error(`${flag} needs a value`);
  return value;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const to = argValue(args, "--to");
  if (!to) throw new Error("--to <email> is required");

  const adapter = zeptoMailAdapterFromEnv();
  const result = await adapter.send({
    to,
    subject: "PaySplit — SMTP live verification",
    text: "This is a live verification email sent by scripts/live-verify-zeptomail.ts through the PaySplit ZeptoMail SMTP adapter.",
    html: "<p>This is a live verification email sent by <code>scripts/live-verify-zeptomail.ts</code> through the PaySplit ZeptoMail SMTP adapter.</p>",
  });
  console.log("sent:", JSON.stringify({ messageId: result.messageId }));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`live verification failed: ${message}`);
  process.exitCode = 1;
});
