import { describe, expect, it } from "vitest";

import {
  clampDayToMonth,
  daysInMonth,
  nextSalaryDate,
  nextSplitDate,
} from "@/core/schedule";

describe("schedule calendar", () => {
  it("knows month lengths including leap years", () => {
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(daysInMonth(2028, 1)).toBe(29);
    expect(daysInMonth(2026, 3)).toBe(30);
    expect(daysInMonth(2026, 0)).toBe(31);
  });

  it("clamps the expected day to the month end", () => {
    expect(clampDayToMonth(2026, 1, 31)).toBe(28);
    expect(clampDayToMonth(2028, 1, 31)).toBe(29);
    expect(clampDayToMonth(2026, 3, 31)).toBe(30);
    expect(clampDayToMonth(2026, 4, 25)).toBe(25);
  });

  it("returns this month's salary date when it is still ahead", () => {
    // 2026-12-13 in Lagos.
    const from = new Date("2026-12-13T10:00:00Z");
    expect(nextSalaryDate(25, from)).toBe("2026-12-25");
    expect(nextSalaryDate(31, from)).toBe("2026-12-31");
  });

  it("rolls to next month when the day has passed, clamping February", () => {
    const from = new Date("2026-02-27T10:00:00Z");
    expect(nextSalaryDate(25, from)).toBe("2026-03-25");
    // A 31st in February is the 28th (still ahead of the 27th).
    expect(nextSalaryDate(31, from)).toBe("2026-02-28");

    const febFirst = new Date("2026-02-01T10:00:00Z");
    expect(nextSalaryDate(31, febFirst)).toBe("2026-02-28");
  });

  it("uses the Lagos calendar near UTC midnight", () => {
    // 2026-12-24 23:30 UTC is already the 25th in Lagos.
    const from = new Date("2026-12-24T23:30:00Z");
    expect(nextSalaryDate(25, from)).toBe("2026-12-25");
  });

  it("uses the salary date as the next split date and validates input", () => {
    const from = new Date("2026-12-13T10:00:00Z");
    expect(nextSplitDate(25, from)).toBe(nextSalaryDate(25, from));
    expect(() => nextSalaryDate(0)).toThrow();
    expect(() => nextSalaryDate(32)).toThrow();
  });
});
