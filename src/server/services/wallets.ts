import { and, asc, eq, isNull } from "drizzle-orm";

import { writeAuditLog } from "@/server/audit/log";
import { getDb } from "@/server/db/client";
import {
  splitRules,
  wallets,
  type Wallet,
  type WalletCategory,
} from "@/server/db/schema/destinations";
import type { AppDb } from "@/server/db/types";
import { getAccountBalance } from "@/server/ledger/balances";
import { getOrCreateWalletAccount } from "@/server/ledger/accounts";
import { ledgerAccounts } from "@/server/db/schema/ledger";
import { ConflictError, NotFoundError, ValidationError } from "@/server/services/errors";

export interface WalletView {
  id: string;
  name: string;
  category: WalletCategory;
  targetMinor: string | null;
  description: string | null;
  balanceMinor: string;
  /** Informational progress against the target, in basis points. */
  targetProgressBps: number | null;
  archivedAt: string | null;
  createdAt: string;
}

export interface LinkedRuleSummary {
  id: string;
  name: string;
  method: "FIXED" | "PERCENT";
  fixedMinor: string | null;
  percentBps: number | null;
  priority: number;
  status: string;
}

export interface WalletDetailView extends WalletView {
  rule: LinkedRuleSummary | null;
}

export interface WalletServiceDeps {
  db: AppDb;
}

const NAME_MAX = 80;
const DESCRIPTION_MAX = 500;

function progressBps(balanceMinor: bigint, targetMinor: bigint | null): number | null {
  if (!targetMinor || targetMinor <= 0n) return null;
  return Number((balanceMinor * 10_000n) / targetMinor);
}

async function balanceFor(db: AppDb, walletId: string): Promise<bigint> {
  const [account] = await db
    .select()
    .from(ledgerAccounts)
    .where(
      and(
        eq(ledgerAccounts.type, "USER_WALLET"),
        eq(ledgerAccounts.walletId, walletId),
      ),
    )
    .limit(1);
  if (!account) return 0n;
  return (await getAccountBalance(db, account.id))?.balanceMinor ?? 0n;
}

function toView(row: Wallet, balanceMinor: bigint): WalletView {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    targetMinor: row.targetMinor === null ? null : row.targetMinor.toString(),
    description: row.description,
    balanceMinor: balanceMinor.toString(),
    targetProgressBps: progressBps(balanceMinor, row.targetMinor),
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function normaliseName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > NAME_MAX) {
    throw new ValidationError("Enter a wallet name.", {
      name: [`must be 1-${NAME_MAX} characters`],
    });
  }
  return trimmed;
}

export function createWalletService({ db }: WalletServiceDeps) {
  async function findOwned(userId: string, walletId: string): Promise<Wallet> {
    const [row] = await db
      .select()
      .from(wallets)
      .where(and(eq(wallets.id, walletId), eq(wallets.userId, userId)))
      .limit(1);
    if (!row) throw new NotFoundError("Wallet not found.");
    return row;
  }

  async function ruleFor(walletId: string): Promise<LinkedRuleSummary | null> {
    const [rule] = await db
      .select()
      .from(splitRules)
      .where(and(eq(splitRules.walletId, walletId), isNull(splitRules.deletedAt)))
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
    async list(userId: string, options: { includeArchived?: boolean } = {}): Promise<WalletView[]> {
      const where = options.includeArchived
        ? eq(wallets.userId, userId)
        : and(eq(wallets.userId, userId), isNull(wallets.archivedAt));

      const rows = await db.select().from(wallets).where(where).orderBy(asc(wallets.createdAt));
      const views: WalletView[] = [];
      for (const row of rows) {
        views.push(toView(row, await balanceFor(db, row.id)));
      }
      return views;
    },

    async get(userId: string, walletId: string): Promise<WalletDetailView> {
      const row = await findOwned(userId, walletId);
      return {
        ...toView(row, await balanceFor(db, row.id)),
        rule: await ruleFor(row.id),
      };
    },

    async create(
      userId: string,
      input: {
        name: string;
        category: WalletCategory;
        targetMinor?: bigint | null;
        description?: string | null;
      },
    ): Promise<WalletView> {
      const name = normaliseName(input.name);
      if (input.targetMinor !== undefined && input.targetMinor !== null && input.targetMinor <= 0n) {
        throw new ValidationError("Target amount must be positive.", {
          targetMinor: ["must be a positive amount"],
        });
      }
      if (input.description && input.description.length > DESCRIPTION_MAX) {
        throw new ValidationError("Description is too long.", {
          description: [`must be at most ${DESCRIPTION_MAX} characters`],
        });
      }

      const view = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(wallets)
          .values({
            userId,
            name,
            category: input.category,
            targetMinor: input.targetMinor ?? null,
            description: input.description?.trim() || null,
          })
          .returning();
        if (!row) throw new Error("wallet could not be created");

        await getOrCreateWalletAccount(tx, row.id);
        await writeAuditLog(tx, {
          action: "wallet.created",
          actorUserId: userId,
          actorRole: "user",
          entityType: "wallet",
          entityId: row.id,
          metadata: { category: row.category, hasTarget: row.targetMinor !== null },
        });

        return toView(row, 0n);
      });

      return view;
    },

    async update(
      userId: string,
      walletId: string,
      input: {
        name?: string;
        category?: WalletCategory;
        targetMinor?: bigint | null;
        description?: string | null;
      },
    ): Promise<WalletView> {
      const existing = await findOwned(userId, walletId);
      if (existing.archivedAt) throw new ConflictError("WALLET_ARCHIVED", "This wallet is archived.");

      const patch: Partial<typeof wallets.$inferInsert> = { updatedAt: new Date() };
      if (input.name !== undefined) patch.name = normaliseName(input.name);
      if (input.category !== undefined) patch.category = input.category;
      if (input.targetMinor !== undefined) {
        if (input.targetMinor !== null && input.targetMinor <= 0n) {
          throw new ValidationError("Target amount must be positive.", {
            targetMinor: ["must be a positive amount"],
          });
        }
        patch.targetMinor = input.targetMinor;
      }
      if (input.description !== undefined) {
        if (input.description && input.description.length > DESCRIPTION_MAX) {
          throw new ValidationError("Description is too long.", {
            description: [`must be at most ${DESCRIPTION_MAX} characters`],
          });
        }
        patch.description = input.description?.trim() || null;
      }

      const row = await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(wallets)
          .set(patch)
          .where(and(eq(wallets.id, walletId), eq(wallets.userId, userId)))
          .returning();
        if (!updated) throw new NotFoundError("Wallet not found.");

        await writeAuditLog(tx, {
          action: "wallet.updated",
          actorUserId: userId,
          actorRole: "user",
          entityType: "wallet",
          entityId: walletId,
          metadata: { fields: Object.keys(patch).filter((key) => key !== "updatedAt") },
        });
        return updated;
      });

      return toView(row, await balanceFor(db, row.id));
    },

    /** Soft archive. Refuses while funds or a live rule remain. */
    async archive(userId: string, walletId: string): Promise<WalletView> {
      const existing = await findOwned(userId, walletId);
      if (existing.archivedAt) return toView(existing, await balanceFor(db, walletId));

      const balance = await balanceFor(db, walletId);
      if (balance !== 0n) {
        throw new ConflictError(
          "WALLET_HAS_BALANCE",
          "Move the wallet balance to your salary account before removing this wallet.",
        );
      }
      if (await ruleFor(walletId)) {
        throw new ConflictError(
          "WALLET_HAS_RULE",
          "Delete the split rule for this wallet before removing it.",
        );
      }

      const row = await db.transaction(async (tx) => {
        const [archived] = await tx
          .update(wallets)
          .set({ archivedAt: new Date(), updatedAt: new Date() })
          .where(and(eq(wallets.id, walletId), eq(wallets.userId, userId)))
          .returning();
        if (!archived) throw new NotFoundError("Wallet not found.");
        await writeAuditLog(tx, {
          action: "wallet.archived",
          actorUserId: userId,
          actorRole: "user",
          entityType: "wallet",
          entityId: walletId,
        });
        return archived;
      });

      return toView(row, 0n);
    },
  };
}

export type WalletService = ReturnType<typeof createWalletService>;

let defaultService: WalletService | undefined;

export function getWalletService(): WalletService {
  defaultService ??= createWalletService({ db: getDb() });
  return defaultService;
}

export { balanceFor as getWalletBalance };
