# Phase 6 plan — dashboard, history, receipts, statements, notifications, settings

Status: implementation plan (2026-12-13). UI remains blocked on Figma access; this phase delivers the complete
backend/API/Documents slice first, then the screens once a frame URL is available.

## Scope (FR-20..25)
- **FR-20 split history/detail** — already served by `/api/splits`; add related transaction links to execution views (done
  in Phase 5) and tick FR-20 once the UI ships.
- **FR-21 dashboard** — one read model combining virtual account + derived balances, period salary received, successful
  allocations, wallet total, salary remainder, next expected dates, recent splits/transactions, setup prompts and Run Now.
- **FR-22 transaction history** — unified ledger-derived feed (salary in, wallet allocations, beneficiary transfers,
  wallet→salary, refunds/reversals, fees) with type/status/wallet/beneficiary/date filters, description/reference search
  and cursor pagination.
- **FR-23 detail/receipts/statements** — detail view with provider reference, fee, failure reason and related
  rule/execution; PDF receipt for supported successful transactions; CSV/PDF statements whose totals reconcile to the
  ledger.
- **FR-24 notifications** — in-app + email (outbox) for salary received, transfer success/failure/reversal, KYC result and
  monthly split summary; per-user optional email preferences; mandatory notices always delivered; dedupe per event.
- **FR-25 settings** — profile/KYC/salary-account data already exposed by `/api/me`, `/api/kyc`, `/api/salary-account`;
  add notification preferences. Account closure stays out of MVP (policy not defined).

## Non-negotiable constraints
- Money stays BigInt minor units; statement summaries are pure core functions with property tests.
- No provider imports in core/ledger. Email sends only through the `EmailProvider` port and only from the tick/outbox,
  never inside a webhook transaction.
- Every read is object-scoped: a transaction is visible only if a ledger entry touches the user's salary/wallet accounts
  (or the linked execution/transfer belongs to the user).
- All new routes validate input with zod, rate-limit where sensitive, and never log PII.

## DB migration (0009)
`notifications` (user, type, channel, mandatory, dedupe key, title, body, data, delivery status, attempts, read/sent
timestamps) with `UNIQUE(user_id, dedupe_key, channel)`, queue + inbox indexes.
`notification_preferences` (one row per user; optional email toggles; defaults true).

## Files
- `src/server/db/schema/notifications.ts`, export from schema index.
- `src/core/statements/index.ts` — CSV escaping, direction totals, date-range helpers (Africa/Lagos), tests/properties.
- `src/server/services/notifications.ts` — emit (in-tx), prefs, inbox/read, email outbox processing, monthly summaries.
- `src/server/email/notification-templates.ts` — plain-text/HTML rendering (escaped).
- `src/server/services/transactions.ts` — unified feed/detail/receipt eligibility.
- `src/server/services/dashboard.ts` — dashboard read model.
- `src/server/services/statements.ts` — CSV + PDF statements.
- `src/server/documents/receipt.ts`, `src/server/documents/statement.ts` — pdf-lib renderers (ASCII amounts, no `₦`).
- Routes: `GET /api/dashboard`, `GET /api/transactions`, `GET /api/transactions/{id}`,
  `GET /api/transactions/{id}/receipt.pdf`, `GET /api/statements`,
  `GET /api/notifications`, `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all`,
  `GET/PUT /api/me/notification-preferences`.
- Hooks: salary credit (FR-24 salary email), transfer status transitions (success/failure/reversal), KYC result.
- Tick: process email outbox + monthly summaries (idempotent, safe when SMTP is unconfigured).
- OpenAPI + ADR-017 + STATUS/REQUIREMENTS updates.

## Tests
- Unit/property: statement totals/direction invariants, CSV escaping, Lagos date windows, notification catalogue/prefs,
  receipt/statement PDF smoke (valid `%PDF`, non-zero pages), email template escaping.
- Integration: feed ordering/filters/search/pagination/object isolation; detail; receipt access + success-only; statement
  totals equal ledger deltas; dashboard values agree with ledger; notification dedupe, preferences, mandatory notices,
  email outbox success/retry, monthly summary once; duplicate webhook creates no duplicate transaction.

## UI states (after Figma)
Dashboard, history, detail, receipt, statements, settings and notifications screens need loading/empty/error/success
states, labelled fields, keyboard focus and WCAG 2.2 AA contrast. Blocked on an accessible Figma URL/frames; no design is
being invented.

## Human blockers
1. Figma file must be shared with `mubaraklawal52@gmail.com` or duplicated into that account's team; paste a URL with
   `?node-id=...`.
2. Provider credentials (HePaid/Dojah/SMTP) still needed for live email/KYC/transfer verification.
