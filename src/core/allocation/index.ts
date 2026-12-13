import { percentOfMinor } from "@/core/money";

export type RuleMethod = "FIXED" | "PERCENT";

export interface AllocationRule {
  readonly id: string;
  readonly priority: number;
  readonly createdAt: Date;
  readonly method: RuleMethod;
  readonly fixedMinor?: bigint;
  readonly percentBps?: number;
}

export type DecisionStatus = "ALLOCATE" | "SKIP_INSUFFICIENT" | "SKIP_ZERO";

export interface AllocationDecision {
  readonly ruleId: string;
  readonly priority: number;
  readonly requestedMinor: bigint;
  readonly allocatedMinor: bigint;
  readonly status: DecisionStatus;
  /** Remaining available funds just before this rule was evaluated. */
  readonly availableAtTurnMinor: bigint;
}

export interface AllocationResult {
  readonly decisions: readonly AllocationDecision[];
  readonly allocatedTotalMinor: bigint;
  readonly remainderMinor: bigint;
}

export interface AllocationInput {
  /** Salary credit amount; the base for percentage rules (never the remainder). */
  readonly originalMinor: bigint;
  /** Spendable funds at run start: min(credit, salary balance) under lock. */
  readonly availableMinor: bigint;
  readonly rules: readonly AllocationRule[];
}

function assertNonNegativeBigInt(value: bigint, label: string): void {
  if (typeof value !== "bigint") throw new TypeError(`${label} must be a bigint`);
  if (value < 0n) throw new RangeError(`${label} must not be negative`);
}

function assertPriority(priority: number): void {
  if (!Number.isInteger(priority) || priority < 1 || priority > 10) {
    throw new RangeError("rule priority must be an integer between 1 and 10");
  }
}

function compareRules(a: AllocationRule, b: AllocationRule): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  const aCreated = a.createdAt.getTime();
  const bCreated = b.createdAt.getTime();
  if (aCreated !== bCreated) return aCreated - bCreated;
  // Code-unit compare is locale-independent and deterministic.
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

function requestedFor(rule: AllocationRule, originalMinor: bigint): bigint {
  assertPriority(rule.priority);
  if (rule.method === "FIXED") {
    if (typeof rule.fixedMinor !== "bigint") {
      throw new RangeError(`fixed rule ${rule.id} must have fixedMinor`);
    }
    assertNonNegativeBigInt(rule.fixedMinor, "fixedMinor");
    return rule.fixedMinor;
  }
  if (rule.method === "PERCENT") {
    if (typeof rule.percentBps !== "number" || !Number.isInteger(rule.percentBps)) {
      throw new RangeError(`percent rule ${rule.id} must have integer percentBps`);
    }
    return percentOfMinor(originalMinor, rule.percentBps);
  }
  throw new RangeError(`unknown rule method for ${rule.id}`);
}

/**
 * Pure, deterministic salary allocation. Rules are evaluated in priority order
 * (1 highest, tie → earlier createdAt, tie → id). A rule either receives its
 * whole request or is skipped — partial allocation never happens. Percentage
 * requests are floored against the ORIGINAL credit, never the shrinking
 * remainder, so rounding dust stays in the salary account.
 */
export function allocate(input: AllocationInput): AllocationResult {
  const { originalMinor, availableMinor, rules } = input;
  assertNonNegativeBigInt(originalMinor, "originalMinor");
  assertNonNegativeBigInt(availableMinor, "availableMinor");
  // ADR-004: available funds are min(credit, current salary balance) at run
  // start. Reject a caller that passes a balance larger than this credit — it
  // could otherwise spend prior funds while every other invariant still holds.
  if (availableMinor > originalMinor) {
    throw new RangeError("availableMinor must not exceed originalMinor (available = min(credit, balance))");
  }

  const ids = new Set<string>();
  for (const rule of rules) {
    if (ids.has(rule.id)) throw new RangeError(`duplicate rule id: ${rule.id}`);
    ids.add(rule.id);
  }

  // Sorting a copy keeps the function independent of input array order.
  const ordered = [...rules].sort(compareRules);

  const decisions: AllocationDecision[] = [];
  let remaining = availableMinor;
  let allocatedTotal = 0n;

  for (const rule of ordered) {
    const requested = requestedFor(rule, originalMinor);
    const availableAtTurn = remaining;

    if (requested === 0n) {
      decisions.push({
        ruleId: rule.id,
        priority: rule.priority,
        requestedMinor: requested,
        allocatedMinor: 0n,
        status: "SKIP_ZERO",
        availableAtTurnMinor: availableAtTurn,
      });
      continue;
    }

    if (requested <= remaining) {
      remaining -= requested;
      allocatedTotal += requested;
      decisions.push({
        ruleId: rule.id,
        priority: rule.priority,
        requestedMinor: requested,
        allocatedMinor: requested,
        status: "ALLOCATE",
        availableAtTurnMinor: availableAtTurn,
      });
    } else {
      decisions.push({
        ruleId: rule.id,
        priority: rule.priority,
        requestedMinor: requested,
        allocatedMinor: 0n,
        status: "SKIP_INSUFFICIENT",
        availableAtTurnMinor: availableAtTurn,
      });
    }
  }

  return {
    decisions,
    allocatedTotalMinor: allocatedTotal,
    remainderMinor: remaining,
  };
}
