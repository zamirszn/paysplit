import {
  GraduationCap,
  HeartHandshake,
  House,
  PiggyBank,
  Plane,
  ReceiptText,
  ShieldAlert,
  Tag,
  TrendingUp,
  User,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

const CATEGORY_STYLE: Record<
  string,
  { label: string; bg: string; fg: string; iconBg: string }
> = {
  SAVINGS: { label: "Savings", bg: "bg-[#e9f8ec]", fg: "text-[#0f7a1c]", iconBg: "bg-[#0f9523]" },
  EMERGENCY: { label: "Emergency", bg: "bg-[#fff0ea]", fg: "text-[#b33112]", iconBg: "bg-[#fc4f24]" },
  INVESTMENT: { label: "Investment", bg: "bg-[#f3ebff]", fg: "text-[#6b22c9]", iconBg: "bg-[#8a38f5]" },
  TRAVEL: { label: "Travel", bg: "bg-[#ebf6fe]", fg: "text-[#1f6493]", iconBg: "bg-[#2271a3]" },
  RENT: { label: "Rent", bg: "bg-[#fff4e8]", fg: "text-[#8a4a00]", iconBg: "bg-[#b56200]" },
  BILLS: { label: "Bills", bg: "bg-[#f5f5f5]", fg: "text-[#414141]", iconBg: "bg-[#5f5f5f]" },
  EDUCATION: { label: "Education", bg: "bg-[#ebf6fe]", fg: "text-[#1f6493]", iconBg: "bg-[#2271a3]" },
  FAMILY: { label: "Family Support", bg: "bg-[#f3ebff]", fg: "text-[#6b22c9]", iconBg: "bg-[#8a38f5]" },
  PERSONAL: { label: "Personal", bg: "bg-[#f5f5f5]", fg: "text-[#414141]", iconBg: "bg-[#5f5f5f]" },
  UTILITIES: { label: "Utilities", bg: "bg-[#fff4e8]", fg: "text-[#8a4a00]", iconBg: "bg-[#b56200]" },
  SALARY: { label: "Salary", bg: "bg-[#e9f8ec]", fg: "text-[#0f7a1c]", iconBg: "bg-[#0f7a1c]" },
  SALARY_RECEIVED: { label: "Salary", bg: "bg-[#e9f8ec]", fg: "text-[#0f7a1c]", iconBg: "bg-[#0f7a1c]" },
  BENEFICIARY_TRANSFER: { label: "Beneficiary", bg: "bg-[#f5f5f5]", fg: "text-[#414141]", iconBg: "bg-[#5f5f5f]" },
  WALLET_TO_SALARY: { label: "Wallet", bg: "bg-[#ebf6fe]", fg: "text-[#1f6493]", iconBg: "bg-[#2271a3]" },
  REFUND_OR_REVERSAL: { label: "Refund", bg: "bg-[#e9f8ec]", fg: "text-[#0f7a1c]", iconBg: "bg-[#0f7a1c]" },
  FEE: { label: "Fee", bg: "bg-[#f5f5f5]", fg: "text-[#414141]", iconBg: "bg-[#5f5f5f]" },
  ADJUSTMENT: { label: "Adjustment", bg: "bg-[#f5f5f5]", fg: "text-[#414141]", iconBg: "bg-[#5f5f5f]" },
  OTHER: { label: "Other", bg: "bg-[#f5f5f5]", fg: "text-[#414141]", iconBg: "bg-[#5f5f5f]" },
};

const CATEGORY_ICON: Record<string, LucideIcon> = {
  SAVINGS: PiggyBank,
  EMERGENCY: ShieldAlert,
  INVESTMENT: TrendingUp,
  TRAVEL: Plane,
  RENT: House,
  BILLS: ReceiptText,
  EDUCATION: GraduationCap,
  FAMILY: HeartHandshake,
  PERSONAL: User,
  UTILITIES: Zap,
  SALARY: Wallet,
  SALARY_RECEIVED: Wallet,
  BENEFICIARY_TRANSFER: HeartHandshake,
  WALLET_TO_SALARY: Wallet,
  REFUND_OR_REVERSAL: TrendingUp,
  FEE: ReceiptText,
  ADJUSTMENT: Tag,
  OTHER: Tag,
};

export function categoryStyle(category: string) {
  return CATEGORY_STYLE[category.toUpperCase()] ?? CATEGORY_STYLE.OTHER!;
}

export function CategoryIcon({
  category,
  className,
}: {
  category: string;
  className?: string;
}) {
  const Icon = CATEGORY_ICON[category.toUpperCase()] ?? Tag;
  return <Icon className={cn("size-5", className)} aria-hidden />;
}

export const WALLET_CATEGORIES = [
  "SAVINGS",
  "EMERGENCY",
  "RENT",
  "BILLS",
  "EDUCATION",
  "TRAVEL",
  "INVESTMENT",
  "OTHER",
] as const;

export const BENEFICIARY_CATEGORIES = [
  "FAMILY",
  "PERSONAL",
  "RENT",
  "UTILITIES",
  "EDUCATION",
  "BILLS",
  "OTHER",
] as const;

export function categoryLabel(category: string): string {
  return categoryStyle(category).label;
}

export function CategoryChip({ category, className }: { category: string; className?: string }) {
  const style = categoryStyle(category);
  return (
    <span
      className={cn(
        "inline-flex whitespace-nowrap rounded-md border border-border bg-white px-2 py-0.5 text-xs text-[#414141]",
        className,
      )}
    >
      {style.label}
    </span>
  );
}

export function CategoryTile({ category, className }: { category: string; className?: string }) {
  const style = categoryStyle(category);
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-lg text-sm font-semibold",
        style.bg,
        style.fg,
        className,
      )}
      aria-hidden
    >
      {style.label.slice(0, 1)}
    </span>
  );
}
