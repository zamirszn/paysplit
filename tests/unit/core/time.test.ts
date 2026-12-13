import { describe, expect, it } from "vitest";

import {
  currentLagosMonth,
  formatLagosDateTime,
  lagosDateKey,
  lagosDateRange,
  lagosDateStartUtc,
  lagosDayCount,
  lagosMonthKey,
  lagosMonthWindow,
  previousLagosMonth,
} from "@/core/time";

describe("Lagos calendar helpers", () => {
  it("derives the Lagos date across the UTC midnight boundary", () => {
    expect(lagosDateKey(new Date("2026-12-13T00:30:00Z"))).toBe("2026-12-13");
    expect(lagosDateKey(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(lagosMonthKey(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01");
  });

  it("builds month windows in Lagos local time", () => {
    const dec = lagosMonthWindow(2026, 11);
    expect(dec.from.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(dec.to.toISOString()).toBe("2026-12-31T23:00:00.000Z");
  });

  it("finds current and previous months", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    expect(currentLagosMonth(now)).toMatchObject({
      key: "2026-12",
      label: "December 2026",
    });
    expect(previousLagosMonth(now)).toMatchObject({
      key: "2026-11",
      label: "November 2026",
    });
    expect(previousLagosMonth(new Date("2027-01-05T12:00:00Z")).key).toBe("2026-12");
  });

  it("parses inclusive date ranges and rejects impossible dates", () => {
    expect(lagosDateStartUtc("2026-12-13").toISOString()).toBe("2026-12-12T23:00:00.000Z");
    const range = lagosDateRange("2026-12-01", "2026-12-31");
    expect(range.from.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(range.to.toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(lagosDayCount("2026-12-01", "2026-12-31")).toBe(31);
    expect(() => lagosDateStartUtc("2026-02-30")).toThrow(RangeError);
    expect(() => lagosDateStartUtc("13/12/2026")).toThrow(RangeError);
    expect(() => lagosDateRange("2026-12-31", "2026-12-01")).toThrow(RangeError);
  });

  it("formats a Lagos timestamp for documents", () => {
    expect(formatLagosDateTime(new Date("2026-12-13T09:05:00Z"))).toMatch(
      /13 Dec 2026, 10:05/,
    );
  });
});
