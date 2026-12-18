import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  escapeCsvCell,
  renderCsv,
  summariseStatement,
  type StatementLine,
} from "@/core/statements";
import { formatMinorAscii } from "@/core/money";

const line = (
  amountMinor: bigint,
  direction: StatementLine["direction"],
  status: StatementLine["status"] = "SUCCESS",
): StatementLine => ({ amountMinor, direction, status });

describe("summariseStatement", () => {
  it("separates external money from internal movements", () => {
    const summary = summariseStatement([
      line(100_000n, "IN"), // salary
      line(25_000n, "INTERNAL"), // wallet allocation
      line(10_000n, "OUT", "PENDING"), // held transfer
      line(5_000n, "OUT", "FAILED"), // failed hold
      line(5_000n, "IN"), // refund of the failed hold
      line(7_500n, "INTERNAL", "SUCCESS"), // wallet → salary
    ]);

    expect(summary.moneyInMinor).toBe(105_000n);
    expect(summary.moneyOutMinor).toBe(15_000n);
    expect(summary.internalMinor).toBe(32_500n);
    expect(summary.netMinor).toBe(90_000n);
    expect(summary.count).toBe(6);
    expect(summary.pendingCount).toBe(1);
    expect(summary.failedCount).toBe(1);
    expect(summary.successfulCount).toBe(4);
  });

  it("rejects negative amounts and non-bigint values", () => {
    expect(() => summariseStatement([line(-1n, "IN")])).toThrow(RangeError);
    expect(() =>
      summariseStatement([{ amountMinor: 1 as unknown as bigint, direction: "IN", status: "SUCCESS" }]),
    ).toThrow(TypeError);
  });

  it("keeps totals equal to the sum of the displayed rows", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            amountMinor: fc.bigInt({ min: 0n, max: 10_000_000_000n }),
            direction: fc.constantFrom("IN" as const, "OUT" as const, "INTERNAL" as const),
            status: fc.constantFrom(
              "SUCCESS" as const,
              "PENDING" as const,
              "FAILED" as const,
              "REVERSED" as const,
              "UNCERTAIN" as const,
            ),
          }),
          { maxLength: 200 },
        ),
        (rows) => {
          const summary = summariseStatement(rows);
          const manualIn = rows
            .filter((row) => row.direction === "IN")
            .reduce((total, row) => total + row.amountMinor, 0n);
          const manualOut = rows
            .filter((row) => row.direction === "OUT")
            .reduce((total, row) => total + row.amountMinor, 0n);
          return (
            summary.moneyInMinor === manualIn &&
            summary.moneyOutMinor === manualOut &&
            summary.netMinor === manualIn - manualOut &&
            summary.count === rows.length
          );
        },
      ),
      { numRuns: 500 },
    );
  });
});

describe("CSV rendering", () => {
  it("escapes commas, quotes and newlines per RFC 4180", () => {
    expect(escapeCsvCell("plain")).toBe("plain");
    expect(escapeCsvCell("a,b")).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell("two\nlines")).toBe('"two\nlines"');
  });

  it("neutralises spreadsheet formula prefixes before RFC quoting", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCsvCell("\tcmd")).toBe("'\tcmd");
    expect(escapeCsvCell("\rcmd")).toBe("\"'\rcmd\"");
    expect(escapeCsvCell('=HYPERLINK("http://evil","x")')).toBe(
      '"\'=HYPERLINK(""http://evil"",""x"")"',
    );
    // Safe values are untouched; currency-formatted amounts never start with a formula char.
    expect(escapeCsvCell("NGN 1,234.56")).toBe('"NGN 1,234.56"');
    expect(escapeCsvCell("plain")).toBe("plain");
  });

  it("renders a header plus rows with CRLF endings", () => {
    expect(renderCsv(["A", "B"], [["1", "x,y"]])).toBe('A,B\r\n1,"x,y"\r\n');
  });
});

describe("formatMinorAscii", () => {
  it("uses an ASCII currency code and exact minor units", () => {
    expect(formatMinorAscii(0n)).toBe("NGN 0.00");
    expect(formatMinorAscii(123_456n)).toBe("NGN 1,234.56");
    expect(formatMinorAscii(1n)).toBe("NGN 0.01");
  });
});
