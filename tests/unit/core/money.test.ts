import { describe, expect, it } from "vitest";

import {
  add,
  compare,
  formatMinor,
  fromMinorString,
  money,
  parseAmount,
  percentOfMinor,
  subtract,
  toMinorString,
} from "@/core/money";

describe("parseAmount", () => {
  it("parses whole naira", () => {
    expect(parseAmount("1234")).toBe(123_400n);
  });

  it("parses two decimal places", () => {
    expect(parseAmount("0.01")).toBe(1n);
    expect(parseAmount("600000.00")).toBe(60_000_000n);
    expect(parseAmount("1.5")).toBe(150n);
  });

  it("parses grouped amounts", () => {
    expect(parseAmount("1,234.56")).toBe(123_456n);
    expect(parseAmount("1,000,000")).toBe(100_000_000n);
  });

  it("trims surrounding whitespace", () => {
    expect(parseAmount("  10.25  ")).toBe(1_025n);
  });

  it("rejects more than two decimal places", () => {
    expect(() => parseAmount("1.234")).toThrow(RangeError);
  });

  it("rejects negatives and non-numeric input", () => {
    for (const input of ["-1", "abc", "", " ", "1.", ".5", "1,23.00", "1e3", "+1"]) {
      expect(() => parseAmount(input), input).toThrow(RangeError);
    }
  });

  it("does not lose precision on very large values", () => {
    expect(parseAmount("90071992547409.93")).toBe(9_007_199_254_740_993n);
  });
});

describe("formatMinor", () => {
  it("formats with grouping and two decimals, from integer split only", () => {
    expect(formatMinor(60_000_000n)).toBe("₦600,000.00");
    expect(formatMinor(0n)).toBe("₦0.00");
    expect(formatMinor(1n)).toBe("₦0.01");
    expect(formatMinor(1_234_567_89n)).toBe("₦1,234,567.89");
  });

  it("formats values beyond Number.MAX_SAFE_INTEGER exactly", () => {
    expect(formatMinor(9_007_199_254_740_993n)).toBe("₦90,071,992,547,409.93");
  });

  it("formats negative adjustments without losing the fraction", () => {
    expect(formatMinor(-123_456n)).toBe("-₦1,234.56");
  });
});

describe("percentOfMinor", () => {
  it("floors to whole minor units", () => {
    expect(percentOfMinor(60_000_000n, 1000)).toBe(6_000_000n);
    expect(percentOfMinor(100n, 3333)).toBe(33n); // 33.33
    expect(percentOfMinor(1n, 5000)).toBe(0n);
  });

  it("supports 0 and 100 percent", () => {
    expect(percentOfMinor(123_456n, 0)).toBe(0n);
    expect(percentOfMinor(123_456n, 10_000)).toBe(123_456n);
  });

  it("rejects invalid basis points", () => {
    expect(() => percentOfMinor(100n, -1)).toThrow(RangeError);
    expect(() => percentOfMinor(100n, 10_001)).toThrow(RangeError);
    expect(() => percentOfMinor(100n, 1.5)).toThrow(RangeError);
  });
});

describe("Money arithmetic", () => {
  it("adds and subtracts in minor units", () => {
    expect(add(money(150n), money(250n)).minor).toBe(400n);
    expect(subtract(money(400n), money(250n)).minor).toBe(150n);
  });

  it("refuses currency mismatches", () => {
    const usd = { minor: 100n, currency: "USD" as never };
    expect(() => add(money(100n), usd)).toThrow(/Currency mismatch/);
  });

  it("refuses a negative subtraction result", () => {
    expect(() => subtract(money(100n), money(101n))).toThrow(RangeError);
  });

  it("compares", () => {
    expect(compare(money(1n), money(2n))).toBe(-1);
    expect(compare(money(2n), money(2n))).toBe(0);
    expect(compare(money(3n), money(2n))).toBe(1);
  });
});

describe("API serialisation", () => {
  it("round-trips canonical integer strings", () => {
    expect(fromMinorString(toMinorString(123_456n))).toBe(123_456n);
    expect(toMinorString(0n)).toBe("0");
  });

  it("rejects non-canonical strings", () => {
    for (const value of ["", "01", "-1", "1.0", "1e3", "abc"]) {
      expect(() => fromMinorString(value), value).toThrow(RangeError);
    }
  });
});
