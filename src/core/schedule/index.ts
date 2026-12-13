/**
 * Pure calendar helpers for the expected salary day. PaySplit launches in
 * Nigeria: dates are evaluated in Africa/Lagos (UTC+1, no DST) and returned as
 * calendar dates (`YYYY-MM-DD`). Salary day is display/planning metadata only;
 * it never schedules or triggers a split.
 */

const LAGOS_OFFSET_MS = 60 * 60 * 1_000;

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Clamp a desired day (1-31) to the last valid day of that month. */
export function clampDayToMonth(year: number, monthIndex: number, day: number): number {
  const clamped = Math.min(Math.max(day, 1), 31);
  return Math.min(clamped, daysInMonth(year, monthIndex));
}

function lagosParts(from: Date): { year: number; month: number; day: number } {
  const shifted = new Date(from.getTime() + LAGOS_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
  };
}

function formatDate(year: number, monthIndex: number, day: number): string {
  const month = String(monthIndex + 1).padStart(2, "0");
  return `${year}-${month}-${String(day).padStart(2, "0")}`;
}

/**
 * The next occurrence of `expectedSalaryDay` on or after `from`'s Lagos date.
 * A 31st is clamped to 28/29/30 as required by the target month.
 */
export function nextSalaryDate(expectedSalaryDay: number, from: Date = new Date()): string {
  if (
    !Number.isInteger(expectedSalaryDay) ||
    expectedSalaryDay < 1 ||
    expectedSalaryDay > 31
  ) {
    throw new RangeError("expectedSalaryDay must be an integer between 1 and 31");
  }

  const { year, month, day } = lagosParts(from);
  const thisMonthDay = clampDayToMonth(year, month, expectedSalaryDay);

  if (thisMonthDay >= day) {
    return formatDate(year, month, thisMonthDay);
  }

  const nextYear = month === 11 ? year + 1 : year;
  const nextMonth = (month + 1) % 12;
  return formatDate(nextYear, nextMonth, clampDayToMonth(nextYear, nextMonth, expectedSalaryDay));
}

/** Salary receipt drives the split, so the next split date is the salary date. */
export function nextSplitDate(expectedSalaryDay: number, from: Date = new Date()): string {
  return nextSalaryDate(expectedSalaryDay, from);
}
