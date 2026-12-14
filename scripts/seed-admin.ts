import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";

import { accounts, users } from "../src/server/db/schema/auth";
import { writeAuditLog } from "../src/server/audit/log";
import { closeDb, getDb } from "../src/server/db/client";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_INITIAL_PASSWORD;
  const firstName = process.env.ADMIN_FIRST_NAME?.trim() || "PaySplit";
  const lastName = process.env.ADMIN_LAST_NAME?.trim() || "Admin";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set ADMIN_EMAIL to a valid email address.");
  }
  if (!password || password.length < 12) {
    throw new Error("Set ADMIN_INITIAL_PASSWORD to at least 12 characters.");
  }

  const db = getDb();
  const passwordHash = await hashPassword(password);

  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  const userId = await db.transaction(async (tx) => {
    let id: string;
    if (existing) {
      const [updated] = await tx
        .update(users)
        .set({
          role: "admin",
          emailVerified: true,
          firstName,
          lastName,
          name: `${firstName} ${lastName}`,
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
          name: `${firstName} ${lastName}`,
          firstName,
          lastName,
          role: "admin",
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

    await writeAuditLog(tx, {
      action: "admin.seeded",
      actorRole: "system",
      entityType: "user",
      entityId: id,
      metadata: { email, created: !existing },
    });

    return id;
  });

  console.log(`Admin ready: ${email} (user ${userId}). Change the password after first sign-in.`);
  await closeDb();
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await closeDb();
  process.exit(1);
});
