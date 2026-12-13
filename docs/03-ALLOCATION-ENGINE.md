# 03 — Allocation Engine & Money Spec (pure functions in `src/core`)

## Signature
```ts
type Rule = { id: string; priority: number; createdAt: Date; method: 'FIXED'|'PERCENT'; fixedMinor?: bigint; percentBps?: number };
allocate(input: { originalMinor: bigint; availableMinor: bigint; rules: Rule[] }): {
  decisions: Array<{ ruleId; priority; requestedMinor; allocatedMinor; status: 'ALLOCATE'|'SKIP_INSUFFICIENT'|'SKIP_ZERO'; availableAtTurnMinor }>;
  allocatedTotalMinor: bigint; remainderMinor: bigint;
}
```
## Rules (from PRD FR-15, FR-19, §9.2)
1. Order: `priority` ascending (1 = highest … 10), tie → earlier `createdAt`, tie → `id` (deterministic).
2. requested(FIXED) = `fixedMinor`. requested(PERCENT) = `originalMinor * bps / 10000n` **floor**; base is the ORIGINAL credit — never the shrinking remainder.
3. Each rule vs `remaining` (starts at `availableMinor`): if `requested == 0` → `SKIP_ZERO`; if `requested <= remaining` → allocate whole, `remaining -= requested`; else → `SKIP_INSUFFICIENT` (**never partial**), record requested + available-at-turn, continue with next rule.
4. Invariants (property-test these with fast-check, ≥1000 runs): `allocatedTotal + remainder == availableMinor`; `allocatedTotal <= availableMinor`; no decision allocates > remaining at its turn; result independent of input array order; allocated ∈ {0, requested}; running twice gives identical output (pure).
5. Percent-rounding dust (e.g., 33.33% ×3) stays in the salary account remainder — never redistributed (PRD: remainder not auto-moved).

## Save-time validation (rule CRUD service)
- `PERCENT`: 1 ≤ bps ≤ 10000 (allow 0.01% granularity). `FIXED`: > 0, ≤ configurable cap. Priority integer 1–10.
- Sum of **active** percent rules > 10000 bps ⇒ **reject** (over-allocation). Fixed rules can't be checked against future salary ⇒ show a warning vs expected salary if known; runtime skip handles the rest.
- One non-deleted rule per destination (DB partial unique index + friendly error "reconfigure existing rule").
- Activating requires KYC APPROVED (backend), valid destination, user confirms review (FR-16). Drafts never execute.

## Worked example (must be a test fixture)
Credit 600,000.00 NGN (`60_000_000n` kobo). Rules by priority: 1) PERCENT 1000bps → 60,000.00; 2) FIXED 100,000.00; 3) FIXED 50,000.00; 4) FIXED 200,000.00 (savings wallet).
Allocated 410,000.00; remainder 190,000.00. Second fixture: credit 300,000.00 → rule1 60k ✓, rule2 100k ✓, rule3 50k ✓, rule4 200k ✗ (remaining 90k) `SKIP_INSUFFICIENT`, remainder 90k, execution `PARTIALLY_COMPLETED`.
Edge fixtures: credit 0.01; 3×33.33% on 100.00 (floor ⇒ 99.99 allocated, 0.01 remainder); fixed larger than credit; two rules same priority; percent > remaining after earlier rules.

## Money utilities (`src/core/money`)
`Money = { minor: bigint; currency: 'NGN' }` · parse "1,234.56" → minor (reject >2dp, negatives, NaN) · format via `Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'})` from minor/100 using integer split (never float) ·
add/sub/compare with currency check · API (de)serialisation as strings.
