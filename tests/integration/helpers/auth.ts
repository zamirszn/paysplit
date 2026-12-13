import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema/auth";
import type { EmailMessage, EmailProvider } from "@/server/ports/email";
import type { VerificationProvider } from "@/server/ports/verification";

export const TEST_HMAC_KEY = Buffer.alloc(32, 1).toString("base64");
export const TEST_ENCRYPTION_KEY = Buffer.alloc(32, 2).toString("base64");

/** Removes all Phase 2 state. TRUNCATE bypasses the append-only row triggers by design. */
export async function resetAuthTables(): Promise<void> {
  await getDb().execute(sql`
    TRUNCATE TABLE
      audit_logs,
      kyc_events,
      kyc_verifications,
      verifications,
      accounts,
      sessions,
      users,
      rate_limits
    CASCADE
  `);
}

export interface CapturedEmail extends EmailMessage {
  messageId: string;
}

export function fakeEmailProvider(): {
  messages: CapturedEmail[];
  provider: EmailProvider;
} {
  const messages: CapturedEmail[] = [];
  return {
    messages,
    provider: {
      async send(message: EmailMessage) {
        const messageId = `test-${messages.length + 1}`;
        messages.push({ ...message, messageId });
        return { messageId };
      },
    },
  };
}

export async function createTestUser(
  overrides: Partial<typeof users.$inferInsert> = {},
): Promise<typeof users.$inferSelect> {
  const id = randomUUID();
  const [row] = await getDb()
    .insert(users)
    .values({
      id,
      name: "Ada Lovelace",
      email: `ada-${id}@example.com`,
      emailVerified: true,
      firstName: "Ada",
      lastName: "Lovelace",
      country: "NG",
      phone: "+2347012345678",
      ...overrides,
    })
    .returning();

  if (!row) throw new Error("failed to create test user");
  return row;
}

export function fakeVerificationProvider(
  overrides: Partial<VerificationProvider> = {},
): VerificationProvider {
  return {
    lookupIdentity: async () => ({ status: "FOUND" }),
    checkLiveness: async () => ({
      status: "PASSED",
      livenessPassed: true,
      faceMatched: true,
      confidence: 99.5,
    }),
    ...overrides,
  };
}

/** Extract the Better Auth session cookie from a Set-Cookie header. */
export function sessionCookieFrom(response: Response): string {
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) throw new Error("response did not set a session cookie");
  const match = setCookie.match(/session_token=([^;,\s]+)/);
  if (!match?.[1]) throw new Error(`no session_token in Set-Cookie: ${setCookie}`);
  return `better-auth.session_token=${match[1]}`;
}
