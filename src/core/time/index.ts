/**
 * Calendar/time helpers for statement periods and display. PaySplit launches in
 * Nigeria, so day/month boundaries are evaluated in Africa/Lagos (UTC+1, no
 * DST). All persisted timestamps stay UTC; only the boundaries and labels are
 * converted. Pure: no I/O.
 */

export const APP_TIMEZONE = "Africa/Lagos";
const LAGOS_OFFSET_MS = 60 * 60 * 1_000;
const DAY_MS = 24 * 60 * 60 * 1_000;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export interface UtcRange {
  /** Inclusive start. */
  from: Date;
  /** Exclusive end. */
  to: Date;
}

function lagosParts(from: Date): { year: number; month: number; day: number } {
  const shifted = new Date(from.getTime() + LAGOS_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
  };
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

/** Lagos calendar date (`YYYY-MM-DD`) for an instant. */
export function lagosDateKey(at: Date): string {
  const { year, month, day } = lagosParts(at);
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

/** Lagos calendar month (`YYYY-MM`) for an instant. */
export function lagosMonthKey(at: Date): string {
  const { year, month } = lagosParts(at);
  return `${year}-${pad(month + 1)}`;
}

/** Month label, e.g. `December 2026`. */
export function monthLabel(year: number, monthIndex: number): string {
  if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    throw new RangeError("monthIndex must be between 0 and 11");
  }
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}

/** Start and exclusive end of a Lagos calendar month. */
export function lagosMonthWindow(year: number, monthIndex: number): UtcRange {
  if (!Number.isInteger(year) || year < 1970 || year > 9999) {
    throw new RangeError("year is out of range");
  }
  if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    throw new RangeError("monthIndex must be between 0 and 11");
  }
  return {
    from: new Date(Date.UTC(year, monthIndex, 1) - LAGOS_OFFSET_MS),
    to: new Date(Date.UTC(year, monthIndex + 1, 1) - LAGOS_OFFSET_MS),
  };
}

/** The Lagos month containing `at` and its label/key. */
export function currentLagosMonth(at: Date = new Date()): UtcRange & {
  year: number;
  monthIndex: number;
  key: string;
  label: string;
} {
  const { year, month } = lagosParts(at);
  return {
    ...lagosMonthWindow(year, month),
    year,
    monthIndex: month,
    key: `${year}-${pad(month + 1)}`,
    label: monthLabel(year, month),
  };
}

/** The Lagos month before the one containing `at`. */
export function previousLagosMonth(at: Date = new Date()): UtcRange & {
  year: number;
  monthIndex: number;
  key: string;
  label: string;
} {
  const { year, month } = lagosParts(at);
  const prevYear = month === 0 ? year - 1 : year;
  const prevMonth = month === 0 ? 11 : month - 1;
  return {
    ...lagosMonthWindow(prevYear, prevMonth),
    year: prevYear,
    monthIndex: prevMonth,
    key: `${prevYear}-${pad(prevMonth + 1)}`,
    label: monthLabel(prevYear, prevMonth),
  };
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses a `YYYY-MM-DD` Lagos calendar date into a UTC instant at local
 * midnight. Rejects impossible dates (e.g. 2026-02-30).
 */
export function lagosDateStartUtc(dateOnly: string): Date {
  const match = DATE_ONLY.exec(dateOnly);
  if (!match) throw new RangeError("date must be YYYY-MM-DD");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMidnight = Date.UTC(year, month - 1, day);
  const check = new Date(utcMidnight);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new RangeError("date is not a real calendar date");
  }
  return new Date(utcMidnight - LAGOS_OFFSET_MS);
}

/** Inclusive `from`/`to` Lagos dates → `[from, toExclusive)` UTC range. */
export function lagosDateRange(from: string, to: string): UtcRange {
  const start = lagosDateStartUtc(from);
  const endInclusive = lagosDateStartUtc(to);
  if (endInclusive < start) throw new RangeError("from must be on or before to");
  return { from: start, to: new Date(endInclusive.getTime() + DAY_MS) };
}

/** Number of Lagos calendar days in an inclusive date range. */
export function lagosDayCount(from: string, to: string): number {
  const range = lagosDateRange(from, to);
  return Math.round((range.to.getTime() - range.from.getTime()) / DAY_MS);
}

const dateTimeFormatter = new Intl.DateTimeFormat("en-NG", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: APP_TIMEZONE,
});

/** Human-readable Lagos timestamp, e.g. `13 Dec 2026, 10:15`. */
export function formatLagosDateTime(at: Date): string {
  return dateTimeFormatter.format(at);
}
