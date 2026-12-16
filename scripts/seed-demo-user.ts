/**
 * Local demo fixture: create (or reset) a verified customer account so the
 * authenticated Playwright specs and a demo recording can sign in without the
 * provider email flow.
 *
 * This is test data, not a product feature: the email is marked verified
 * directly in the database and no provider is called. Never run it against a
 * production database.
 *
 * Usage:
 *   DEMO_EMAIL=demo@paysplit.local DEMO_PASSWORD='<12+ chars>' pnpm seed:demo
 * Then run Playwright with E2E_EMAIL / E2E_PASSWORD set to the same values.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";

import { accounts, users } from "../src/server/db/schema/auth";
import { closeDb, getDb } from "../src/server/db/client";

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed a pre-verified demo user in production.");
  }

  const email = process.env.DEMO_EMAIL?.trim().toLowerCase();
  const password = process.env.DEMO_PASSWORD;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set DEMO_EMAIL to a valid email address.");
  }
  if (!password || password.length < 12) {
    throw new Error("Set DEMO_PASSWORD to at least 12 characters.");
  }

  const db = getDb();
  const passwordHash = await hashPassword(password);

  const userId = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(users).where(eq(users.email, email)).limit(1);

    let id: string;
    if (existing) {
      const [updated] = await tx
        .update(users)
        .set({
          role: "user",
          emailVerified: true,
          firstName: "Demo",
          lastName: "Customer",
          name: "Demo Customer",
          status: "active",
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      id = updated!.id;
    } else {
      const [created] = await tx
        .insert(users)
        .values({
          email,
          name: "Demo Customer",
          firstName: "Demo",
          lastName: "Customer",
          role: "user",
          emailVerified: true,
          status: "active",
          timezone: "Africa/Lagos",
        })
        .returning();
      id = created!.id;
    }

    await tx
      .insert(accounts)
      .values({
        userId: id,
        providerId: "credential",
        accountId: id,
        password: passwordHash,
      })
      .onConflictDoUpdate({
        target: [accounts.providerId, accounts.accountId],
        set: { password: passwordHash, updatedAt: new Date() },
      });

    return id;
  });

  console.log(`Demo customer ready: ${email} (user ${userId}). Pre-verified local fixture — do not use in production.`);
  await closeDb();
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await closeDb();
  process.exit(1);
});
