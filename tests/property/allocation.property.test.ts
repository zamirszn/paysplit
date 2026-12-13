import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { allocate, type AllocationRule } from "@/core/allocation";
import { percentOfMinor } from "@/core/money";

const NUM_RUNS = 1_000;

const createdAtArb = fc
  .integer({ min: 0, max: 2_000_000_000 })
  .map((seconds) => new Date(seconds * 1000));

const ruleArb: fc.Arbitrary<Omit<AllocationRule, "id">> = fc
  .record({
    priority: fc.integer({ min: 1, max: 10 }),
    createdAt: createdAtArb,
    method: fc.constantFrom("FIXED" as const, "PERCENT" as const),
    fixedMinor: fc.bigInt({ min: 0n, max: 10_000_000_000n }),
    percentBps: fc.integer({ min: 0, max: 10_000 }),
  })
  .map(({ method, fixedMinor, percentBps, ...rest }) =>
    method === "FIXED"
      ? { ...rest, method, fixedMinor }
      : { ...rest, method, percentBps },
  );

const rulesArb: fc.Arbitrary<AllocationRule[]> = fc
  .array(ruleArb, { maxLength: 12 })
  .map((rules) => rules.map((rule, index) => ({ ...rule, id: `r${index}` })));

const amountArb = fc.bigInt({ min: 0n, max: 10_000_000_000_000n });

/** ADR-004 contract: available = min(original credit, balance). */
const fundsArb = fc
  .tuple(amountArb, amountArb)
  .map(([a, b]) => ({ originalMinor: a > b ? a : b, availableMinor: a > b ? b : a }));

describe("allocate — properties", () => {
  it("conserves money: allocated + remainder === available", () => {
    fc.assert(
      fc.property(fundsArb, rulesArb, ({ originalMinor, availableMinor }, rules) => {
        const result = allocate({ originalMinor, availableMinor, rules });
        expect(result.allocatedTotalMinor + result.remainderMinor).toBe(availableMinor);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("never allocates more than available and never goes negative", () => {
    fc.assert(
      fc.property(fundsArb, rulesArb, ({ originalMinor, availableMinor }, rules) => {
        const result = allocate({ originalMinor, availableMinor, rules });
        expect(result.allocatedTotalMinor).toBeLessThanOrEqual(availableMinor);
        expect(result.remainderMinor).toBeGreaterThanOrEqual(0n);
        expect(result.allocatedTotalMinor).toBeGreaterThanOrEqual(0n);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("allocates either the whole request or nothing, and never more than was available at its turn", () => {
    fc.assert(
      fc.property(fundsArb, rulesArb, ({ originalMinor, availableMinor }, rules) => {
        const result = allocate({ originalMinor, availableMinor, rules });
        for (const decision of result.decisions) {
          if (decision.status === "ALLOCATE") {
            expect(decision.allocatedMinor).toBe(decision.requestedMinor);
            expect(decision.allocatedMinor).toBeGreaterThan(0n);
            expect(decision.allocatedMinor).toBeLessThanOrEqual(decision.availableAtTurnMinor);
          } else {
            expect(decision.allocatedMinor).toBe(0n);
            expect(decision.requestedMinor).toBeGreaterThanOrEqual(decision.allocatedMinor);
          }
          if (decision.status === "SKIP_ZERO") expect(decision.requestedMinor).toBe(0n);
          if (decision.status === "SKIP_INSUFFICIENT") {
            expect(decision.requestedMinor).toBeGreaterThan(decision.availableAtTurnMinor);
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("computes percent requests from the original credit, floored", () => {
    fc.assert(
      fc.property(fundsArb, rulesArb, ({ originalMinor, availableMinor }, rules) => {
        const byId = new Map(rules.map((rule) => [rule.id, rule]));
        const result = allocate({ originalMinor, availableMinor, rules });
        for (const decision of result.decisions) {
          const rule = byId.get(decision.ruleId);
          expect(rule).toBeDefined();
          const expected =
            rule?.method === "FIXED"
              ? rule.fixedMinor
              : percentOfMinor(originalMinor, rule?.percentBps ?? 0);
          expect(decision.requestedMinor).toBe(expected);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("returns one decision per rule and is permutation-independent", () => {
    fc.assert(
      fc.property(fundsArb, rulesArb, ({ originalMinor, availableMinor }, rules) => {
        const forward = allocate({ originalMinor, availableMinor, rules });
        expect(forward.decisions).toHaveLength(rules.length);

        const shuffled = fc.sample(fc.shuffledSubarray(rules, { minLength: rules.length }), 1)[0];
        const shuffledResult = allocate({ originalMinor, availableMinor, rules: shuffled });

        expect(shuffledResult).toEqual(forward);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("is idempotent", () => {
    fc.assert(
      fc.property(fundsArb, rulesArb, ({ originalMinor, availableMinor }, rules) => {
        const input = { originalMinor, availableMinor, rules };
        expect(allocate(input)).toEqual(allocate(input));
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("rejects an available amount larger than the original credit", () => {
    fc.assert(
      fc.property(amountArb, amountArb, rulesArb, (a, b, rules) => {
        const originalMinor = a < b ? a : b;
        const availableMinor = (a < b ? b : a) + 1n;
        expect(() => allocate({ originalMinor, availableMinor, rules })).toThrow(RangeError);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
