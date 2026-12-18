/**
 * Presentation helpers for the admin console. Pure functions only — no I/O,
 * no money arithmetic (amounts are always formatted through `@/lib/format`).
 */

const LAGOS_TIME_ZONE = "Africa/Lagos";

export function greetingForNow(now: Date = new Date()): string {
  const hourPart = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hourCycle: "h23",
    timeZone: LAGOS_TIME_ZONE,
  }).format(now);
  const hour = Number(hourPart);
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function ordinalSuffix(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return "th";
  switch (day % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

export function ordinalDay(day: number): string {
  if (!Number.isFinite(day) || day < 1) return String(day);
  return `${day}${ordinalSuffix(day)}`;
}

export function isoDateLabel(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toISOString().slice(0, 10);
}

/** Example: `{ weekday: "Saturday", rest: "December 25th, 2025" }`. */
export function greetingDateParts(now: Date = new Date()): { weekday: string; rest: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: LAGOS_TIME_ZONE,
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const day = Number(value("day"));
  return {
    weekday: value("weekday"),
    rest: `${value("month")} ${day}${ordinalSuffix(day)}, ${value("year")}`,
  };
}

export type KycTone = "verified" | "pending" | "danger" | "muted";

export const KYC_TONE_CLASS: Record<KycTone, string> = {
  verified: "text-[#0f7a1c]",
  pending: "text-[#9a5300]",
  danger: "text-[#a83423]",
  muted: "text-[#555653]",
};

export interface KycSummary {
  label: string;
  detail: string;
  tone: KycTone;
}

export function kycSummary(status: string | null | undefined): KycSummary {
  switch ((status ?? "NOT_STARTED").toUpperCase()) {
    case "APPROVED":
      return { label: "Verified", detail: "KYC approved", tone: "verified" };
    case "PENDING_REVIEW":
      return { label: "Pending", detail: "Awaiting compliance review", tone: "pending" };
    case "IN_PROGRESS":
      return { label: "In progress", detail: "Verification not finished", tone: "pending" };
    case "ACTION_REQUIRED":
      return { label: "Action required", detail: "Additional checks needed", tone: "pending" };
    case "REVERIFICATION_REQUIRED":
      return { label: "Reverification", detail: "Identity needs re-checking", tone: "pending" };
    case "REJECTED":
      return { label: "Rejected", detail: "Verification declined", tone: "danger" };
    default:
      return { label: "Unverified", detail: "Not started", tone: "muted" };
  }
}

/** StatusPill has no "Completed" alias for execution status `SUCCESSFUL`. */
export function splitStatusForPill(status: string | null | undefined): string | null {
  if (!status) return null;
  if (status === "SUCCESSFUL") return "COMPLETED";
  return status;
}

export function shortReference(reference: string, max = 22): string {
  if (reference.length <= max) return reference;
  const head = reference.slice(0, Math.max(8, max - 7));
  return `${head}…${reference.slice(-4)}`;
}

export function verificationRatePercent(approved: number, total: number): number {
  if (!Number.isFinite(approved) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.round((approved * 100) / total);
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat("en-NG").format(value);
}

/** String zero-check for integer minor-unit amounts (no arithmetic). */
export function hasNonZeroAmount(minor: string | null | undefined): boolean {
  if (!minor) return false;
  const trimmed = minor.trim();
  if (!trimmed) return false;
  return !/^0+$/.test(trimmed);
}
