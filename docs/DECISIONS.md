# Architecture Decision Records
Pre-seeded by the kit author. Append new ADRs at the bottom; never silently contradict one. Format: Context → Decision → Consequences.

## ADR-001 Stack
**Decision:** TypeScript strict; single Next.js (App Router) app deployed to Vercel; Postgres on Neon (free; pooled connection; use `pg` driver
with Drizzle so interactive transactions and `FOR UPDATE` work — NOT the Neon HTTP driver); Better Auth; zod; pino; nodemailer; pdf-lib; Vitest/fast-check/Playwright; pnpm.
**Why:** one deployable keeps the one-week slice shippable; the domain core is framework-free so it can be lifted into a standalone API later; Postgres gives
the constraints/triggers/locking a ledger needs; all tiers are free. **Escape hatch:** if Better Auth blocks you >1h, switch to Auth.js and record an ADR.

## ADR-002 Money
Integer minor units (`bigint`), `NGN` explicit, percentages in basis points, floor rounding, BigInt arithmetic in `src/core/money`. JSON APIs serialise
minor units as **strings** (e.g. `"60000000"`) to avoid JS number precision loss; UI formats via a single `formatMoney()`.

## ADR-003 Ledger model
Account types and normal side (balance = credits − debits for liability accounts, debits − credits for asset accounts):

| Account | Kind | Meaning |
|---|---|---|
| `PROVIDER_FLOAT` (system) | asset | PaySplit's pooled money held at the payment provider |
| `USER_SALARY:<user>` | liability | user's money in their salary/collection account |
| `USER_WALLET:<wallet>` | liability | user's money in a wallet (ledger-only) |
| `PAYOUT_IN_FLIGHT` (system) | liability/clearing | funds held for an external transfer not yet settled |
| `FEES_REVENUE` / `PROVIDER_FEES` (system) | income/expense | fees charged / absorbed |

Postings (D = debit, C = credit):
- Salary received: D `PROVIDER_FLOAT` / C `USER_SALARY`
- Wallet allocation: D `USER_SALARY` / C `USER_WALLET`
- Wallet → salary: D `USER_WALLET` / C `USER_SALARY`
- Beneficiary transfer **hold**: D `USER_SALARY` / C `PAYOUT_IN_FLIGHT`
- Transfer **settled**: D `PAYOUT_IN_FLIGHT` / C `PROVIDER_FLOAT`
- Transfer **failed/reversed**: D `PAYOUT_IN_FLIGHT` / C `USER_SALARY` (new reversing transaction; hold is never edited)
Available salary balance = derived `USER_SALARY` balance (holds already deducted) — this is what stops the same funds being allocated twice.
Enforce balanced transactions with a deferred constraint trigger; forbid UPDATE/DELETE on entries with a trigger; CHECK `amount_minor > 0`.

## ADR-004 Pay-cycle & trigger semantics (resolves Role "pay cycle" vs PRD event-driven)
PRD FR-08/FR-18 win: **a confirmed salary credit triggers the split; the expected date never triggers it.**
- `salary_credits` row per confirmed pay-in, unique on provider reference. Each credit has a `cycle_key` = `YYYY-MM` in the user's timezone (display/grouping).
- `split_executions` is `UNIQUE(salary_credit_id)` — a credit can be split exactly once, by auto OR manual (trigger type recorded). This is the no-double-run guarantee.
- The scheduler "tick" (every 5 min) is a **safety net + clock**: (a) picks up confirmed-but-unsplit credits (webhook processed but run failed/crashed), (b) retries/reconciles
  stuck transfers, (c) flags "salary expected but not received" after the expected date and sends the *upcoming split* reminder, (d) sends monthly summary. It never splits without a credit.
- Multiple credits in one month (e.g. admin test pay-ins) each get their own execution.
- Percentages use the **original credit amount** as base. Available funds for the run = min(credit amount, current `USER_SALARY` balance) at run start under row lock.

## ADR-005 Salary identification
PRD §14 leaves open. **Decision:** every confirmed credit to a user's virtual account is treated as salary (sandbox has no sender metadata). Documented in README as a known limitation.

## ADR-006 Scheduling on free hosting
Vercel Hobby crons are daily-only. **Decision:** GitHub Actions scheduled workflow (`*/5 * * * *`) calls `POST /api/internal/tick` with a bearer `CRON_SECRET`;
a daily Vercel cron hits the same endpoint as backup. Tick is idempotent and uses a DB advisory lock so overlapping ticks are harmless. Webhook handlers also trigger processing
inline (bounded work) so the demo feels instant.

## ADR-007 KYC
Nigeria: Dojah sandbox (NIN or BVN lookup + liveness widget/SDK). Region router → `NigeriaDojahAdapter`; `InternationalAdapter` is a stub returning `UNSUPPORTED_REGION`.
Store only masked identifier (last 4) + keyed HMAC hash (dedupe); encrypt anything else at rest (AES-256-GCM, key from env). Normalised statuses: `NOT_STARTED, IN_PROGRESS, PENDING_REVIEW, ACTION_REQUIRED, APPROVED, REJECTED, REVERIFICATION_REQUIRED`. APPROVED only when identity AND liveness pass.

## ADR-008 Wallet ↔ salary movement
Wallets are ledger-only, so Wallet→salary is an internal ledger transaction and needs no provider support. Implement it (PRD FR-11), KYC-gated, idempotent via client-supplied key.

## ADR-009 Admin scope
Admin = `role` column on user + separate `/admin` area, seeded by `scripts/seed-admin.ts` from env. MVP admin: login, user list with KYC status + eligibility, user detail (read), salary transactions list, eligible-user pay-in with
split breakdown, own profile/password. All admin actions audit-logged. Pay-in goes through the provider's sandbox so the **real webhook path** is exercised.

## ADR-010 Test doubles
Real sandboxes at runtime. `tests/fakes/*` implement the same ports for unit/integration tests (deterministic, offline, can simulate timeouts/duplicates/out-of-order). Fakes are never wired in prod config.

## ADR-011 Sandbox pay-in for admin test salary credits
**Context:** HePaid's test environment exposes no API that simulates a bank transfer into a virtual account; its docs point to
Monnify's Bank Simulator for test funding. The PRD wants admin-initiated test salary pay-ins that exercise the real webhook path.
**Decision:** the admin "test pay-in" screen shows the eligible user's reserved account (bank, account number, account name),
links to the documented bank simulator, and offers a "refresh status" action. The operator makes a real sandbox transfer; the
genuine `virtual_account.credited` webhook creates the `salary_credit` and drives the split. No fake provider call is added at runtime.
**Consequences:** pay-in is a guided manual step in the sandbox, not a single-click API call. The webhook, dedupe, salary-credit and
split paths are exercised for real. If HePaid later exposes a simulation endpoint, the admin action can call it behind the same port.

## Erratum — docs/03 worked example arithmetic
`docs/03-ALLOCATION-ENGINE.md` §"Worked example" says a ₦300,000 credit yields rule 1 = ₦60,000 and "remaining 90k". That reuses the
₦60,000 from the ₦600,000 example. Under the defined rule in the same document and ADR-004 (percent of the **original** credit, floored),
10% of ₦300,000 is ₦30,000, so the remainder at the fourth rule is ₦120,000. The implementation and tests follow the rule, not the prose.

## ADR-012 Ledger hardening (Phase 1 audit)
**Context:** the pure allocator is safe given correct inputs, but on its own the ledger accepted a balanced debit larger than an
account's derived balance, a "posted" header with no entries, and direct-SQL mutation of an account's currency. Concurrent debits
could also race a deferred balance check.
**Decision:**
- `postWithinTransaction` locks every touched `ledger_accounts` row `FOR UPDATE` in uuid order before writing entries. Ordered
  acquisition prevents deadlocks; holding the lock until commit serializes per-account balance changes.
- A deferred constraint trigger rejects any posting that leaves an account negative on its normal side. Application writers hold
  the account lock, so this is race-safe; direct SQL is still checked at commit.
- A deferred trigger rejects any "posted" header with fewer than two entries.
- `ledger_accounts` reference fields (type, owner, wallet, currency) are immutable; accounts cannot be deleted.
- Idempotent replay compares reference, kind, execution/transfer ids, description and the full entry multiset. Postgres can surface
  the `reference` unique index before the idempotency arbiter, so a unique violation first re-checks whether our key owns an
  identical existing posting before reporting a conflict.
**Consequences:** postings take row locks on their accounts (correct serialization, lower throughput on the same account); corrections
remain reversing transactions. `TRUNCATE` is still possible for the owning DB role and stays reserved for tests/migrations — runtime
role separation (INSERT/SELECT only for the app) is Phase 8 hardening. The split service (Phase 5) must still compute
`available = min(credit, balance)` under the salary-credit lock so underfunded rules are *skipped* rather than failing the run.

## ADR-013 Auth, KYC and abuse-control design (Phase 2)
**Context:** registration/verification, KYC with Dojah and rate limiting had to work on serverless hosting with no extra
infrastructure, while keeping PII and secrets out of storage and logs.
**Decision:**
- Better Auth (email+password, required email verification) with our `/api/auth/register` wrapper adding zod validation,
  name/password policy, same-origin checks and an IP rate limit. Better Auth's own rate limiter is also enabled.
- Raw BVN/NIN is never stored. The service keeps a keyed HMAC (`HMAC_KEY`), last four digits for display, and an
  AES-256-GCM ciphertext (`ENCRYPTION_KEY`) only between the identity and liveness steps; it is cleared on approval or
  terminal rejection. Provider lookups go through the `VerificationProvider` port.
- Eligibility is derived server-side from `users` + `kyc_verifications` (`getEligibility`), and restricted actions must call
  `kyc.requireApproved`. The UI is never the gate.
- Rate limiting uses an atomic fixed-window UPSERT in Postgres (`rate_limits`), so it is correct across serverless
  instances without Redis. Keys never contain PII.
- Audit and KYC event tables are append-only, enforced by DB triggers; audit metadata is deep-redacted before insert.
**Consequences:** adding Redis later can replace the limiter behind the same function. Live Dojah/SMTP verification is
still blocked on credentials; adapters are exercised with port fakes in tests only.

## ADR-014 Virtual account provisioning and webhook crediting (Phase 3)
**Context:** HePaid requires a raw BVN/NIN to reserve a virtual account, but KYC deliberately stores only an HMAC + last4.
Webhooks must be safe against duplicates, retries and out-of-order delivery with no extra queue infrastructure.
**Decision:**
- Keep the AES-256-GCM ciphertext of the BVN/NIN after KYC approval, solely so provisioning can send it once. It is cleared
  in the same DB transaction that persists an accepted (`pending`/`active`) reservation, and on terminal KYC rejection.
  Plaintext never leaves the request/service boundary and is never stored or logged.
- Provisioning is KYC-gated, idempotent (`va:<userId>` provider key, `user_<userId>` reference) and briefly polls pending
  reservations. An active account always has payable details (DB check).
- The webhook route verifies `HePaid-Signature` over the raw bytes with a 300s window, rejects invalid deliveries without
  storing them, then persists `UNIQUE(provider, provider_event_id)`. Processing locks the event row `FOR UPDATE`, records
  `processed_at` on success, and stores `processing_error` on failure while returning 5xx so HePaid retries.
- Salary credits are keyed by the provider transaction id (unique), posted through the single ledger path with a
  deterministic idempotency key, and use `amountPaid` when it differs from `amount` (only funds actually received are
  allocated). Phase 5 will enqueue the split after this posting.
**Consequences:** webhooks can be replayed safely; unknown/transfer events are acknowledged and ignored until Phase 5.
**Update — 2026-12-18 (Phase 8 hardening): purge policy.** The scheduler tick now calls
`purgeUnprovisionedKycCiphertexts` (`src/server/jobs/kyc-purge.ts`). In one DB transaction it selects up to 100
`kyc_verifications` rows with `status = APPROVED`, a non-null `id_enc`, `updated_at` at least **30 days** before the
tick time, and **no related `virtual_accounts` row of any status**, locking them `FOR UPDATE SKIP LOCKED`; it then
nulls `id_enc` and sets `updated_at`, appending one `kyc_events` row (`identity_ciphertext_purged`, status `PURGED`)
and one `audit_logs` row (`kyc.ciphertext.purged`, `system` actor) per user. `id_hash`, `id_last4`, `id_type`,
`status` and prior history are preserved. The clock is the last KYC update (`updated_at`), i.e. approval unless the
user re-verified. The job is idempotent: only rows with `id_enc IS NOT NULL` are updated, so a repeat run returns 0
and writes no duplicate events. If a purged user later provisions, provisioning returns `409
IDENTITY_REVERIFICATION_REQUIRED` ("Re-verify your identity…") instead of crashing; POST `/api/kyc/identity` with the
same BVN/NIN re-populates `id_enc` while keeping `APPROVED` (same identity hash and prior liveness pass), after which
provisioning succeeds and clears it. No schema migration was needed (columns are already nullable).

## ADR-015 Destinations and split-rule configuration (Phase 4)
**Context:** Wallets, beneficiaries and rules must be safe to configure before KYC, enforce one rule per destination,
and never expose raw bank account numbers.
**Decision:**
- `wallets` and `beneficiaries` use soft archive (`archived_at`). A wallet cannot be archived while it has a non-zero
  derived balance or a live rule; a beneficiary cannot be archived while a live rule exists. Historical rows are kept.
- Beneficiary account numbers are stored only as AES-256-GCM ciphertext plus a plaintext last4. All API views return
  `****<last4>`; name enquiry uses the provider and the provider's account name is authoritative. Bank/account edits are
  re-resolved. The bank list is cached in-process for 24 hours.
- `split_rules` supports FIXED (positive kobo) or PERCENT (basis points of the ORIGINAL salary credit, 1–10000), priority
  1–10 (1 = highest). Partial unique indexes enforce one live rule per wallet/beneficiary; soft-deleting frees it.
- Rules are created as `draft`; activation/resume is KYC-gated in the service layer. Pause and delete are always allowed and
  never delete history. Editing an active rule changes the next execution, never a past one.
- Destination ownership is checked on every operation and other users' ids return 404, never 403.
**Consequences:** reconfiguring a destination means editing its existing rule rather than creating another. Rule execution
(Phase 5) must re-read rules and amounts under lock and use the original credit as the percentage base (ADR-004).

## ADR-016 Split execution, transfers and scheduling (Phase 5)
**Context:** a confirmed salary must split exactly once, without double-paying beneficiaries or allocating funds twice, on
serverless infrastructure where provider calls are slow and can time out.
**Decision:**
- The salary-credit webhook transaction plans and posts the split synchronously: percentage/fixed allocation, wallet
  postings (D salary / C wallet) and beneficiary holds (D salary / C payout-in-flight) commit atomically with the credit.
  No provider network call happens inside the webhook transaction.
- `split_executions.salary_credit_id` is UNIQUE. A credit with no active rules or no KYC approval is left unexecuted;
  the 5-minute tick and Run Now can split it later, still at most once per credit. Run Now's percentage base is the
  original credit; available funds are `min(credit, salary balance)` read under ordered `FOR UPDATE` locks that include
  every touched wallet account, the payout-in-flight account and the salary account (same global order as the ledger).
- Every beneficiary allocation creates one `transfers` row in `HELD` with `reference = executionId_ruleId`, which is also
  the provider idempotency key. The tick submits held transfers and maps outcomes to
  `SUBMITTED/PENDING/SUCCESS/FAILED/REVERSED/UNCERTAIN`.
- Settlement posts `TRANSFER_SETTLE` (D payout-in-flight / C provider float). The provider fee is recorded on the transfer
  (`fee_minor`) but is **not** posted to the user ledger: HePaid charges it to the organisation's own provider balance, and
  posting it against `PROVIDER_FLOAT` would overdraw that account whenever a salary is fully allocated (the user ledger
  models only user money; an organisation-level ledger would carry the expense). A definitive failure releases the hold
  (D payout-in-flight / C salary). A reversal after settlement
  restores the user's salary (D provider float / C salary). Every posting has a deterministic key per transfer, so webhook
  redelivery and reconciliation are idempotent. Terminal states never regress; a stale contradictory event is recorded and
  does not move money (only an explicit reversal corrects a settled payout). `UNCERTAIN` is only resolved by querying the
  provider, never by retrying the payout. A provider 404 on a claimed-but-undelivered transfer releases the hold.
- The tick endpoint requires `Authorization: Bearer CRON_SECRET` (constant-time compare) and runs catch-up splits, held
  transfer submission, then reconciliation of stale in-flight/uncertain transfers.
- Wallet → salary is an internal `WALLET_TO_SALARY` ledger movement (no external provider), KYC-gated and idempotent on the
  caller's `Idempotency-Key`.
- Active percentage rules are capped at 100% in total at activation/update time.
**Consequences:** split planning and wallet allocations are synchronous with the webhook (fast, DB-only); beneficiary payouts
settle asynchronously via webhook/tick. Execution `allocatedMinor` counts successful + pending allocations and excludes
failed/skipped ones; the remainder stays in the salary account.

## Erratum — ADR-006 scheduler tick locking
ADR-006 described the tick as using a DB advisory lock. The implemented tick does not: correctness comes from database
uniqueness (`split_executions.salary_credit_id`, `transfers.reference/idempotency_key`, `provider_events` unique,
deterministic ledger keys) and from `FOR UPDATE` row locks inside each operation, so overlapping ticks are safe even without
a global tick lock. Persisted-but-unprocessed webhook deliveries are retried by the tick, and execution recomputes lock the
execution row.

## ADR-017 Dashboard, history, receipts, statements and notifications (Phase 6)
**Context:** users need one trustworthy view of money, an auditable history they can filter/search, downloadable records,
and timely in-app/email notices — without giving the UI its own source of truth or blocking webhook processing on SMTP.
**Decision:**
- Every read model is **derived** from the ledger and execution records. `GET /api/dashboard` combines derived balances,
  Lagos-month activity, next expected dates, setup prompts, recent executions/transactions and Run Now eligibility; it has
  no mutable summary table. Money crosses the wire as integer-minor strings.
- The transaction feed is a projection over `ledger_transactions` restricted to transactions that touch one of the caller's
  salary/wallet accounts (`EXISTS` on `ledger_entries`). Types/status are mapped from ledger kind + transfer state; the
  amount is the sum of the user's credit (or debit) entries, so a transfer hold shows as OUT and its refund as IN. Provider
  settlement/reversal rows that touch only system accounts are not user-visible. Other users' transaction ids return 404.
- Keyset pagination uses `(created_at DESC, id DESC)` with a cursor carrying the **full-precision** PostgreSQL timestamp
  (`to_char(... US ...)`), not a JS `Date` (milliseconds). Several ledger transactions share one `now()` inside a business
  operation; a millisecond cursor would skip them. The same rule applies to the notification inbox.
- Receipts are generated on demand by pdf-lib for successful salary credits and beneficiary transfers only (409 otherwise).
  Statements are generated per request for ≤366 days / ≤5,000 rows (rate-limited); CSV and PDF share the same row set and
  pure `summariseStatement` totals (money in/out/internal/net). Internal movements are never counted as new income.
- Notifications are emitted **inside the caller's DB transaction** with a deterministic `dedupeKey` and a
  `UNIQUE(user_id, dedupe_key, channel)` index, so webhook redelivery/reconciliation cannot notify twice. In-app rows are
  immediately readable; email rows are queued `PENDING` and sent only by the tick through the `EmailProvider` port — never
  inside a webhook request. Optional email toggles are per user (defaults on); KYC/security notices are mandatory and ignore
  preferences. Monthly summaries are idempotent per Lagos month and emitted on any later tick (catch-up safe). When SMTP is
  not configured the tick skips sending and leaves rows queued rather than failing or losing them.
- Notification bodies link with app-relative paths; the tick converts them to absolute `APP_URL` links at send time. PII is
  not included beyond masked account last4 and beneficiary display name; email templates escape HTML.
**Consequences:** the API contract grows (documented in `openapi/openapi.yaml`) but the UI stays thin. The tick gains summary
and outbox work; its existing idempotency and bearer auth carry over. Reconciliation of statement totals with ledger deltas
is tested, and feed/dashboard/statement time-window semantics are fixed to Africa/Lagos.

## ADR-018 Admin console, test pay-ins and audit (Phase 7)
**Context:** administrators need a console isolated from customer accounts, platform aggregates, user inspection, a way to
exercise the salary/split flow, and an audit trail — while the HePaid sandbox exposes no pay-in API (ADR-011).
**Decision:**
- `/admin` is a separate route tree with its own login and shell. Every admin page and API route resolves the session
  server-side and requires `role = admin` (`requireAdmin`); customer sessions receive 403 and are never redirected into
  admin pages. Admin navigation is not rendered for customers.
- `scripts/seed-admin.ts` (`pnpm seed:admin`) idempotently creates or upgrades an admin from `ADMIN_EMAIL` /
  `ADMIN_INITIAL_PASSWORD` (min 12 chars) using Better Auth's own `hashPassword`, marks email verified, and writes an
  `admin.seeded` audit event. Operators must change the password after first sign-in (FR-33 settings provides the flow).
- Overview and user queries are read-only SQL aggregates over the source tables (no admin summary table). "Verified" means
  KYC `APPROVED`; "Total salary paid" counts only `source = 'provider'` credits so admin test activity cannot inflate it.
  Admin test totals are reported separately.
- User detail reuses the customer services with the target user id, so masking and ledger-derived balances stay identical
  to the customer view. Archived wallets/beneficiaries remain visible; execution records retain their snapshots.
- **Admin test pay-in:** because the sandbox has no pay-in endpoint, the admin flow records a salary credit with
  `source = 'admin_test'`, a unique `admin_run_id`, and the admin's `admin_user_id`, then runs the same
  `planSplitForCredit` path synchronously. It is labelled "admin test credit" everywhere, is excluded from "salary paid",
  and (unlike a provider credit) emits **no** user notification. It is not a provider confirmation and is never presented
  as one. When a real pay-in capability exists, this path should be replaced by the provider flow, not extended.
- Test credits are limited to ₦100,000,000 per run and 10 per admin per hour, and produce an `admin.salary_test_credit` audit
  event with user, amount, run id and execution id. Admin profile changes write `admin.profile.updated`.
**Consequences:** FR-32 is satisfied to the limit of the sandbox: the split result is real and ledger-backed, but the
"provider event flow" acceptance criterion is not exercised. This is tracked in STATUS and the README limitations, not
faked. Admin SQL is paginated with offset for operational use; customer money paths remain keyset/derived.

## ADR-019 Neon Postgres provisioning and connection wiring (Phase 8)
**Context:** the app is built for Postgres with `pg` + Drizzle (ADR-001) and has to run against Neon's managed
Postgres, provisioned through `neon.ts`/`neon deploy`.
**Decision:**
- Project `round-dust-26177912` (org `org-dark-snow-92778842`), default branch `production`
  (`br-bitter-violet-bdk38syl`, region `aws-us-east-2`, Postgres 18). `neon init` wrote `.neon` (git-ignored) and
  `neon.ts`; `neon deploy` reported the branch already matched the policy (Postgres only, no extra Neon primitives —
  Auth stays Better Auth, per the Neon skill's "keep existing Better Auth" guidance).
- `neon env pull`/`neon deploy` write `DATABASE_URL` (pooled, `-pooler` host) and `DATABASE_URL_UNPOOLED` (direct)
  into `.env.local`. The runtime `pg` pool uses the pooled URL; `drizzle-kit migrate` and the integration-test
  migrator use `DATABASE_URL_UNPOOLED` first (falling back to `DATABASE_URL`), matching Neon's pooled-vs-direct rule.
- Driver stays `pg` (node-postgres) + Drizzle: Neon's connection guide recommends `pg` for Next.js on Vercel Fluid
  compute (TCP + pooling, interactive transactions and `FOR UPDATE` needed by the ledger), not the HTTP driver.
  `getPool()` calls `@vercel/functions` `attachDatabasePool(pool)` so idle connections release with the invocation
  on Vercel (no-op elsewhere).
- Interactive transactions, `SELECT … FOR UPDATE`, `pg_advisory_xact_lock`, deferred constraint triggers and the
  append-only triggers all work through Neon's PgBouncer transaction pooling because each `db.transaction` pins one
  backend for its lifetime.
**Consequences:** same code path locally (docker/portable Postgres) and on Neon; only the two connection strings
differ. Provider wiring (`Dojah`, `HePaid`, `ZeptoMail`) is unchanged. `pg` prints a deprecation warning for
`sslmode=require` (pg-connection-string v2 behaviour is verify-full; the Neon endpoint presents a valid
certificate). It is noise, not a failure, and goes away when `pg` v9 lands.
