import {
  CircleDollarSign,
  GraduationCap,
  HeartHandshake,
  House,
  Lamp,
  Landmark,
  LifeBuoy,
  PiggyBank,
  Plane,
  ReceiptText,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { categoryStyle } from "@/components/app/category";
import { cn } from "@/lib/utils";
import type { TransactionView } from "@/server/services/transactions";

export interface TransactionCategory {
  /** Known wallet/beneficiary category key, or a transaction-type fallback. */
  key: string;
  label: string;
  icon: LucideIcon;
  softBg: string;
  softFg: string;
  tileBg: string;
}

const ICON_BY_CATEGORY: Record<string, LucideIcon> = {
  SAVINGS: PiggyBank,
  EMERGENCY: LifeBuoy,
  INVESTMENT: TrendingUp,
  TRAVEL: Plane,
  RENT: House,
  BILLS: ReceiptText,
  EDUCATION: GraduationCap,
  FAMILY: HeartHandshake,
  PERSONAL: UserRound,
  UTILITIES: Lamp,
  SALARY: Landmark,
  OTHER: Wallet,
};

const TILE_BG_BY_CATEGORY: Record<string, string> = {
  SAVINGS: "#0f9523",
  EMERGENCY: "#fc4f24",
  INVESTMENT: "#8a38f5",
  TRAVEL: "#1f6493",
  RENT: "#9a5300",
  BILLS: "#414141",
  EDUCATION: "#1f6493",
  FAMILY: "#6b22c9",
  PERSONAL: "#414141",
  UTILITIES: "#9a5300",
  SALARY: "#0f9523",
  OTHER: "#414141",
};

const FALLBACK_CATEGORIES: Record<string, TransactionCategory> = {
  WALLET: {
    key: "WALLET",
    label: "Wallet",
    icon: Wallet,
    softBg: "bg-[#ebf6fe]",
    softFg: "text-[#1f6493]",
    tileBg: "#1f6493",
  },
  BENEFICIARY: {
    key: "BENEFICIARY",
    label: "Beneficiary",
    icon: HeartHandshake,
    softBg: "bg-[#f3ebff]",
    softFg: "text-[#6b22c9]",
    tileBg: "#6b22c9",
  },
  SALARY: {
    key: "SALARY",
    label: "Salary",
    icon: Landmark,
    softBg: "bg-[#e9f8ec]",
    softFg: "text-[#0f7a1c]",
    tileBg: "#0f9523",
  },
  REVERSAL: {
    key: "REVERSAL",
    label: "Reversal",
    icon: RotateCcw,
    softBg: "bg-[#fff4e8]",
    softFg: "text-[#9a5300]",
    tileBg: "#9a5300",
  },
  FEE: {
    key: "FEE",
    label: "Fee",
    icon: ReceiptText,
    softBg: "bg-[#f5f5f5]",
    softFg: "text-[#414141]",
    tileBg: "#414141",
  },
  ADJUSTMENT: {
    key: "ADJUSTMENT",
    label: "Adjustment",
    icon: SlidersHorizontal,
    softBg: "bg-[#f5f5f5]",
    softFg: "text-[#414141]",
    tileBg: "#414141",
  },
};

/** Resolve a known wallet/beneficiary category (or a transaction fallback). */
export function knownCategory(key: string): TransactionCategory {
  const normalised = key.toUpperCase();
  const fallback = FALLBACK_CATEGORIES[normalised];
  if (fallback) return fallback;

  const style = categoryStyle(normalised);
  const canonical = Object.prototype.hasOwnProperty.call(ICON_BY_CATEGORY, normalised)
    ? normalised
    : "OTHER";
  return {
    key: canonical,
    label: style.label,
    icon: ICON_BY_CATEGORY[canonical] ?? CircleDollarSign,
    softBg: style.bg,
    softFg: style.fg,
    tileBg: TILE_BG_BY_CATEGORY[canonical] ?? "#414141",
  };
}

/**
 * Category chip/icon for a ledger transaction. The transaction API does not
 * embed wallet/beneficiary categories, so the page supplies id → category maps
 * from the user's own wallets and beneficiaries. Fallbacks are honest labels
 * (Wallet, Beneficiary, Salary, Reversal, Fee, Adjustment).
 */
export function resolveTransactionCategory(
  transaction: Pick<TransactionView, "type" | "walletId" | "beneficiaryId">,
  walletCategories: ReadonlyMap<string, string>,
  beneficiaryCategories: ReadonlyMap<string, string>,
): TransactionCategory {
  switch (transaction.type) {
    case "SALARY_RECEIVED":
    case "WALLET_TO_SALARY":
      return knownCategory("SALARY");
    case "WALLET_ALLOCATION": {
      const category = transaction.walletId
        ? walletCategories.get(transaction.walletId)
        : undefined;
      return category ? knownCategory(category) : knownCategory("WALLET");
    }
    case "BENEFICIARY_TRANSFER": {
      const category = transaction.beneficiaryId
        ? beneficiaryCategories.get(transaction.beneficiaryId)
        : undefined;
      return category ? knownCategory(category) : knownCategory("BENEFICIARY");
    }
    case "REFUND_OR_REVERSAL":
      return knownCategory("REVERSAL");
    case "FEE":
      return knownCategory("FEE");
    case "ADJUSTMENT":
      return knownCategory("ADJUSTMENT");
    default:
      return knownCategory("OTHER");
  }
}

export function TransactionCategoryIcon({
  category,
  variant = "soft",
  size = "md",
  className,
}: {
  category: TransactionCategory;
  variant?: "soft" | "tile";
  size?: "sm" | "md";
  className?: string;
}) {
  const Icon = category.icon;

  if (variant === "tile") {
    return (
      <span
        className={cn(
          "grid shrink-0 place-items-center rounded-lg text-white",
          size === "sm" ? "size-9" : "size-10",
          className,
        )}
        style={{ backgroundColor: category.tileBg }}
        aria-hidden
      >
        <Icon className={size === "sm" ? "size-4" : "size-5"} />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-full",
        category.softBg,
        category.softFg,
        className,
      )}
      aria-hidden
    >
      <Icon className="size-3" />
    </span>
  );
}

export function TransactionCategoryChip({ category }: { category: TransactionCategory }) {
  return (
    <span className="inline-flex whitespace-nowrap rounded-md border border-border bg-white px-2 py-1 text-xs text-[#414141]">
      {category.label}
    </span>
  );
}
