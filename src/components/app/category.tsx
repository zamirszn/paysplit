import { cn } from "@/lib/utils";

const CATEGORY_STYLE: Record<string, { label: string; bg: string; fg: string }> = {
  SAVINGS: { label: "Savings", bg: "bg-[#e9f8ec]", fg: "text-[#0f7a1c]" },
  EMERGENCY: { label: "Emergency", bg: "bg-[#fff0ea]", fg: "text-[#c23a15]" },
  INVESTMENT: { label: "Investment", bg: "bg-[#f3ebff]", fg: "text-[#6b22c9]" },
  TRAVEL: { label: "Travel", bg: "bg-[#ebf6fe]", fg: "text-[#1f6493]" },
  RENT: { label: "Rent", bg: "bg-[#fff4e8]", fg: "text-[#9a5300]" },
  BILLS: { label: "Bills", bg: "bg-[#f5f5f5]", fg: "text-[#414141]" },
  EDUCATION: { label: "Education", bg: "bg-[#ebf6fe]", fg: "text-[#1f6493]" },
  FAMILY: { label: "Family Support", bg: "bg-[#f3ebff]", fg: "text-[#6b22c9]" },
  PERSONAL: { label: "Personal", bg: "bg-[#f5f5f5]", fg: "text-[#414141]" },
  UTILITIES: { label: "Utilities", bg: "bg-[#fff4e8]", fg: "text-[#9a5300]" },
  SALARY: { label: "Salary", bg: "bg-[#e9f8ec]", fg: "text-[#0f7a1c]" },
  OTHER: { label: "Other", bg: "bg-[#f5f5f5]", fg: "text-[#414141]" },
};

export function categoryStyle(category: string) {
  return CATEGORY_STYLE[category.toUpperCase()] ?? CATEGORY_STYLE.OTHER!;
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
