import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import { writeAuditLog } from "@/server/audit/log";
import { getDb } from "@/server/db/client";
import {
  beneficiaries,
  splitRules,
  wallets,
  type SplitMethod,
  type SplitRule,
  type SplitRuleStatus,
} from "@/server/db/schema/destinations";
import type { AppDb, DbExecutor, DbTransaction } from "@/server/db/types";
import { isUniqueViolation } from "@/server/db/types";
import {
  ConflictError,
  EmailVerificationRequiredError,
  KycRequiredError,
  NotFoundError,
  ValidationError,
} from "@/server/services/errors";
import { getEligibility } from "@/server/services/eligibility";

export interface RuleDestinationView {
  id: string;
  type: "WALLET" | "BENEFICIARY";
  name: string;
  category: string;
}

export interface SplitRuleView {
  id: string;
  name: string;
  destinationType: "WALLET" | "BENEFICIARY";
  destination: RuleDestinationView;
  method: SplitMethod;
  fixedMinor: string | null;
  percentBps: number | null;
  priority: number;
  status: SplitRuleStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRuleInput {
  name: string;
  destinationType: "WALLET" | "BENEFICIARY";
  walletId?: string;
  beneficiaryId?: string;
  method: SplitMethod;
  fixedMinor?: bigint | null;
  percentBps?: number | null;
  priority: number;
}

export interface UpdateRuleInput {
  name?: string;
  method?: SplitMethod;
  fixedMinor?: bigint | null;
  percentBps?: number | null;
  priority?: number;
}

export interface RuleServiceDeps {
  db: AppDb;
}

const NAME_MAX = 80;

function normaliseName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > NAME_MAX) {
    throw new ValidationError("Enter a rule name.", {
      name: [`must be 1-${NAME_MAX} characters`],
    });
  }
  return trimmed;
}

function validatePriority(priority: number): number {
  if (!Number.isInteger(priority) || priority < 1 || priority > 10) {
    throw new ValidationError("Choose a priority from 1 to 10.", {
      priority: ["must be between 1 and 10"],
    });
  }
  return priority;
}

function validateValue(
  method: SplitMethod,
  fixedMinor: bigint | null | undefined,
  percentBps: number | null | undefined,
): { fixedMinor: bigint | null; percentBps: number | null } {
  if (method === "FIXED") {
    if (fixedMinor === null || fixedMinor === undefined) {
      throw new ValidationError("Enter a fixed amount.", {
        fixedMinor: ["is required for a fixed rule"],
      });
    }
    if (typeof fixedMinor !== "bigint" || fixedMinor <= 0n) {
      throw new ValidationError("Fixed amount must be positive.", {
        fixedMinor: ["must be a positive amount"],
      });
    }
    return { fixedMinor, percentBps: null };
  }

  if (
    percentBps === null ||
    percentBps === undefined ||
    !Number.isInteger(percentBps) ||
    percentBps < 1 ||
    percentBps > 10_000
  ) {
    throw new ValidationError("Enter a percentage between 0.01% and 100%.", {
      percentBps: ["must be between 1 and 10000 basis points"],
    });
  }
  return { fixedMinor: null, percentBps };
}

export function createRuleService({ db }: RuleServiceDeps) {
  async function findOwnedWith(
    executor: DbExecutor,
    userId: string,
    id: string,
  ): Promise<SplitRule> {
    const [row] = await executor
      .select()
      .from(splitRules)
      .where(
        and(
          eq(splitRules.id, id),
          eq(splitRules.userId, userId),
          isNull(splitRules.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new NotFoundError("Split rule not found.");
    return row;
  }

  async function findOwned(userId: string, id: string): Promise<SplitRule> {
    return findOwnedWith(db, userId, id);
  }

  /**
   * Serialise capacity-sensitive mutations (activate/resume/update) per user
   * so two concurrent activations cannot both pass the 100% guard.
   */
  async function lockUserRuleMutations(tx: DbTransaction, userId: string): Promise<void> {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
  }

  async function destinationFor(
    userId: string,
    destinationType: "WALLET" | "BENEFICIARY",
    destinationId: string,
  ): Promise<RuleDestinationView> {
    if (destinationType === "WALLET") {
      const [row] = await db
        .select()
        .from(wallets)
        .where(and(eq(wallets.id, destinationId), eq(wallets.userId, userId)))
        .limit(1);
      if (!row) throw new NotFoundError("Wallet not found.");
      if (row.archivedAt) {
        throw new ConflictError("DESTINATION_ARCHIVED", "That wallet is archived.");
      }
      return { id: row.id, type: "WALLET", name: row.name, category: row.category };
    }

    const [row] = await db
      .select()
      .from(beneficiaries)
      .where(and(eq(beneficiaries.id, destinationId), eq(beneficiaries.userId, userId)))
      .limit(1);
    if (!row) throw new NotFoundError("Beneficiary not found.");
    if (row.archivedAt) {
      throw new ConflictError("DESTINATION_ARCHIVED", "That beneficiary is archived.");
    }
    return { id: row.id, type: "BENEFICIARY", name: row.name, category: row.category };
  }

  async function toViews(rows: SplitRule[]): Promise<SplitRuleView[]> {
    if (rows.length === 0) return [];

    const walletIds = rows.map((row) => row.walletId).filter((id): id is string => Boolean(id));
    const beneficiaryIds = rows
      .map((row) => row.beneficiaryId)
      .filter((id): id is string => Boolean(id));

    const walletRows = walletIds.length
      ? await db.select().from(wallets).where(inArray(wallets.id, walletIds))
      : [];
    const beneficiaryRows = beneficiaryIds.length
      ? await db.select().from(beneficiaries).where(inArray(beneficiaries.id, beneficiaryIds))
      : [];

    const walletMap = new Map(walletRows.map((row) => [row.id, row]));
    const beneficiaryMap = new Map(beneficiaryRows.map((row) => [row.id, row]));

    return rows.map((row) => {
      const wallet = row.walletId ? walletMap.get(row.walletId) : undefined;
      const beneficiary = row.beneficiaryId
        ? beneficiaryMap.get(row.beneficiaryId)
        : undefined;
      const destination =
        row.destinationType === "WALLET"
          ? {
              id: wallet?.id ?? row.walletId ?? "",
              type: "WALLET" as const,
              name: wallet?.name ?? "Wallet",
              category: wallet?.category ?? "OTHER",
            }
          : {
              id: beneficiary?.id ?? row.beneficiaryId ?? "",
              type: "BENEFICIARY" as const,
              name: beneficiary?.name ?? "Beneficiary",
              category: beneficiary?.category ?? "OTHER",
            };

      return {
        id: row.id,
        name: row.name,
        destinationType: row.destinationType,
        destination,
        method: row.method,
        fixedMinor: row.fixedMinor === null ? null : row.fixedMinor.toString(),
        percentBps: row.percentBps,
        priority: row.priority,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  async function requireEligibleForActivation(userId: string): Promise<void> {
    const eligibility = await getEligibility(db, userId);
    if (!eligibility.emailVerified) throw new EmailVerificationRequiredError();
    if (!eligibility.canUseFinancialFeatures) throw new KycRequiredError();
  }

  /** Active percentage rules may not exceed 100% in total (save-time guard). */
  async function assertPercentCapacity(
    executor: DbExecutor,
    userId: string,
    excludeRuleId: string,
    percentBps: number,
  ): Promise<void> {
    const rows = await executor
      .select({ percentBps: splitRules.percentBps })
      .from(splitRules)
      .where(
        and(
          eq(splitRules.userId, userId),
          eq(splitRules.status, "active"),
          isNull(splitRules.deletedAt),
          ne(splitRules.id, excludeRuleId),
        ),
      );
    const total = rows.reduce((sum, row) => sum + (row.percentBps ?? 0), percentBps);
    if (total > 10_000) {
      throw new ValidationError("Active percentage rules cannot exceed 100% in total.", {
        percentBps: ["total active percentages would exceed 100%"],
      });
    }
  }

  async function transitionStatus(
    userId: string,
    id: string,
    from: SplitRuleStatus[],
    to: SplitRuleStatus,
    action: string,
    options: { checkPercentCapacity?: boolean } = {},
  ): Promise<SplitRuleView> {
    const updated = await db.transaction(async (tx) => {
      await lockUserRuleMutations(tx, userId);

      const [existing] = await tx
        .select()
        .from(splitRules)
        .where(
          and(
            eq(splitRules.id, id),
            eq(splitRules.userId, userId),
            isNull(splitRules.deletedAt),
          ),
        )
        .for("update")
        .limit(1);
      if (!existing) throw new NotFoundError("Split rule not found.");

      if (existing.status === to) return existing;
      if (!from.includes(existing.status)) {
        throw new ConflictError(
          "INVALID_RULE_TRANSITION",
          `A ${existing.status} rule cannot become ${to}.`,
        );
      }

      if (to === "active" && options.checkPercentCapacity && existing.method === "PERCENT") {
        await assertPercentCapacity(tx, userId, id, existing.percentBps ?? 0);
      }

      const [row] = await tx
        .update(splitRules)
        .set({ status: to, updatedAt: new Date() })
        .where(and(eq(splitRules.id, id), eq(splitRules.userId, userId)))
        .returning();
      if (!row) throw new NotFoundError("Split rule not found.");

      await writeAuditLog(tx, {
        action,
        actorUserId: userId,
        actorRole: "user",
        entityType: "split_rule",
        entityId: id,
        metadata: { from: existing.status, to },
      });
      return row;
    });

    return (await toViews([updated]))[0]!;
  }

  async function listRules(
    userId: string,
    options: { status?: SplitRuleStatus } = {},
  ): Promise<SplitRuleView[]> {
    const where = options.status
      ? and(
          eq(splitRules.userId, userId),
          isNull(splitRules.deletedAt),
          eq(splitRules.status, options.status),
        )
      : and(eq(splitRules.userId, userId), isNull(splitRules.deletedAt));

    const rows = await db
      .select()
      .from(splitRules)
      .where(where)
      .orderBy(asc(splitRules.priority), asc(splitRules.createdAt));
    return toViews(rows);
  }

  return {
    async list(
      userId: string,
      options: { status?: SplitRuleStatus } = {},
    ): Promise<SplitRuleView[]> {
      return listRules(userId, options);
    },

    async get(userId: string, id: string): Promise<SplitRuleView> {
      const row = await findOwned(userId, id);
      return (await toViews([row]))[0]!;
    },

    async create(userId: string, input: CreateRuleInput): Promise<SplitRuleView> {
      const name = normaliseName(input.name);
      const priority = validatePriority(input.priority);
      const value = validateValue(input.method, input.fixedMinor, input.percentBps);

      const destinationId =
        input.destinationType === "WALLET" ? input.walletId : input.beneficiaryId;
      if (!destinationId) {
        throw new ValidationError("Choose a destination.", {
          destination: ["is required"],
        });
      }
      await destinationFor(userId, input.destinationType, destinationId);

      let row: SplitRule | undefined;
      try {
        row = await db.transaction(async (tx) => {
          const [inserted] = await tx
            .insert(splitRules)
            .values({
              userId,
              name,
              destinationType: input.destinationType,
              walletId: input.destinationType === "WALLET" ? destinationId : null,
              beneficiaryId:
                input.destinationType === "BENEFICIARY" ? destinationId : null,
              method: input.method,
              fixedMinor: value.fixedMinor,
              percentBps: value.percentBps,
              priority,
              status: "draft",
            })
            .returning();

          if (!inserted) throw new Error("split rule could not be created");

          await writeAuditLog(tx, {
            action: "split_rule.created",
            actorUserId: userId,
            actorRole: "user",
            entityType: "split_rule",
            entityId: inserted.id,
            metadata: {
              destinationType: inserted.destinationType,
              method: inserted.method,
              priority: inserted.priority,
            },
          });
          return inserted;
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ConflictError(
            "RULE_EXISTS_FOR_DESTINATION",
            "This destination already has a split rule. Reconfigure that rule instead.",
          );
        }
        throw error;
      }

      return (await toViews([row]))[0]!;
    },

    async update(userId: string, id: string, input: UpdateRuleInput): Promise<SplitRuleView> {
      const updated = await db.transaction(async (tx) => {
        await lockUserRuleMutations(tx, userId);
        const existing = await findOwnedWith(tx, userId, id);

        const patch: Partial<typeof splitRules.$inferInsert> = { updatedAt: new Date() };
        if (input.name !== undefined) patch.name = normaliseName(input.name);
        if (input.priority !== undefined) patch.priority = validatePriority(input.priority);

        if (input.method !== undefined || input.fixedMinor !== undefined || input.percentBps !== undefined) {
          const method = input.method ?? existing.method;
          const value = validateValue(
            method,
            input.fixedMinor !== undefined ? input.fixedMinor : existing.fixedMinor,
            input.percentBps !== undefined ? input.percentBps : existing.percentBps,
          );
          patch.method = method;
          patch.fixedMinor = value.fixedMinor;
          patch.percentBps = value.percentBps;
        }

        const nextMethod = (patch.method ?? existing.method) as SplitMethod;
        const nextBps =
          patch.percentBps !== undefined ? patch.percentBps : existing.percentBps;
        if (existing.status === "active" && nextMethod === "PERCENT") {
          await assertPercentCapacity(tx, userId, id, nextBps ?? 0);
        }

        const [row] = await tx
          .update(splitRules)
          .set(patch)
          .where(
            and(
              eq(splitRules.id, id),
              eq(splitRules.userId, userId),
              isNull(splitRules.deletedAt),
            ),
          )
          .returning();
        if (!row) throw new NotFoundError("Split rule not found.");

        await writeAuditLog(tx, {
          action: "split_rule.updated",
          actorUserId: userId,
          actorRole: "user",
          entityType: "split_rule",
          entityId: id,
          metadata: { fields: Object.keys(patch).filter((key) => key !== "updatedAt") },
        });

        return row;
      });

      return (await toViews([updated]))[0]!;
    },

    async activate(userId: string, id: string): Promise<SplitRuleView> {
      await requireEligibleForActivation(userId);
      return transitionStatus(userId, id, ["draft", "paused"], "active", "split_rule.activated", {
        checkPercentCapacity: true,
      });
    },

    async pause(userId: string, id: string): Promise<SplitRuleView> {
      return transitionStatus(userId, id, ["active"], "paused", "split_rule.paused");
    },

    async resume(userId: string, id: string): Promise<SplitRuleView> {
      await requireEligibleForActivation(userId);
      return transitionStatus(userId, id, ["paused"], "active", "split_rule.resumed", {
        checkPercentCapacity: true,
      });
    },

    async remove(userId: string, id: string): Promise<{ id: string }> {
      const existing = await findOwned(userId, id);

      await db.transaction(async (tx) => {
        await tx
          .update(splitRules)
          .set({ deletedAt: new Date(), updatedAt: new Date() })
          .where(and(eq(splitRules.id, id), eq(splitRules.userId, userId)));
        await writeAuditLog(tx, {
          action: "split_rule.deleted",
          actorUserId: userId,
          actorRole: "user",
          entityType: "split_rule",
          entityId: id,
          metadata: { previousStatus: existing.status },
        });
      });

      return { id };
    },

    async reorder(userId: string, ruleIds: string[]): Promise<SplitRuleView[]> {
      if (
        !Array.isArray(ruleIds) ||
        ruleIds.length === 0 ||
        ruleIds.length > 10 ||
        new Set(ruleIds).size !== ruleIds.length
      ) {
        throw new ValidationError("Provide between 1 and 10 unique rule ids.", {
          ruleIds: ["must contain 1-10 unique ids"],
        });
      }

      const rows = await db
        .select()
        .from(splitRules)
        .where(
          and(
            eq(splitRules.userId, userId),
            isNull(splitRules.deletedAt),
            inArray(splitRules.id, ruleIds),
          ),
        );
      if (rows.length !== ruleIds.length) {
        throw new NotFoundError("One or more split rules were not found.");
      }

      await db.transaction(async (tx) => {
        for (const [index, id] of ruleIds.entries()) {
          await tx
            .update(splitRules)
            .set({ priority: index + 1, updatedAt: new Date() })
            .where(and(eq(splitRules.id, id), eq(splitRules.userId, userId)));
        }
        await writeAuditLog(tx, {
          action: "split_rule.reordered",
          actorUserId: userId,
          actorRole: "user",
          entityType: "split_rule",
          metadata: { order: ruleIds },
        });
      });

      return listRules(userId);
    },
  };
}

export type RuleService = ReturnType<typeof createRuleService>;

let defaultService: RuleService | undefined;

export function getRuleService(): RuleService {
  defaultService ??= createRuleService({ db: getDb() });
  return defaultService;
}
