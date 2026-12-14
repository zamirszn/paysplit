import { formatMinor, type Currency } from "@/core/money";

/** Display-only money formatting. Storage and arithmetic stay bigint minor units. */
export function naira(
  minor: string | bigint | null | undefined,
  currency: Currency = "NGN",
): string {
  if (minor === null || minor === undefined || minor === "") return "—";
  try {
    const value = typeof minor === "bigint" ? minor : BigInt(minor);
    const formatted = formatMinor(value, currency);
    return formatted.endsWith(".00") ? formatted.slice(0, -3) : formatted;
  } catch {
    return "—";
  }
}

/** Signed display value for the transaction feed. */
export function signedNaira(
  minor: string | bigint,
  direction: "IN" | "OUT" | "INTERNAL",
): string {
  const value = naira(minor);
  if (value === "—") return value;
  if (direction === "OUT") return `-${value}`;
  if (direction === "IN") return `+${value}`;
  return value;
}

const dateFormatter = new Intl.DateTimeFormat("en-NG", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "Africa/Lagos",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-NG", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Africa/Lagos",
});

const dayFormatter = new Intl.DateTimeFormat("en-NG", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "Africa/Lagos",
});

export function dateLabel(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return dateFormatter.format(date);
}

export function dateTimeLabel(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return dateTimeFormatter.format(date).replace(",", " |");
}

export function todayLabel(now: Date = new Date()): string {
  return dayFormatter.format(now);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function bpsToPercent(bps: number | null | undefined): string {
  if (bps === null || bps === undefined) return "—";
  return `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}%`;
}

/** Basis points → 0–100 display value for progress bars. */
export function bpsToPercentNumber(bps: number | null | undefined): number | null {
  if (bps === null || bps === undefined) return null;
  return bps / 100;
}

export function percentLabel(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value)}%`;
}

/** Display-only ratio of two minor-unit amounts, in percent (0–100). */
export function ratioPercent(
  part: string | bigint | null | undefined,
  total: string | bigint | null | undefined,
): number {
  try {
    const partValue = typeof part === "bigint" ? part : BigInt(part ?? "0");
    const totalValue = typeof total === "bigint" ? total : BigInt(total ?? "0");
    if (totalValue <= 0n) return 0;
    return Number((partValue * 10_000n) / totalValue) / 100;
  } catch {
    return 0;
  }
}

export function humanise(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Convert a whole-naira input string to minor units without float math. */
export function nairaInputToMinor(input: string): bigint | null {
  const cleaned = input.replaceAll(",", "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [major, fraction = ""] = cleaned.split(".");
  return BigInt(major) * 100n + BigInt(fraction.padEnd(2, "0"));
}

/** Convert a percentage input (e.g. "15" or "12.5") to integer basis points. */
export function percentInputToBps(input: string): number | null {
  const cleaned = input.replace("%", "").trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
}

/** Minor units → editable major-unit input (no grouping separators). */
export function minorToInput(minor: string | bigint | null | undefined): string {
  if (minor === null || minor === undefined || minor === "") return "";
  try {
    const value = typeof minor === "bigint" ? minor : BigInt(minor);
    const major = value / 100n;
    const fraction = (value % 100n).toString().padStart(2, "0");
    return fraction === "00" ? major.toString() : `${major}.${fraction}`;
  } catch {
    return "";
  }
}
