import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { env } from "@/server/config/env";
import { getLogger } from "@/server/logging/logger";
import { zeptoMailAdapterFromEnv } from "@/server/adapters/zeptomail-smtp";
import { writeAuditLog } from "@/server/audit/log";
import { getDb } from "@/server/db/client";
import {
  accounts,
  sessions,
  users,
  verifications,
} from "@/server/db/schema/auth";
import type { AppDb } from "@/server/db/types";
import { passwordResetTemplate, verifyEmailTemplate } from "@/server/email/templates";
import type { EmailProvider } from "@/server/ports/email";

export interface CreateAuthOptions {
  db?: AppDb;
  emailProvider?: EmailProvider;
  secret?: string;
  baseUrl?: string;
  requireEmailVerification?: boolean;
}

/**
 * Better Auth instance factory. Tests pass a fake EmailProvider; production
 * uses the ZeptoMail SMTP adapter. Branded emails/tokens never enter logs.
 */
export function createAuth(options: CreateAuthOptions = {}) {
  const config = env();
  const db = options.db ?? getDb();
  const emailProvider = options.emailProvider ?? zeptoMailAdapterFromEnv();
  const baseUrl = options.baseUrl ?? config.BETTER_AUTH_URL ?? config.APP_URL;
  const requireEmailVerification = options.requireEmailVerification ?? true;

  return betterAuth({
    appName: "PaySplit",
    secret: options.secret ?? config.BETTER_AUTH_SECRET,
    baseURL: baseUrl,
    trustedOrigins: [config.APP_URL],

    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
      },
    }),

    advanced: {
      database: { generateId: "uuid" },
    },

    emailAndPassword: {
      enabled: true,
      requireEmailVerification,
      autoSignIn: false,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        const rendered = passwordResetTemplate({
          recipientName: user.name || user.email,
          url,
          expiresInMinutes: 60,
        });
        await emailProvider.send({
          to: user.email,
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
        });
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        const rendered = verifyEmailTemplate({
          recipientName: user.name || user.email,
          url,
          expiresInMinutes: 60,
        });
        await emailProvider.send({
          to: user.email,
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
        });
      },
    },

    user: {
      additionalFields: {
        firstName: { type: "string", required: true, input: true },
        lastName: { type: "string", required: true, input: true },
        role: { type: "string", required: false, input: false, defaultValue: "user" },
        country: { type: "string", required: false, input: true },
        phone: { type: "string", required: false, input: true },
        timezone: { type: "string", required: false, input: false, defaultValue: "Africa/Lagos" },
        expectedSalaryDay: { type: "number", required: false, input: false },
        status: { type: "string", required: false, input: false, defaultValue: "active" },
      },
    },

    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },

    rateLimit: {
      enabled: true,
      storage: "memory",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 5 },
        "/request-password-reset": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
      },
    },

    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            try {
              await writeAuditLog(db, {
                action: "auth.registered",
                actorUserId: user.id,
                actorRole: "user",
                entityType: "user",
                entityId: user.id,
                metadata: { method: "email_password" },
              });
            } catch (error) {
              getLogger().error(
                { err: error instanceof Error ? error.message : "unknown" },
                "failed to write registration audit log",
              );
            }
          },
        },
      },
      session: {
        create: {
          after: async (session) => {
            try {
              await writeAuditLog(db, {
                action: "auth.login",
                actorUserId: session.userId,
                actorRole: "user",
                entityType: "session",
                entityId: session.id,
                ip: session.ipAddress,
                userAgent: session.userAgent,
                metadata: { method: "session" },
              });
            } catch (error) {
              getLogger().error(
                { err: error instanceof Error ? error.message : "unknown" },
                "failed to write login audit log",
              );
            }
          },
        },
      },
    },

    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
