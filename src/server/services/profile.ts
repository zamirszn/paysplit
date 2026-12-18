import "server-only";

import { eq } from "drizzle-orm";

import { writeAuditLog } from "@/server/audit/log";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema/auth";
import type { AppDb } from "@/server/db/types";
import { consumeRateLimit } from "@/server/security/rate-limit";
import { NotFoundError, RateLimitError, ValidationError } from "@/server/services/errors";

export interface ProfileUpdateInput {
  country: string;
  phone: string;
}

export interface ProfileView {
  id: string;
  email: string;
  name: string;
  firstName: string;
  lastName: string;
  emailVerified: boolean;
  country: string | null;
  phone: string | null;
  timezone: string;
  role: string;
  expectedSalaryDay: number | null;
  createdAt: string;
}

const COUNTRY_RE = /^[A-Z]{2}$/;

/**
 * Normalises a phone number. Nigeria accepts 070… / 234… / +234… and stores
 * E.164 (+234 + the 10-digit national number). Other countries must be E.164.
 */
export function normalizePhone(country: string, phone: string): string {
  const cleaned = phone.trim().replaceAll(/[\s().-]/g, "");
  if (country === "NG") {
    let national: string;
    if (cleaned.startsWith("+234")) national = cleaned.slice(4);
    else if (cleaned.startsWith("234")) national = cleaned.slice(3);
    else if (cleaned.startsWith("0")) national = cleaned.slice(1);
    else national = cleaned;

    if (!/^[789]\d{9}$/.test(national)) {
      throw new ValidationError("Enter a valid Nigerian mobile number.", {
        phone: ["must be a valid Nigerian mobile number"],
      });
    }
    return `+234${national}`;
  }

  if (!/^\+[1-9]\d{6,14}$/.test(cleaned)) {
    throw new ValidationError("Enter the phone number in international format (e.g. +1234567890).", {
      phone: ["must be E.164 format"],
    });
  }
  return cleaned;
}

function toProfileView(row: typeof users.$inferSelect): ProfileView {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    firstName: row.firstName,
    lastName: row.lastName,
    emailVerified: row.emailVerified,
    country: row.country,
    phone: row.phone,
    timezone: row.timezone,
    role: row.role,
    expectedSalaryDay: row.expectedSalaryDay,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createProfileService(db: AppDb) {
  return {
    async getProfile(userId: string): Promise<ProfileView> {
      const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!row) throw new NotFoundError("Profile not found.");
      return toProfileView(row);
    },

    async updateProfile(
      userId: string,
      input: ProfileUpdateInput,
      context: { ip?: string; userAgent?: string } = {},
    ): Promise<ProfileView> {
      const country = input.country.trim().toUpperCase();
      if (!COUNTRY_RE.test(country)) {
        throw new ValidationError("Choose a valid country.", {
          country: ["must be a two-letter country code"],
        });
      }
      const phone = normalizePhone(country, input.phone);

      const limited = await consumeRateLimit(db, `profile:update:${userId}`, {
        limit: 20,
        windowSeconds: 60 * 60,
      });
      if (!limited.allowed) throw new RateLimitError(limited.retryAfterSeconds);

      const [updated] = await db
        .update(users)
        .set({ country, phone, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();

      if (!updated) throw new NotFoundError("Profile not found.");

      await writeAuditLog(db, {
        action: "profile.updated",
        actorUserId: userId,
        actorRole: "user",
        entityType: "user",
        entityId: userId,
        ip: context.ip,
        userAgent: context.userAgent,
        // Country only: phone is PII and must not enter the audit log.
        metadata: { country },
      });

      return toProfileView(updated);
    },

    /**
     * Store the expected salary day (1-31). This is display/planning metadata
     * only: it never schedules or triggers a split (splits are event-driven).
     */
    async updateSalaryDay(
      userId: string,
      expectedSalaryDay: number,
      context: { ip?: string; userAgent?: string } = {},
    ): Promise<ProfileView> {
      if (!Number.isInteger(expectedSalaryDay) || expectedSalaryDay < 1 || expectedSalaryDay > 31) {
        throw new ValidationError("Choose a day between 1 and 31.", {
          expectedSalaryDay: ["must be between 1 and 31"],
        });
      }

      const limited = await consumeRateLimit(db, `profile:salary-day:${userId}`, {
        limit: 20,
        windowSeconds: 60 * 60,
      });
      if (!limited.allowed) throw new RateLimitError(limited.retryAfterSeconds);

      const [updated] = await db
        .update(users)
        .set({ expectedSalaryDay, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();

      if (!updated) throw new NotFoundError("Profile not found.");

      await writeAuditLog(db, {
        action: "profile.salary_day.updated",
        actorUserId: userId,
        actorRole: "user",
        entityType: "user",
        entityId: userId,
        ip: context.ip,
        userAgent: context.userAgent,
        metadata: { expectedSalaryDay },
      });

      return toProfileView(updated);
    },
  };
}

let defaultProfileService: ReturnType<typeof createProfileService> | undefined;

export function getProfileService(): ReturnType<typeof createProfileService> {
  defaultProfileService ??= createProfileService(getDb());
  return defaultProfileService;
}
