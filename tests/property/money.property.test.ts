import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  add,
  formatMinor,
  fromMinorString,
  money,
  parseAmount,
  percentOfMinor,
  subtract,
  toMinorString,
} from "@/core/money";

const NUM_RUNS = 1_000;
const minorArb = fc.bigInt({ min: 0n, max: 10_000_000_000_000_000n });
const bpsArb = fc.integer({ min: 0, max: 10_000 });

describe("money — properties", () => {
  it("round-trips minor units through the canonical API string", () => {
    fc.assert(
      fc.property(minorArb, (minor) => {
        expect(fromMinorString(toMinorString(minor))).toBe(minor);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("round-trips through a plain decimal string via parseAmount", () => {
    fc.assert(
      fc.property(minorArb, (minor) => {
        const decimal = `${minor / 100n}.${(minor % 100n).toString().padStart(2, "0")}`;
        expect(parseAmount(decimal)).toBe(minor);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("round-trips through formatted output", () => {
    fc.assert(
      fc.property(minorArb, (minor) => {
        const bare = formatMinor(minor).replace("₦", "").replaceAll(",", "");
        expect(parseAmount(bare)).toBe(minor);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("percentOfMinor never exceeds the base and respects its bounds", () => {
    fc.assert(
      fc.property(minorArb, bpsArb, (minor, bps) => {
        const result = percentOfMinor(minor, bps);
        expect(result).toBeLessThanOrEqual(minor);
        expect(result).toBe((minor * BigInt(bps)) / 10_000n);
        expect(percentOfMinor(minor, 0)).toBe(0n);
        expect(percentOfMinor(minor, 10_000)).toBe(minor);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("percentOfMinor is monotonic in bps", () => {
    fc.assert(
      fc.property(minorArb, bpsArb, bpsArb, (minor, a, b) => {
        const low = Math.min(a, b);
        const high = Math.max(a, b);
        expect(percentOfMinor(minor, low)).toBeLessThanOrEqual(percentOfMinor(minor, high));
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("add is commutative and subtract inverts add", () => {
    fc.assert(
      fc.property(minorArb, minorArb, (a, b) => {
        const left = money(a);
        const right = money(b);
        expect(add(left, right)).toEqual(add(right, left));
        expect(subtract(add(left, right), right)).toEqual(left);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
