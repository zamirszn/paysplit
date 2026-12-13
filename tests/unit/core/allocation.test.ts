import { describe, expect, it } from "vitest";

import {
  allocate,
  type AllocationRule,
  type DecisionStatus,
} from "@/core/allocation";

const T0 = new Date("2026-01-01T00:00:00Z");
const T1 = new Date("2026-01-02T00:00:00Z");

function fixed(id: string, priority: number, amount: bigint, createdAt = T0): AllocationRule {
  return { id, priority, createdAt, method: "FIXED", fixedMinor: amount };
}

function percent(id: string, priority: number, bps: number, createdAt = T0): AllocationRule {
  return { id, priority, createdAt, method: "PERCENT", percentBps: bps };
}

function statuses(result: ReturnType<typeof allocate>): DecisionStatus[] {
  return result.decisions.map((decision) => decision.status);
}

describe("allocate — worked example (ADR/PRD)", () => {
  // Salary ₦600,000: 10% = ₦60,000, mother ₦100,000, brother ₦50,000, savings ₦200,000.
  const salary = 60_000_000n; // 600_000.00
  const rules = [
    percent("percent-10", 1, 1000),
    fixed("mother", 2, 10_000_000n),
    fixed("brother", 3, 5_000_000n),
    fixed("savings", 4, 20_000_000n),
  ];

  it("allocates 410,000 and leaves 190,000", () => {
    const result = allocate({ originalMinor: salary, availableMinor: salary, rules });

    expect(result.decisions.map((d) => [d.ruleId, d.allocatedMinor, d.status])).toEqual([
      ["percent-10", 6_000_000n, "ALLOCATE"],
      ["mother", 10_000_000n, "ALLOCATE"],
      ["brother", 5_000_000n, "ALLOCATE"],
      ["savings", 20_000_000n, "ALLOCATE"],
    ]);
    expect(result.allocatedTotalMinor).toBe(41_000_000n);
    expect(result.remainderMinor).toBe(19_000_000n);
  });

  it("skips a rule it cannot fully fund and continues with later rules", () => {
    const small = 30_000_000n; // 300,000
    const result = allocate({ originalMinor: small, availableMinor: small, rules });

    expect(statuses(result)).toEqual([
      "ALLOCATE",
      "ALLOCATE",
      "ALLOCATE",
      "SKIP_INSUFFICIENT",
    ]);
    expect(result.decisions[0]?.allocatedMinor).toBe(3_000_000n); // 10% of the ORIGINAL credit
    expect(result.decisions[3]?.requestedMinor).toBe(20_000_000n);
    // 300,000 − 30,000 − 100,000 − 50,000 = 120,000 at the fourth rule's turn.
    // (The prose in docs/03 says "remaining 90k", which reuses the 60k from the
    // 600k example; the defined rule — 10% of the ORIGINAL credit — gives 30k.
    // The engine follows the rule and ADR-004, not the prose typo.)
    expect(result.decisions[3]?.availableAtTurnMinor).toBe(12_000_000n);
    expect(result.allocatedTotalMinor).toBe(18_000_000n);
    expect(result.remainderMinor).toBe(12_000_000n);
  });
});

describe("allocate — edge fixtures from the spec", () => {
  it("handles a one-kobo salary", () => {
    const result = allocate({
      originalMinor: 1n,
      availableMinor: 1n,
      rules: [percent("half", 1, 5000), fixed("fixed", 2, 1n)],
    });
    expect(statuses(result)).toEqual(["SKIP_ZERO", "ALLOCATE"]);
    expect(result.remainderMinor).toBe(0n);
  });

  it("keeps percentage rounding dust in the remainder (3 × 33.33%)", () => {
    const result = allocate({
      originalMinor: 10_000n, // ₦100.00
      availableMinor: 10_000n,
      rules: [percent("a", 1, 3333), percent("b", 2, 3333), percent("c", 3, 3333)],
    });
    expect(result.allocatedTotalMinor).toBe(9_999n);
    expect(result.remainderMinor).toBe(1n);
  });

  it("skips a fixed rule larger than the credit", () => {
    const result = allocate({
      originalMinor: 1_000n,
      availableMinor: 1_000n,
      rules: [fixed("big", 1, 1_001n)],
    });
    expect(statuses(result)).toEqual(["SKIP_INSUFFICIENT"]);
    expect(result.allocatedTotalMinor).toBe(0n);
    expect(result.remainderMinor).toBe(1_000n);
  });

  it("skips a percent rule when earlier rules consumed the funds", () => {
    const result = allocate({
      originalMinor: 10_000n,
      availableMinor: 10_000n,
      rules: [fixed("first", 1, 9_000n), percent("ten", 2, 1000)],
    });
    // 10% of original is 1,000; only 1,000 remains, so it fits exactly.
    expect(statuses(result)).toEqual(["ALLOCATE", "ALLOCATE"]);
    expect(result.remainderMinor).toBe(0n);

    const tighter = allocate({
      originalMinor: 10_000n,
      availableMinor: 10_000n,
      rules: [fixed("first", 1, 9_500n), percent("ten", 2, 1000)],
    });
    expect(statuses(tighter)).toEqual(["ALLOCATE", "SKIP_INSUFFICIENT"]);
    expect(tighter.remainderMinor).toBe(500n);
  });

  it("uses the available amount, not the credit, as the spending cap", () => {
    const result = allocate({
      originalMinor: 10_000n,
      availableMinor: 6_000n,
      rules: [percent("ten", 1, 1000), fixed("big", 2, 5_500n)],
    });
    // 10% of the original 10,000 is 1,000 from the available 6,000.
    expect(result.decisions[0]?.allocatedMinor).toBe(1_000n);
    // 5,500 > 5,000 remaining → skip, never partial.
    expect(result.decisions[1]?.status).toBe("SKIP_INSUFFICIENT");
    expect(result.remainderMinor).toBe(5_000n);
  });
});

describe("allocate — ordering", () => {
  it("orders by priority, then createdAt, then id", () => {
    const rules = [
      fixed("z", 2, 1n, T0),
      fixed("b", 1, 1n, T1),
      fixed("a", 1, 1n, T0),
      fixed("c", 1, 1n, T0),
    ];
    const result = allocate({ originalMinor: 10n, availableMinor: 10n, rules });
    expect(result.decisions.map((d) => d.ruleId)).toEqual(["a", "c", "b", "z"]);
  });

  it("is independent of the input array order", () => {
    const rules = [
      fixed("a", 2, 100n),
      percent("b", 1, 1000),
      fixed("c", 3, 50n),
      fixed("d", 1, 25n),
    ];
    const forward = allocate({ originalMinor: 1_000n, availableMinor: 1_000n, rules });
    const reversed = allocate({
      originalMinor: 1_000n,
      availableMinor: 1_000n,
      rules: [...rules].reverse(),
    });
    expect(reversed).toEqual(forward);
  });

  it("is idempotent for identical input", () => {
    const rules = [percent("a", 1, 1250), fixed("b", 2, 5n)];
    const input = { originalMinor: 1_000n, availableMinor: 900n, rules };
    expect(allocate(input)).toEqual(allocate(input));
  });
});

describe("allocate — input validation", () => {
  it("rejects duplicate rule ids", () => {
    expect(() =>
      allocate({
        originalMinor: 10n,
        availableMinor: 10n,
        rules: [fixed("dup", 1, 1n), fixed("dup", 2, 1n)],
      }),
    ).toThrow(/duplicate rule id/);
  });

  it("rejects out-of-range priorities and missing values", () => {
    expect(() =>
      allocate({ originalMinor: 10n, availableMinor: 10n, rules: [fixed("a", 0, 1n)] }),
    ).toThrow(/priority/);
    expect(() =>
      allocate({ originalMinor: 10n, availableMinor: 10n, rules: [{ id: "a", priority: 1, createdAt: T0, method: "FIXED" }] }),
    ).toThrow(/fixedMinor/);
    expect(() =>
      allocate({ originalMinor: 10n, availableMinor: 10n, rules: [{ id: "a", priority: 1, createdAt: T0, method: "PERCENT" }] }),
    ).toThrow(/percentBps/);
  });

  it("rejects negative amounts", () => {
    expect(() => allocate({ originalMinor: -1n, availableMinor: 0n, rules: [] })).toThrow(RangeError);
    expect(() => allocate({ originalMinor: 1n, availableMinor: -1n, rules: [] })).toThrow(RangeError);
  });

  it("rejects available funds above the original credit (ADR-004 misuse)", () => {
    expect(() =>
      allocate({ originalMinor: 1_000n, availableMinor: 2_000n, rules: [] }),
    ).toThrow(/availableMinor must not exceed originalMinor/);
  });
});
