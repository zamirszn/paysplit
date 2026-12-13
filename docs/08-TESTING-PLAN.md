# 08 — Testing Plan

**Unit/property (Vitest + fast-check)** money parse/format/arith · allocation engine invariants (see 03) · transfer & KYC state machines (no regression from terminal) · schedule math (expected-day clamping to month end e.g. 31 → Feb 28/29, timezone Africa/Lagos, DST-free but test UTC boundaries) · rounding.
**Integration (real Postgres via docker compose)** ledger: unbalanced tx rejected, UPDATE/DELETE rejected, derived balances after N random txs equal expected, concurrent postings safe ·
split: same credit run concurrently ×20 ⇒ exactly one execution and no double ledger entries · webhook duplicate/out-of-order/replayed · transfer retry with same key ⇒ one provider call outcome · uncertain→reconcile path using fake provider (timeouts, 5xx, delayed success) ·
KYC gate on every restricted endpoint (table-driven test across the authz matrix) · one-rule-per-destination constraint · statement totals == ledger sums · IDOR tests.
**Contract** validate responses against `openapi.yaml` in CI.
**E2E (Playwright)** happy path: register → verify (read email from sink) → KYC (sandbox values) → provision account → add wallet + beneficiary → create rules → admin pay-in → webhook → split result visible → receipt/statement download. Plus: unverified user blocked; insufficient funds partial run; failed transfer notification.
**Manual sandbox checklist** documented in README with the real-provider run of the happy path (needed for demo).
**Coverage focus**: ≥90% on `src/core` and `src/server/ledger`; critical services branch-covered; don't chase UI coverage.
