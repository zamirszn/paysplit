import {
  Activity,
  GraduationCap,
  Home,
  Landmark,
  PiggyBank,
  Plane,
  ReceiptText,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { naira } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface CategoryVisual {
  label: string;
  icon: LucideIcon;
  /** Light card surface used on wallet / beneficiary cards. */
  cardBg: string;
  /** Solid tile behind the white icon. */
  tileBg: string;
  /** Text/icon colour on light surfaces. */
  fg: string;
  /** Light icon background for compact rows. */
  iconBg: string;
}

const CATEGORY_VISUALS: Record<string, CategoryVisual> = {
  SAVINGS: {
    label: "Savings",
    icon: PiggyBank,
    cardBg: "bg-[#eefbf0]",
    tileBg: "bg-[#0f9523]",
    fg: "text-[#0f7a1c]",
    iconBg: "bg-[#e9f8ec]",
  },
  EMERGENCY: {
    label: "Emergency",
    icon: Activity,
    cardBg: "bg-[#fff5f0]",
    tileBg: "bg-[#fc4f24]",
    fg: "text-[#c23a15]",
    iconBg: "bg-[#fff0ea]",
  },
  INVESTMENT: {
    label: "Investment",
    icon: Wallet,
    cardBg: "bg-[#f8f2ff]",
    tileBg: "bg-[#8a38f5]",
    fg: "text-[#6b22c9]",
    iconBg: "bg-[#f3ebff]",
  },
  TRAVEL: {
    label: "Travel",
    icon: Plane,
    cardBg: "bg-[#eff8ff]",
    tileBg: "bg-[#1f6493]",
    fg: "text-[#1f6493]",
    iconBg: "bg-[#ebf6fe]",
  },
  RENT: {
    label: "Rent",
    icon: Home,
    cardBg: "bg-[#fff7ed]",
    tileBg: "bg-[#b45309]",
    fg: "text-[#9a5300]",
    iconBg: "bg-[#fff4e8]",
  },
  BILLS: {
    label: "Bills",
    icon: ReceiptText,
    cardBg: "bg-[#f5f5f5]",
    tileBg: "bg-[#4b4b4b]",
    fg: "text-[#414141]",
    iconBg: "bg-[#f5f5f5]",
  },
  EDUCATION: {
    label: "Education",
    icon: GraduationCap,
    cardBg: "bg-[#eff8ff]",
    tileBg: "bg-[#1f6493]",
    fg: "text-[#1f6493]",
    iconBg: "bg-[#ebf6fe]",
  },
  FAMILY: {
    label: "Family Support",
    icon: Users,
    cardBg: "bg-[#f8f2ff]",
    tileBg: "bg-[#8a38f5]",
    fg: "text-[#6b22c9]",
    iconBg: "bg-[#f3ebff]",
  },
  PERSONAL: {
    label: "Personal",
    icon: Wallet,
    cardBg: "bg-[#f5f5f5]",
    tileBg: "bg-[#4b4b4b]",
    fg: "text-[#414141]",
    iconBg: "bg-[#f5f5f5]",
  },
  UTILITIES: {
    label: "Utilities",
    icon: ReceiptText,
    cardBg: "bg-[#fff7ed]",
    tileBg: "bg-[#b45309]",
    fg: "text-[#9a5300]",
    iconBg: "bg-[#fff4e8]",
  },
  SALARY: {
    label: "Salary",
    icon: Landmark,
    cardBg: "bg-[#eefbf0]",
    tileBg: "bg-[#0f9523]",
    fg: "text-[#0f7a1c]",
    iconBg: "bg-[#e9f8ec]",
  },
  OTHER: {
    label: "Other",
    icon: Wallet,
    cardBg: "bg-[#f5f5f5]",
    tileBg: "bg-[#4b4b4b]",
    fg: "text-[#414141]",
    iconBg: "bg-[#f5f5f5]",
  },
};

export function categoryVisual(category: string): CategoryVisual {
  return CATEGORY_VISUALS[category.toUpperCase()] ?? CATEGORY_VISUALS.OTHER!;
}

/** Small category icon used inside activity rows. */
export function CategoryGlyph({
  category,
  className,
}: {
  category: string;
  className?: string;
}) {
  const visual = categoryVisual(category);
  const Icon = visual.icon;
  return (
    <span
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-full",
        visual.iconBg,
        visual.fg,
        className,
      )}
      aria-hidden
    >
      <Icon className="size-3" />
    </span>
  );
}

/** Larger rounded category tile used on mobile activity rows. */
export function CategorySquare({
  category,
  className,
}: {
  category: string;
  className?: string;
}) {
  const visual = categoryVisual(category);
  const Icon = visual.icon;
  return (
    <span
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-lg",
        visual.iconBg,
        visual.fg,
        className,
      )}
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
  );
}

/**
 * Hatched savings-target bar with the circular knob from the Figma wallet
 * cards. Values are display-only percentages derived from basis points.
 */
export function WalletTargetProgress({
  value,
  targetMinor,
  className,
  label = "Target",
}: {
  value: number | null;
  targetMinor: string | null;
  className?: string;
  label?: string;
}) {
  const clamped = value === null ? 0 : Math.min(Math.max(value, 0), 100);
  const percentText = value === null ? "—" : `${Math.round(clamped)}%`;

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-[#555653]">
          {targetMinor ? `${label}: ${naira(targetMinor)}` : "No savings target set"}
        </span>
        <span className="font-semibold text-[#323232] tabular-nums">{percentText}</span>
      </div>
      {value !== null ? (
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(clamped)}
          aria-label={`${label} progress`}
          className="relative mt-2.5 h-6 w-full rounded-full bg-black/[0.06]"
        >
          <div
            className="h-full rounded-full bg-[#2f2f2f]"
            style={{
              width: `${clamped}%`,
              backgroundImage:
                "repeating-linear-gradient(135deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 2px, transparent 2px, transparent 8px)",
            }}
          />
          <span
            aria-hidden
            className="absolute top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#c2c2c2] bg-gradient-to-b from-white to-[#d7d7d7] shadow-[0_2px_6px_rgba(0,0,0,0.18)]"
            style={{ left: `${clamped}%` }}
          />
        </div>
      ) : (
        <div
          className="mt-2.5 h-6 w-full rounded-full border border-dashed border-black/15"
          aria-hidden
        />
      )}
    </div>
  );
}
