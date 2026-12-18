import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";

import { env } from "@/server/config/env";
import { getPaymentProvider } from "@/server/adapters/hepaid/provider";
import { writeAuditLog } from "@/server/audit/log";
import { getDb } from "@/server/db/client";
import {
  beneficiaries,
  splitRules,
  type Beneficiary,
  type BeneficiaryCategory,
} from "@/server/db/schema/destinations";
import type { AppDb } from "@/server/db/types";
import {
  type PaymentProvider,
  PaymentConfigurationError,
  PaymentRejectedError,
  PaymentUnavailableError,
} from "@/server/ports/payment";
import { decryptSecret, encryptSecret, maskLast4 } from "@/server/security/crypto";
import { consumeRateLimit } from "@/server/security/rate-limit";
import {
  ConflictError,
  NotFoundError,
  ProviderConfigurationError,
  ProviderUnavailableError,
  RateLimitError,
  ValidationError,
} from "@/server/services/errors";

export interface BeneficiaryView {
  id: string;
  name: string;
  category: BeneficiaryCategory;
  bankCode: string;
  bankName: string;
  accountNumberMasked: string;
  accountName: string;
  narration: string | null;
  archivedAt: string | null;
  createdAt: string;
}

export interface BeneficiaryRuleSummary {
  id: string;
  name: string;
  method: "FIXED" | "PERCENT";
  fixedMinor: string | null;
  percentBps: number | null;
  priority: number;
  status: string;
}

export interface BeneficiaryDetailView extends BeneficiaryView {
  rule: BeneficiaryRuleSummary | null;
}

export interface ResolvedBeneficiaryAccount {
  bankCode: string;
  bankName: string;
  accountNumberMasked: string;
  accountName: string;
}

export interface BeneficiaryServiceDeps {
  db: AppDb;
  provider: PaymentProvider;
  encryptionKey: string;
}

const NAME_MAX = 80;
const NARRATION_MAX = 100;
const RESOLVE_RATE_LIMIT = { limit: 30, windowSeconds: 60 * 60 };

function normaliseName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > NAME_MAX) {
    throw new ValidationError("Enter a beneficiary name.", {
      name: [`must be 1-${NAME_MAX} characters`],
    });
  }
  return trimmed;
}

function validateAccountNumber(value: string): string {
  const digits = value.replaceAll(/\s/g, "");
  if (!/^\d{10}$/.test(digits)) {
    throw new ValidationError("Enter a 10-digit account number.", {
      accountNumber: ["must be exactly 10 digits"],
    });
  }
  return digits;
}

function validateBankCode(value: string): string {
  const code = value.trim();
  if (!/^\d{3,6}$/.test(code)) {
    throw new ValidationError("Choose a supported bank.", {
      bankCode: ["must be a valid bank code"],
    });
  }
  return code;
}

function toView(row: Beneficiary): BeneficiaryView {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    bankCode: row.bankCode,
    bankName: row.bankName,
    accountNumberMasked: `****${row.accountLast4}`,
    accountName: row.accountName,
    narration: row.narration,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createBeneficiaryService({ db, provider, encryptionKey }: BeneficiaryServiceDeps) {
  async function resolveWithProvider(
    userId: string,
    bankCode: string,
    accountNumber: string,
  ): Promise<{ bankCode: string; bankName: string; accountNumber: string; accountName: string }> {
    const limited = await consumeRateLimit(db, `beneficiary:resolve:${userId}`, RESOLVE_RATE_LIMIT);
    if (!limited.allowed) throw new RateLimitError(limited.retryAfterSeconds);

    try {
      const resolved = await provider.resolveBankAccount({ bankCode, accountNumber });
      if (!resolved.accountName?.trim()) {
        throw new PaymentRejectedError("account_not_found", "account name missing");
      }
      return {
        bankCode: resolved.bankCode || bankCode,
        bankName: resolved.bankName || "Unknown bank",
        accountNumber: resolved.accountNumber || accountNumber,
        accountName: resolved.accountName.trim().toUpperCase(),
      };
    } catch (error) {
      if (error instanceof PaymentRejectedError) {
        throw new ValidationError(
          "We could not verify that account. Check the bank and account number.",
          { accountNumber: ["could not be verified"] },
        );
      }
      if (error instanceof PaymentConfigurationError) {
        throw new ProviderConfigurationError("Account lookup is not configured yet.");
      }
      if (error instanceof PaymentUnavailableError) {
        throw new ProviderUnavailableError("Account lookup is temporarily unavailable.");
      }
      throw error;
    }
  }

  async function findOwned(userId: string, id: string): Promise<Beneficiary> {
    const [row] = await db
      .select()
      .from(beneficiaries)
      .where(and(eq(beneficiaries.id, id), eq(beneficiaries.userId, userId)))
      .limit(1);
    if (!row) throw new NotFoundError("Beneficiary not found.");
    return row;
  }

  async function hasLiveRule(id: string): Promise<boolean> {
    const [rule] = await db
      .select({ id: splitRules.id })
      .from(splitRules)
      .where(and(eq(splitRules.beneficiaryId, id), isNull(splitRules.deletedAt)))
      .limit(1);
    return Boolean(rule);
  }

  async function ruleFor(id: string): Promise<BeneficiaryRuleSummary | null> {
    const [rule] = await db
      .select()
      .from(splitRules)
      .where(and(eq(splitRules.beneficiaryId, id), isNull(splitRules.deletedAt)))
      .limit(1);
    if (!rule) return null;
    return {
      id: rule.id,
      name: rule.name,
      method: rule.method,
      fixedMinor: rule.fixedMinor === null ? null : rule.fixedMinor.toString(),
      percentBps: rule.percentBps,
      priority: rule.priority,
      status: rule.status,
    };
  }

  return {
    async list(userId: string, options: { includeArchived?: boolean } = {}): Promise<BeneficiaryView[]> {
      const where = options.includeArchived
        ? eq(beneficiaries.userId, userId)
        : and(eq(beneficiaries.userId, userId), isNull(beneficiaries.archivedAt));
      const rows = await db
        .select()
        .from(beneficiaries)
        .where(where)
        .orderBy(asc(beneficiaries.createdAt));
      return rows.map(toView);
    },

    async get(userId: string, id: string): Promise<BeneficiaryDetailView> {
      const row = await findOwned(userId, id);
      return { ...toView(row), rule: await ruleFor(row.id) };
    },

    async resolve(
      userId: string,
      input: { bankCode: string; accountNumber: string },
    ): Promise<ResolvedBeneficiaryAccount> {
      const bankCode = validateBankCode(input.bankCode);
      const accountNumber = validateAccountNumber(input.accountNumber);
      const resolved = await resolveWithProvider(userId, bankCode, accountNumber);
      return {
        bankCode: resolved.bankCode,
        bankName: resolved.bankName,
        accountNumberMasked: `****${maskLast4(resolved.accountNumber)}`,
        accountName: resolved.accountName,
      };
    },

    async create(
      userId: string,
      input: {
        name: string;
        category: BeneficiaryCategory;
        bankCode: string;
        accountNumber: string;
        narration?: string | null;
      },
    ): Promise<BeneficiaryView> {
      const name = normaliseName(input.name);
      const bankCode = validateBankCode(input.bankCode);
      const accountNumber = validateAccountNumber(input.accountNumber);
      if (input.narration && input.narration.length > NARRATION_MAX) {
        throw new ValidationError("Narration is too long.", {
          narration: [`must be at most ${NARRATION_MAX} characters`],
        });
      }

      const resolved = await resolveWithProvider(userId, bankCode, accountNumber);

      const row = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(beneficiaries)
          .values({
            userId,
            name,
            category: input.category,
            bankCode: resolved.bankCode,
            bankName: resolved.bankName,
            accountNumberEnc: encryptSecret(resolved.accountNumber, encryptionKey),
            accountLast4: maskLast4(resolved.accountNumber),
            accountName: resolved.accountName,
            narration: input.narration?.trim() || null,
          })
          .returning();
        if (!inserted) throw new Error("beneficiary could not be created");

        await writeAuditLog(tx, {
          action: "beneficiary.created",
          actorUserId: userId,
          actorRole: "user",
          entityType: "beneficiary",
          entityId: inserted.id,
          metadata: {
            category: inserted.category,
            bankCode: inserted.bankCode,
            accountLast4: inserted.accountLast4,
          },
        });
        return inserted;
      });

      return toView(row);
    },

    async update(
      userId: string,
      id: string,
      input: {
        name?: string;
        category?: BeneficiaryCategory;
        bankCode?: string;
        accountNumber?: string;
        narration?: string | null;
      },
    ): Promise<BeneficiaryView> {
      const existing = await findOwned(userId, id);
      if (existing.archivedAt) {
        throw new ConflictError("BENEFICIARY_ARCHIVED", "This beneficiary is archived.");
      }

      const patch: Partial<typeof beneficiaries.$inferInsert> = { updatedAt: new Date() };
      if (input.name !== undefined) patch.name = normaliseName(input.name);
      if (input.category !== undefined) patch.category = input.category;
      if (input.narration !== undefined) {
        if (input.narration && input.narration.length > NARRATION_MAX) {
          throw new ValidationError("Narration is too long.", {
            narration: [`must be at most ${NARRATION_MAX} characters`],
          });
        }
        patch.narration = input.narration?.trim() || null;
      }

      if (input.bankCode !== undefined || input.accountNumber !== undefined) {
        const bankCode = validateBankCode(input.bankCode ?? existing.bankCode);
        const accountNumber = validateAccountNumber(
          input.accountNumber ?? decryptSecret(existing.accountNumberEnc, encryptionKey),
        );
        const resolved = await resolveWithProvider(userId, bankCode, accountNumber);
        patch.bankCode = resolved.bankCode;
        patch.bankName = resolved.bankName;
        patch.accountNumberEnc = encryptSecret(resolved.accountNumber, encryptionKey);
        patch.accountLast4 = maskLast4(resolved.accountNumber);
        patch.accountName = resolved.accountName;
      }

      const row = await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(beneficiaries)
          .set(patch)
          .where(and(eq(beneficiaries.id, id), eq(beneficiaries.userId, userId)))
          .returning();
        if (!updated) throw new NotFoundError("Beneficiary not found.");

        await writeAuditLog(tx, {
          action: "beneficiary.updated",
          actorUserId: userId,
          actorRole: "user",
          entityType: "beneficiary",
          entityId: id,
          metadata: { fields: Object.keys(patch).filter((key) => key !== "updatedAt") },
        });
        return updated;
      });

      return toView(row);
    },

    async archive(userId: string, id: string): Promise<BeneficiaryView> {
      const existing = await findOwned(userId, id);
      if (existing.archivedAt) return toView(existing);
      if (await hasLiveRule(id)) {
        throw new ConflictError(
          "BENEFICIARY_HAS_RULE",
          "Delete the split rule for this beneficiary before removing it.",
        );
      }

      const row = await db.transaction(async (tx) => {
        const [archived] = await tx
          .update(beneficiaries)
          .set({ archivedAt: new Date(), updatedAt: new Date() })
          .where(and(eq(beneficiaries.id, id), eq(beneficiaries.userId, userId)))
          .returning();
        if (!archived) throw new NotFoundError("Beneficiary not found.");
        await writeAuditLog(tx, {
          action: "beneficiary.archived",
          actorUserId: userId,
          actorRole: "user",
          entityType: "beneficiary",
          entityId: id,
        });
        return archived;
      });

      return toView(row);
    },
  };
}

export type BeneficiaryService = ReturnType<typeof createBeneficiaryService>;

let defaultService: BeneficiaryService | undefined;

export function getBeneficiaryService(): BeneficiaryService {
  defaultService ??= createBeneficiaryService({
    db: getDb(),
    provider: {
      createVirtualAccount: (input, key) =>
        getPaymentProvider().createVirtualAccount(input, key),
      getVirtualAccount: (reference) => getPaymentProvider().getVirtualAccount(reference),
      listBanks: () => getPaymentProvider().listBanks(),
      resolveBankAccount: (input) => getPaymentProvider().resolveBankAccount(input),
      transfer: (input, key) => getPaymentProvider().transfer(input, key),
      getTransfer: (reference) => getPaymentProvider().getTransfer(reference),
    },
    encryptionKey: env().ENCRYPTION_KEY,
  });
  return defaultService;
}
