import { and, asc, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { formatMinor } from "@/core/money";
import { previousLagosMonth } from "@/core/time";
import { writeAuditLog } from "@/server/audit/log";
import { env } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema/auth";
import {
  notificationPreferences,
  notifications,
  type Notification,
  type NotificationType,
} from "@/server/db/schema/notifications";
import type { AppDb, DbExecutor } from "@/server/db/types";
import { notificationEmailTemplate } from "@/server/email/notification-templates";
import { decodeCursor, encodeCursor } from "@/server/http/cursor";
import { getLogger } from "@/server/logging/logger";
import { zeptoMailAdapterFromEnv } from "@/server/adapters/zeptomail-smtp";
import type { EmailProvider } from "@/server/ports/email";
import { EmailConfigurationError } from "@/server/ports/email";
import { NotFoundError, ValidationError } from "@/server/services/errors";

/** Compliance/account-status notices are never optional. */
const MANDATORY_TYPES: ReadonlySet<NotificationType> = new Set([
  "KYC_APPROVED",
  "KYC_REJECTED",
  "SECURITY_NOTICE",
]);

type PreferenceField =
  | "emailSalaryReceived"
  | "emailTransferSucceeded"
  | "emailTransferFailed"
  | "emailMonthlySummary";

const PREFERENCE_FIELD: Partial<Record<NotificationType, PreferenceField>> = {
  SALARY_RECEIVED: "emailSalaryReceived",
  TRANSFER_SUCCEEDED: "emailTransferSucceeded",
  TRANSFER_FAILED: "emailTransferFailed",
  TRANSFER_REVERSED: "emailTransferFailed",
  SPLIT_SUMMARY: "emailMonthlySummary",
};

interface PreferenceValues {
  emailSalaryReceived: boolean;
  emailTransferSucceeded: boolean;
  emailTransferFailed: boolean;
  emailMonthlySummary: boolean;
}

const DEFAULT_PREFERENCES: PreferenceValues = {
  emailSalaryReceived: true,
  emailTransferSucceeded: true,
  emailTransferFailed: true,
  emailMonthlySummary: true,
};

export interface NotificationPreferencesView extends PreferenceValues {
  mandatoryEmailTypes: NotificationType[];
  optionalEmailTypes: NotificationType[];
}

export interface NotificationView {
  id: string;
  type: NotificationType;
  mandatory: boolean;
  title: string;
  body: string;
  data: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationList {
  notifications: NotificationView[];
  nextCursor: string | null;
  unreadCount: number;
}

function toView(row: Notification): NotificationView {
  return {
    id: row.id,
    type: row.type,
    mandatory: row.mandatory,
    title: row.title,
    body: row.body,
    data: row.data,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toPreferencesView(values: PreferenceValues): NotificationPreferencesView {
  return {
    ...values,
    mandatoryEmailTypes: [...MANDATORY_TYPES],
    optionalEmailTypes: Object.keys(PREFERENCE_FIELD) as NotificationType[],
  };
}

async function loadPreferences(
  executor: DbExecutor,
  userId: string,
): Promise<PreferenceValues> {
  const [row] = await executor
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId))
    .limit(1);
  if (!row) return { ...DEFAULT_PREFERENCES };
  return {
    emailSalaryReceived: row.emailSalaryReceived,
    emailTransferSucceeded: row.emailTransferSucceeded,
    emailTransferFailed: row.emailTransferFailed,
    emailMonthlySummary: row.emailMonthlySummary,
  };
}

export async function getNotificationPreferences(
  executor: DbExecutor,
  userId: string,
): Promise<NotificationPreferencesView> {
  return toPreferencesView(await loadPreferences(executor, userId));
}

export interface NotificationInput {
  userId: string;
  type: NotificationType;
  /** Deterministic per source event; the (user, key, channel) index dedupes. */
  dedupeKey: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  /** Skip email even when the preference allows it (e.g. bulk/internal). */
  sendEmail?: boolean;
}

/**
 * Persist an in-app notification and, when allowed by the user's optional
 * preferences (or because the type is mandatory), queue one email. Safe to
 * call inside the caller's DB transaction: it performs no network I/O.
 */
export async function emitNotification(
  executor: DbExecutor,
  input: NotificationInput,
): Promise<void> {
  const title = input.title.trim().slice(0, 160);
  const body = input.body.trim().slice(0, 1_200);
  if (!title || !body) throw new RangeError("notification title and body are required");
  if (!input.dedupeKey || input.dedupeKey.length > 200) {
    throw new RangeError("notification dedupe key must be 1-200 characters");
  }

  const mandatory = MANDATORY_TYPES.has(input.type);
  const data = input.data ?? {};

  await executor
    .insert(notifications)
    .values({
      userId: input.userId,
      type: input.type,
      channel: "IN_APP",
      mandatory,
      dedupeKey: input.dedupeKey,
      title,
      body,
      data,
      deliveryStatus: "SENT",
      sentAt: new Date(),
    })
    .onConflictDoNothing();

  if (input.sendEmail === false) return;

  let emailAllowed = mandatory;
  if (!emailAllowed) {
    const field = PREFERENCE_FIELD[input.type];
    if (field) {
      const prefs = await loadPreferences(executor, input.userId);
      emailAllowed = prefs[field];
    }
  }
  if (!emailAllowed) return;

  await executor
    .insert(notifications)
    .values({
      userId: input.userId,
      type: input.type,
      channel: "EMAIL",
      mandatory,
      dedupeKey: input.dedupeKey,
      title,
      body,
      data,
      deliveryStatus: "PENDING",
    })
    .onConflictDoNothing();
}

export async function emitSalaryReceived(
  executor: DbExecutor,
  input: { userId: string; creditId: string; ledgerTransactionId: string; amountMinor: bigint },
): Promise<void> {
  await emitNotification(executor, {
    userId: input.userId,
    type: "SALARY_RECEIVED",
    dedupeKey: `salary:${input.creditId}`,
    title: "Salary received",
    body: `We received ${formatMinor(input.amountMinor)} into your salary account.`,
    data: {
      creditId: input.creditId,
      transactionId: input.ledgerTransactionId,
      amountMinor: input.amountMinor.toString(),
      link: `/transactions/${input.ledgerTransactionId}`,
    },
  });
}

export async function emitTransferOutcome(
  executor: DbExecutor,
  input: {
    userId: string;
    transferId: string;
    state: "SUCCESS" | "FAILED" | "REVERSED";
    amountMinor: bigint;
    beneficiaryName: string;
    bankName: string;
    accountLast4: string;
    holdTransactionId: string | null;
  },
): Promise<void> {
  const amount = formatMinor(input.amountMinor);
  const payee = `${input.beneficiaryName} (${input.bankName} ending ${input.accountLast4})`;

  if (input.state === "SUCCESS") {
    await emitNotification(executor, {
      userId: input.userId,
      type: "TRANSFER_SUCCEEDED",
      dedupeKey: `transfer:succeeded:${input.transferId}`,
      title: "Transfer completed",
      body: `${amount} was sent to ${payee}.`,
      data: {
        transferId: input.transferId,
        amountMinor: input.amountMinor.toString(),
        ...(input.holdTransactionId
          ? {
              transactionId: input.holdTransactionId,
              link: `/transactions/${input.holdTransactionId}`,
            }
          : {}),
      },
    });
    return;
  }

  if (input.state === "REVERSED") {
    await emitNotification(executor, {
      userId: input.userId,
      type: "TRANSFER_REVERSED",
      dedupeKey: `transfer:reversed:${input.transferId}`,
      title: "Transfer reversed",
      body: `The ${amount} transfer to ${payee} was reversed by the provider and returned to your salary account.`,
      data: {
        transferId: input.transferId,
        amountMinor: input.amountMinor.toString(),
      },
    });
    return;
  }

  await emitNotification(executor, {
    userId: input.userId,
    type: "TRANSFER_FAILED",
    dedupeKey: `transfer:failed:${input.transferId}`,
    title: "Transfer failed",
    body: `We could not send ${amount} to ${payee}. The funds have been returned to your salary account.`,
    data: {
      transferId: input.transferId,
      amountMinor: input.amountMinor.toString(),
      ...(input.holdTransactionId
        ? {
            transactionId: input.holdTransactionId,
            link: `/transactions/${input.holdTransactionId}`,
          }
        : {}),
    },
  });
}

export async function emitKycOutcome(
  executor: DbExecutor,
  input: { userId: string; approved: boolean; attempt: number },
): Promise<void> {
  const approved = input.approved;
  await emitNotification(executor, {
    userId: input.userId,
    type: approved ? "KYC_APPROVED" : "KYC_REJECTED",
    dedupeKey: `kyc:${approved ? "approved" : "rejected"}:${input.attempt}`,
    title: approved ? "Identity verification approved" : "Identity verification declined",
    body: approved
      ? "Your identity is verified. You can now activate split rules, receive salary splits and move money."
      : "We could not verify your identity. Sign in to review the reason and try again, or contact support.",
    data: { link: "/settings" },
  });
}

export interface NotificationServiceDeps {
  db: AppDb;
  emailProvider?: EmailProvider;
}

/**
 * Drizzle maps timestamptz to a millisecond `Date`, but inbox rows can share a
 * millisecond. Build the keyset cursor from the database's microsecond text so
 * pagination never skips a notification.
 */
async function nextCursorFor(
  hasMore: boolean,
  last: Notification | undefined,
  executor: AppDb,
): Promise<string | null> {
  if (!hasMore || !last) return null;
  const result = await executor.execute<{ ts: string }>(sql`
    SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS ts
    FROM notifications
    WHERE id = ${last.id}::uuid
  `);
  const ts = result.rows[0]?.ts;
  return ts ? encodeCursor(ts, last.id) : null;
}

export function createNotificationService({ db, emailProvider }: NotificationServiceDeps) {
  const provider = emailProvider ?? zeptoMailAdapterFromEnv();

  return {
    async getPreferences(userId: string): Promise<NotificationPreferencesView> {
      return getNotificationPreferences(db, userId);
    },

    async updatePreferences(
      userId: string,
      input: Partial<PreferenceValues>,
      context: { ip?: string; userAgent?: string } = {},
    ): Promise<NotificationPreferencesView> {
      const patch = {
        ...(input.emailSalaryReceived !== undefined
          ? { emailSalaryReceived: input.emailSalaryReceived }
          : {}),
        ...(input.emailTransferSucceeded !== undefined
          ? { emailTransferSucceeded: input.emailTransferSucceeded }
          : {}),
        ...(input.emailTransferFailed !== undefined
          ? { emailTransferFailed: input.emailTransferFailed }
          : {}),
        ...(input.emailMonthlySummary !== undefined
          ? { emailMonthlySummary: input.emailMonthlySummary }
          : {}),
        updatedAt: new Date(),
      };

      await db
        .insert(notificationPreferences)
        .values({
          userId,
          ...DEFAULT_PREFERENCES,
          ...patch,
        })
        .onConflictDoUpdate({
          target: notificationPreferences.userId,
          set: patch,
        });

      await writeAuditLog(db, {
        action: "notification.preferences.updated",
        actorUserId: userId,
        actorRole: "user",
        entityType: "notification_preferences",
        entityId: userId,
        ip: context.ip,
        userAgent: context.userAgent,
        metadata: { fields: Object.keys(input) },
      });

      return getNotificationPreferences(db, userId);
    },

    async list(
      userId: string,
      options: { limit?: number; cursor?: string; unreadOnly?: boolean } = {},
    ): Promise<NotificationList> {
      const limit = Math.min(Math.max(options.limit ?? 30, 1), 100);
      const cursor = options.cursor ? decodeCursor(options.cursor) : null;

      const filters = [
        eq(notifications.userId, userId),
        eq(notifications.channel, "IN_APP"),
        ...(options.unreadOnly ? [isNull(notifications.readAt)] : []),
        ...(cursor
          ? [
              or(
                sql`${notifications.createdAt} < ${cursor.createdAt}::timestamptz`,
                and(
                  sql`${notifications.createdAt} = ${cursor.createdAt}::timestamptz`,
                  lt(notifications.id, cursor.id),
                ),
              )!,
            ]
          : []),
      ];

      const rows = await db
        .select()
        .from(notifications)
        .where(and(...filters))
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(limit + 1);

      const page = rows.slice(0, limit);
      const last = page.at(-1);

      const [unread] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.channel, "IN_APP"),
            isNull(notifications.readAt),
          ),
        );

      return {
        notifications: page.map(toView),
        nextCursor: await nextCursorFor(rows.length > limit, last, db),
        unreadCount: unread?.count ?? 0,
      };
    },

    async markRead(userId: string, id: string): Promise<NotificationView> {
      const [updated] = await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.userId, userId),
            eq(notifications.channel, "IN_APP"),
            isNull(notifications.readAt),
          ),
        )
        .returning();

      if (updated) return toView(updated);

      const [existing] = await db
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.userId, userId),
            eq(notifications.channel, "IN_APP"),
          ),
        )
        .limit(1);
      if (!existing) throw new NotFoundError("Notification not found.");
      return toView(existing);
    },

    async markAllRead(userId: string): Promise<{ updated: number }> {
      const rows = await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.channel, "IN_APP"),
            isNull(notifications.readAt),
          ),
        )
        .returning({ id: notifications.id });
      return { updated: rows.length };
    },

    async processEmails(limit = 20): Promise<{ sent: number; failed: number }> {
      const candidates = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.channel, "EMAIL"),
            inArray(notifications.deliveryStatus, ["PENDING", "FAILED"]),
            lt(notifications.attempts, 5),
          ),
        )
        .orderBy(asc(notifications.createdAt))
        .limit(Math.min(Math.max(limit, 1), 50));

      let sent = 0;
      let failed = 0;

      for (const candidate of candidates) {
        // Claim atomically so overlapping scheduler ticks cannot double-send.
        const [claimed] = await db
          .update(notifications)
          .set({ attempts: sql`${notifications.attempts} + 1` })
          .where(
            and(
              eq(notifications.id, candidate.id),
              eq(notifications.channel, "EMAIL"),
              inArray(notifications.deliveryStatus, ["PENDING", "FAILED"]),
              lt(notifications.attempts, 5),
            ),
          )
          .returning();
        if (!claimed) continue;

        const [user] = await db
          .select({ email: users.email, name: users.name, status: users.status })
          .from(users)
          .where(eq(users.id, claimed.userId))
          .limit(1);
        if (!user || user.status !== "active") {
          await db
            .update(notifications)
            .set({ deliveryStatus: "FAILED", lastError: "USER_INACTIVE" })
            .where(eq(notifications.id, claimed.id));
          failed += 1;
          continue;
        }

        const link =
          typeof claimed.data.link === "string" && claimed.data.link.startsWith("/")
            ? `${env().APP_URL}${claimed.data.link}`
            : undefined;

        const rendered = notificationEmailTemplate({
          recipientName: user.name || user.email,
          title: claimed.title,
          body: claimed.body,
          link,
        });

        try {
          await provider.send({
            to: user.email,
            subject: rendered.subject,
            text: rendered.text,
            html: rendered.html,
          });
          await db
            .update(notifications)
            .set({
              deliveryStatus: "SENT",
              sentAt: new Date(),
              lastError: null,
            })
            .where(eq(notifications.id, claimed.id));
          sent += 1;
        } catch (error) {
          await db
            .update(notifications)
            .set({
              deliveryStatus: "FAILED",
              lastError:
                error instanceof Error ? error.name.slice(0, 100) : "UnknownError",
            })
            .where(eq(notifications.id, claimed.id));
          getLogger().warn(
            {
              notificationId: claimed.id,
              errorName: error instanceof Error ? error.name : "UnknownError",
              configured: !(error instanceof EmailConfigurationError),
            },
            "notification email failed",
          );
          failed += 1;
        }
      }

      return { sent, failed };
    },

    /**
     * Emit one monthly summary per user for the Lagos month before `now`.
     * Idempotent via the notification dedupe key, so any tick after month start
     * can safely run it and a missed tick is caught up later.
     */
    async runMonthlySummaries(
      now: Date = new Date(),
      limit = 20,
    ): Promise<{ created: number }> {
      const window = previousLagosMonth(now);
      const dedupeKey = `monthly-summary:${window.key}`;

      const candidates = await db.execute<{ user_id: string }>(sql`
        SELECT DISTINCT sc.user_id::text AS user_id
        FROM salary_credits sc
        WHERE sc.confirmed_at >= ${window.from}
          AND sc.confirmed_at < ${window.to}
          AND sc.source = 'provider'
          AND NOT EXISTS (
            SELECT 1 FROM notifications n
            WHERE n.user_id = sc.user_id
              AND n.dedupe_key = ${dedupeKey}
              AND n.channel = 'IN_APP'
          )
        LIMIT ${Math.min(Math.max(limit, 1), 50)}
      `);

      let created = 0;
      for (const row of candidates.rows) {
        const userId = row.user_id;

        const salaryResult = await db.execute<{ total: string }>(sql`
          SELECT COALESCE(SUM(amount_minor), 0)::text AS total
          FROM salary_credits
          WHERE user_id = ${userId}::uuid
            AND source = 'provider'
            AND confirmed_at >= ${window.from}
            AND confirmed_at < ${window.to}
        `);
        // Attribute executions/items to the owning salary credit's month, and
        // ignore admin test credits so test activity never leaks into summaries.
        const executionResult = await db.execute<{
          allocated: string;
          remainder: string;
          runs: number;
        }>(sql`
          SELECT
            COALESCE(SUM(se.allocated_minor), 0)::text AS allocated,
            COALESCE(SUM(se.remainder_minor), 0)::text AS remainder,
            COUNT(*)::int AS runs
          FROM split_executions se
          JOIN salary_credits sc ON sc.id = se.salary_credit_id
          WHERE se.user_id = ${userId}::uuid
            AND sc.source = 'provider'
            AND sc.confirmed_at >= ${window.from}
            AND sc.confirmed_at < ${window.to}
        `);
        const itemResult = await db.execute<{
          wallet: string;
          beneficiary: string;
        }>(sql`
          SELECT
            COALESCE(SUM(CASE WHEN sei.destination_type = 'WALLET' AND sei.status = 'SUCCESS'
              THEN sei.allocated_minor ELSE 0 END), 0)::text AS wallet,
            COALESCE(SUM(CASE WHEN sei.destination_type = 'BENEFICIARY'
              AND sei.status IN ('SUCCESS', 'PENDING')
              THEN sei.allocated_minor ELSE 0 END), 0)::text AS beneficiary
          FROM split_execution_items sei
          JOIN split_executions se ON se.id = sei.execution_id
          JOIN salary_credits sc ON sc.id = se.salary_credit_id
          WHERE se.user_id = ${userId}::uuid
            AND sc.source = 'provider'
            AND sc.confirmed_at >= ${window.from}
            AND sc.confirmed_at < ${window.to}
        `);

        const salaryMinor = BigInt(salaryResult.rows[0]?.total ?? "0");
        const allocatedMinor = BigInt(executionResult.rows[0]?.allocated ?? "0");
        const remainderMinor = BigInt(executionResult.rows[0]?.remainder ?? "0");
        const runs = executionResult.rows[0]?.runs ?? 0;
        const walletMinor = BigInt(itemResult.rows[0]?.wallet ?? "0");
        const beneficiaryMinor = BigInt(itemResult.rows[0]?.beneficiary ?? "0");
        const unallocatedMinor =
          salaryMinor > allocatedMinor ? salaryMinor - allocatedMinor : 0n;

        await emitNotification(db, {
          userId,
          type: "SPLIT_SUMMARY",
          dedupeKey,
          title: `Your ${window.label} split summary`,
          body: [
            `Salary received: ${formatMinor(salaryMinor)}`,
            `Allocated to wallets: ${formatMinor(walletMinor)}`,
            `Allocated to beneficiaries: ${formatMinor(beneficiaryMinor)}`,
            `Left in salary: ${formatMinor(unallocatedMinor)}`,
            `Splits run: ${runs}`,
          ].join("\n"),
          data: {
            month: window.key,
            salaryMinor: salaryMinor.toString(),
            walletMinor: walletMinor.toString(),
            beneficiaryMinor: beneficiaryMinor.toString(),
            allocatedMinor: allocatedMinor.toString(),
            remainderMinor: remainderMinor.toString(),
            unallocatedMinor: unallocatedMinor.toString(),
            executions: runs,
            link: "/dashboard",
          },
        });
        created += 1;
      }

      return { created };
    },
  };
}

export type NotificationService = ReturnType<typeof createNotificationService>;

let defaultService: NotificationService | undefined;

export function getNotificationService(): NotificationService {
  defaultService ??= createNotificationService({ db: getDb() });
  return defaultService;
}

/** Validation helper shared by preference routes. */
export function assertPreferenceInput(input: unknown): Partial<PreferenceValues> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ValidationError("Check the notification preferences.");
  }
  const allowed: PreferenceField[] = [
    "emailSalaryReceived",
    "emailTransferSucceeded",
    "emailTransferFailed",
    "emailMonthlySummary",
  ];
  const source = input as Record<string, unknown>;
  const result: Partial<PreferenceValues> = {};
  for (const key of Object.keys(source)) {
    if (!allowed.includes(key as PreferenceField)) {
      throw new ValidationError("Check the notification preferences.", {
        [key]: ["unknown preference"],
      });
    }
    if (typeof source[key] !== "boolean") {
      throw new ValidationError("Check the notification preferences.", {
        [key]: ["must be a boolean"],
      });
    }
    result[key as PreferenceField] = source[key] as boolean;
  }
  if (Object.keys(result).length === 0) {
    throw new ValidationError("Choose at least one notification preference.");
  }
  return result;
}
