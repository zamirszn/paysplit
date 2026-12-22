# PaySplit

PaySplit receives a confirmed salary into a dedicated collection account, then executes the user's
salary-splitting rules in priority order into internal savings **Wallets** and external
**Beneficiaries**. Anything that cannot be fully funded is skipped whole; the remainder stays in the
salary account. Every movement is recorded in an append-only, double-entry ledger, with receipts,
statements, notifications and an administrator console.

> **Sandbox product.** No real money moves. All provider calls use test/sandbox credentials.
> **Live URL:** [https://paysplit-inky.vercel.app/](https://paysplit-inky.vercel.app) (web + API, single Vercel project; Neon Postgres
> in `eu-central-1`; HePaid, Dojah and ZeptoMail sandboxes live). Health: `/health`, readiness: `/ready`,
> API docs: `/docs`.

## Demo credentials (seeded on the live deployment)

| Role     | Email                 | Password               |
| -------- | --------------------- | ---------------------- |
| Customer | `demo@paysplit.test`  | `Demo-Passw0rd!2026`   |
| Admin    | `admin@paysplit.test` | `Admin-Password-2026!` |

The live demo customer has completed the real Dojah sandbox KYC, has an active HePaid Wema collection
account, and one completed admin pay-in split (₦600,000 → 10% emergency fund, ₦200,000 savings,
₦100,000 Mother, ₦50,000 Brother, ₦190,000 remainder) so the console, history, receipts and
statements are not empty when you open it. To replay from scratch, sign up a new user and run the
Dojah sandbox flow (BVN `22222222222`, any selfie image) then use the admin pay-in. The admin password
is only seeded when you run the command yourself; never commit it.

## What is implemented

**P0 — complete in code and covered by automated tests**

- Registration, real SMTP email verification (console outbox in dev), login/logout, password reset,
  password change, Argon2id hashing, session rotation, CSRF protection and rate limits.
- Nigeria KYC through Dojah: BVN **or** NIN plus a selfie/liveness check. Backend-only KYC gating on
  rule activation, Run Now, wallet movements, transfers and pay-ins.
- Dedicated salary collection account provisioned through HePaid after KYC approval (bank, account
  number and account name shown and copyable).
- Wallets (categories, optional target, derived balance), beneficiaries (bank list, account-name
  lookup, encrypted account numbers, masking), and one split rule per destination.
- Deterministic allocation engine: fixed + percentage rules, priorities 1–10, tie-break by creation,
  floor rounding, original-salary percentage base, whole-rule insufficient-funds skips, remainder.
- Automatic execution on a confirmed pay-in webhook, manual Run Now with review, execution breakdowns
  and links to every resulting transaction.
- Immutable double-entry ledger with database-enforced balanced entries and no UPDATE/DELETE;
  balances derived from lines; `npm run ledger:verify` checks invariants.
- Idempotent salary credits and transfers, reconciliation before retry, webhook signature verification,
  duplicate/out-of-order tolerance, terminal-state protection, scheduler tick and missed-run recovery.
- Dashboard, wallet and beneficiary detail, rule builder with live preview, split history/detail,
  transaction search/filter/pagination, per-transaction PDF receipts, CSV and PDF statements.
- In-app notifications and transactional emails (verification, KYC result, salary received, split
  outcome, failed transfer, per-disbursement receipt, security notice).
- Audit log, structured redacted logs, `/health`, `/ready`, OpenAPI at `/docs`.
- Admin console: overview, user search/detail, eligibility, rule review, sandbox pay-in with split
  breakdown, salary transactions, pay-in history, reconciliation findings and audit log.

**P1 — implemented**

- Wallet → salary account movement (internal ledger movement; no external provider movement).
- Pay-cycle scheduler and missed-run recovery, upcoming expected-salary reminder.
- Admin area, reconciliation surfacing, data export (JSON).
- Monthly summary notification + email (one per user per completed month in their timezone, deduped,
  respects the summary-email preference).
- Tiered disbursement limits by KYC status (unverified: no disbursement; verified: ₦1,000,000 per
  beneficiary transfer and ₦5,000,000 allocated per pay cycle). A split that would breach a cap is
  held whole (manual: `422 limit_exceeded`; automatic: notification + email), never partially paid.

**P2 / not implemented**

- International KYC adapter: the port + region router ship with a documented `unsupported_region`
  stub (no fake approval).
- Push/SMS notifications, MFA, Sentry, advanced notification preference UI, account closure.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    W[Next.js web app<br/>App Router + TanStack Query]
  end
  subgraph API["Fastify API (hexagonal)"]
    R[HTTP routes / OpenAPI]
    A[Application use cases]
    D[PURE domain<br/>money · allocation · ledger postings · status]
    P[Ports<br/>PaymentProvider · VerificationProvider · Mailer]
    I[Infrastructure<br/>Postgres · jobs · sessions · logging]
  end
  subgraph Adapters
    H[HePaid payments]
    J[Dojah KYC]
    Z[ZeptoMail SMTP]
  end
  DB[(PostgreSQL<br/>Drizzle migrations)]
  W -->|same-origin /api/v1 rewrite| R
  R --> A --> D
  A --> P
  P -.implemented by.-> H & J & Z
  A --> I --> DB
  H -->|signed webhooks| R
```

- **Domain** (`apps/api/src/domain`) is pure: integer money, allocation rules, balanced posting
  specifications and status transitions. It imports no provider SDK or HTTP client.
- **Ports** (`apps/api/src/ports`) define `PaymentProvider`, `VerificationProvider`, `Mailer` and the
  provider-neutral `ProviderError`.
- **Adapters** (`apps/api/src/adapters`) implement HePaid, Dojah, ZeptoMail and the international KYC
  stub. A region router selects the verification provider by country.
- **Application** use cases and **infrastructure** (Fastify, Drizzle, jobs, auth) depend only on the
  ports. `apps/api/src/container.ts` is the composition root.
- Shared zod schemas, money helpers and the allocation engine live in `packages/shared` so the web
  preview uses exactly the same math as the API.

```
apps/
  api/    Fastify + TypeScript + Drizzle; domain/application/ports/adapters/infra
  web/    Next.js App Router + Tailwind + TanStack Query + react-hook-form
packages/
  shared/ money, basis points, allocation engine, zod schemas, API types
docs/     architecture, providers, decisions, checklist, demo script, OpenAPI
```

## Tool choices (writeup)

**Live deployment:** **https://paysplit-sigma-ebon.vercel.app** — web app + API on one Vercel project,
Neon Postgres (`eu-central-1`), with the HePaid, Dojah and ZeptoMail sandboxes wired in. The full
table with alternatives and trade-offs is in [`docs/TOOL_CHOICES.md`](docs/TOOL_CHOICES.md).

**Languages**

- **TypeScript** across API, web, tests and shared packages — one language lets the allocation math,
  money helpers and zod schemas be shared so the UI preview and the API cannot drift. SQL is kept
  explicit for ledger triggers and locks. _(Alternative: Go/Python backend — stronger for CPU work,
  but duplicates the domain and slows a one-week build.)_
- **Money is `BigInt`/`bigint` minor units (kobo)**, basis points for percentages, explicit `NGN` —
  no floats anywhere in the money path.

**Frameworks and libraries**

- **Next.js 16 (App Router) + React 19 + Tailwind CSS + TanStack Query + react-hook-form + zod** —
  file-based routing, a same-origin rewrite to the API so session/CSRF cookies stay first-party,
  Tailwind for the Figma-following design system, and query caching with explicit loading/empty/error
  states. _(Alternatives: Remix/Vite SPA need manual proxy/routing; MUI/Chakra fight the custom design.)_
- **Fastify 5 + zod 4 + fastify-type-provider-zod + @fastify/swagger** — schema validation on every
  endpoint, low overhead, generated OpenAPI at `/docs`, and hooks for auth, CSRF and rate limiting.
  _(Alternatives: Express needs more wiring for validation/docs; NestJS is heavier than needed.)_
- **PostgreSQL (Neon in production) + Drizzle ORM** and committed SQL migrations — real transactions,
  `SELECT … FOR UPDATE`, advisory locks, partial unique indexes, `bigint`, deferred constraint triggers
  for balanced journal entries, and `FOR UPDATE SKIP LOCKED` jobs. Database-enforced guarantees back
  the money rules rather than relying on application convention. _(Alternatives: SQLite loses
  locking/trigger parity; Prisma hides triggers and locks; raw `pg` loses schema typing.)_
- **Hexagonal ports & adapters + region router** — `PaymentProvider` and `VerificationProvider` ports
  with HePaid, Dojah, ZeptoMail adapters; the domain, allocation engine and ledger never import a
  provider SDK or HTTP client. _(Trade-off: more indirection upfront, but providers are swappable.)_
- **Auth:** Argon2id (`@node-rs/argon2`), opaque 256-bit session tokens hashed in the database,
  httpOnly/Secure/SameSite cookies and double-submit CSRF — server-side revocation without JWT
  key-management pitfalls.
- **Jobs/scheduler:** Postgres `jobs` table + `SKIP LOCKED` + idempotent `POST /internal/cron/tick`
  — no Redis or paid queue dependency. _(Alternative: pg-boss adds another moving part.)_
- **PDF receipts/statements:** `pdfkit` — deterministic server-side PDFs with no headless browser.
- **Testing and tooling:** **Vitest** (unit/integration against real Postgres), **fast-check**
  (property tests for allocation invariants), **Playwright-core** (browser smoke/E2E against installed
  Chrome), **axe-core** (WCAG 2.2 AA checks), **ESLint + Prettier + TypeScript strict**, **gitleaks**
  for secret scanning, and **embedded-postgres** for local dev/tests without Docker.

**Platforms and hosting**

- **Vercel** hosts the Next.js web app and the Fastify API in one project via a serverless adapter
  (`app.inject()` in route handlers), keeping cookies and CSRF same-origin on one free tier.
- **Neon Postgres** (`eu-central-1`) provides the database with pooled connections.
- **GitHub Actions** runs CI (lint, typecheck, tests, ledger verify, build, gitleaks) and the
  15-minute scheduler tick; Vercel Hobby cron is daily-only, so the safety net lives in Actions.
- _(Alternative: separate Render API + Vercel web — kept in `render.yaml`, but needs two services
  and cross-origin cookie configuration.)_

**Sandboxes / third-party services**

- **HePaid** (payments, provided test environment): a per-user wallet funding account is the
  dedicated salary collection account; payouts use `POST /v1/transfers` with `sourceWallet` and a
  deterministic `Idempotency-Key`; signed `wallet.credited` webhooks confirm bank credits; admin
  test pay-ins use HePaid's real credit-wallet primitive.
- **Dojah** (Nigeria KYC): liveness plus BVN/NIN-with-selfie verification; the region router keeps
  the port provider-agnostic and the international stub returns a documented `unsupported_region`
  rather than a fake approval.
- **ZeptoMail** (transactional email via SMTP/nodemailer) behind a durable `email_outbox` with
  dedupe and retry; local dev uses a console transport writing `.eml` files.
- _(Alternatives: Paystack/Flutterwave, Smile ID/Prembly, Resend/SendGrid are drop-in adapter swaps;
  the required HePaid/Dojah/ZeptoMail sandboxes were provided and verified live.)_

**Other tools**

- **pino** structured logs with PII redaction, `/health` and `/ready` probes, and an audit log —
  zero-cost observability with no sensitive data in logs.
- **Figma MCP + duplicate design file** for the design system and screens; **Neon MCP/CLI** for
  database inspection and migrations; **HePaid/Dojah/ZeptoMail sandboxes** exercised live.

## How money is handled

- Every amount is an integer number of **minor units (kobo)** stored as PostgreSQL `bigint` and
  handled as JavaScript `BigInt` server-side. Money is never a float. JSON wire values are integer
  strings (`"60000000"` = ₦600,000.00).
- Percentages are **basis points** (10% = `1000`). The allocation is
  `floor(originalSalaryMinor × bps / 10000)` using integer arithmetic only.
- The percentage **base is the original confirmed salary payment**, never the running remainder.
- Rules run in ascending priority (1 highest), ties by earliest creation.
- If the remaining funds cannot cover a rule's full requested amount, the **whole rule is skipped**
  (`skipped_insufficient_funds`, with requested and available recorded). Later rules still run.
- Allocations never exceed available funds. The **remainder stays in the salary account** and is never
  moved automatically.
- Fixture vectors in `docs/fixtures/allocation-test-vectors.json` are executed verbatim, plus
  property tests for `Σ allocated ≤ available`, deterministic ordering and percentage-base behaviour.

## Ledger design

Tables: `ledger_accounts`, `journal_entries`, `ledger_lines`. Directions are `debit`/`credit` with
positive amounts. Each user has a `provider_holding` asset account, `user_salary` and `in_flight`
liability accounts, `user_wallet` liability accounts per wallet, and a `fees` account for provider
fees charged against that user's balance.

| Movement                        | Posting                                                           |
| ------------------------------- | ----------------------------------------------------------------- |
| Salary confirmed                | DR `provider_holding` / CR `user_salary`                          |
| Wallet allocation               | DR `user_salary` / CR `user_wallet(w)`                            |
| Beneficiary transfer initiated  | DR `user_salary` / CR `in_flight`                                 |
| Transfer succeeded              | DR `in_flight` + DR `fees` / CR `provider_holding` (amount + fee) |
| Transfer definitively failed    | DR `in_flight` / CR `user_salary` (release)                       |
| Transfer reversed after success | DR `provider_holding` / CR `user_salary` (compensating entry)     |
| Wallet → salary                 | DR `user_wallet` / CR `user_salary`                               |

Database enforcement:

- A deferred constraint trigger verifies that every journal entry has at least two lines and
  `Σ debits = Σ credits` at commit.
- Triggers reject `UPDATE`/`DELETE` on `journal_entries` and `ledger_lines`; corrections are new
  compensating entries.
- Line amounts must be positive, directions valid and currencies must match the account.
- `npm run ledger:verify` checks per-entry balance, global debits = credits, and per user
  `provider_holding + fees = salary + wallets + in_flight`, with no negative user balances.

Balances are always derived with `SUM` over lines; there is no mutable balance column.

## Idempotency, retries and reconciliation

- **Salary payments** are unique on the provider transaction reference and webhook event id. Replayed
  webhooks (including parallel deliveries) create one payment, one salary ledger entry and one
  execution.
- **Automatic executions** are unique per salary payment and per `(user, pay_cycle_key)`; a second
  salary in the same month does not auto-split again (Run Now can allocate the remainder).
- **Manual executions** require an `Idempotency-Key`; a stored response is replayed for the same
  key/body, a different body is rejected, and concurrent in-flight duplicates get `409`.
- Money is locked per user with Postgres advisory locks and `SELECT … FOR UPDATE` on the salary
  payment. Allocated-so-far is recomputed inside the transaction, so concurrent auto/manual runs
  cannot allocate the same funds twice.
- **Transfers** use a deterministic reference/idempotency key derived from the execution + rule and
  send it to HePaid. The provider also enforces idempotency.
- A timeout or uncertain provider response becomes `unknown`, held in `in_flight`; it is reconciled
  with `GET /v1/transfers/{reference}` before any retry. It is never shown as failed prematurely.
- Definite 4xx failures release the hold with a compensating ledger entry; transient 429/5xx errors
  retry with the same key; returns from the bank (`Reversed`) post a compensating entry and never
  rewrite history.
- Terminal transaction states never regress. Webhook delivery order is not relied upon.
- A Postgres-backed job table with `FOR UPDATE SKIP LOCKED`, exponential backoff, an in-process worker
  and an idempotent `POST /internal/cron/tick` drive transfers, email, wallet polling, missed splits
  and periodic provider-vs-ledger reconciliation.

## Security model

- **Authentication:** Argon2id password hashes (OWASP parameters), opaque 256-bit session tokens stored
  as SHA-256 hashes, `httpOnly` + `Secure` (prod) + `SameSite=Lax` cookies, session rotation on login,
  revocation on logout/password reset, single-use expiring email/reset tokens.
- **CSRF:** double-submit cookie + `X-CSRF-Token` checked against the session hash on every unsafe
  method; the web app talks to the API through a same-origin Next rewrite.
- **Authorization:** every query is scoped by the authenticated user; IDOR tests cover wallets,
  beneficiaries, rules, transactions, receipts, splits and salary payments. Admin routes require the
  `admin` role and are separately guarded.
- **KYC enforcement:** backend middleware/service checks block rule activation, Run Now, wallet moves,
  transfers and pay-ins until approval — direct API calls fail with `403 kyc_required`.
- **Input validation:** zod schemas on every endpoint; consistent `{error:{code,message,details,requestId}}`
  envelope; rate limits on auth, verification, reset, KYC, Run Now, pay-ins and cron.
- **Webhooks:** raw-body HMAC-SHA256 with timestamp tolerance and constant-time comparison; events
  stored once by provider event id; duplicates and retries are safe.
- **Secrets/PII:** secrets only in environment variables; `.env` is gitignored; CI runs gitleaks.
  BVN/NIN is never logged, is encrypted only until provider provisioning and then wiped; beneficiary
  account numbers are AES-256-GCM encrypted with only last-4 masked values returned. Request logs
  strip query strings and redact auth/cookies/passwords/tokens/identifiers; provider error messages are
  redacted before storage.
- **Audit:** logins, email verification, password changes/resets, KYC, rule/destination changes,
  disbursements, admin pay-ins and admin profile actions.

See `docs/SECURITY_REVIEW.md` for the review, residual risks and dependency audit result.

## Providers (verified against live docs on 2026-12-15)

Details and saved source pages are in [`docs/PROVIDERS.md`](docs/PROVIDERS.md) and
[`docs/provider-docs/`](docs/provider-docs/).

- **HePaid** (test base `https://hepaid-be-dev-14573850302.europe-west1.run.app/v1`): the user's
  collection account is a HePaid **wallet funding account** (dedicated bank account number). Incoming
  bank transfers fire `wallet.credited`; payouts use `POST /v1/transfers` with `sourceWallet`, so each
  user's provider balance is isolated. All writes carry an `Idempotency-Key`. Webhook signatures are
  `HMAC-SHA256(whsec, "{t}.{raw body}")`.
- **Admin test pay-in** uses HePaid's real `POST /v1/wallets/{wallet}/credits` salary primitive. It
  settles synchronously and emits no webhook, so the API response is the confirmation; real bank
  pay-ins use the signed `wallet.credited` webhook. This provider constraint is documented in
  `docs/DECISIONS.md`.
- **Dojah** sandbox: BVN `22222222222`, NIN `70123456789`, OTP `1234`. The adapter calls the liveness
  endpoint and `POST /api/v1/kyc/{bvn|nin}/verify` with the selfie, mapping the provider result to the
  internal status model. Pending/technical errors never become approval.

## Run locally

Prerequisites: Node 20+ (tested on Node 26), npm 10+. Docker is **not** required: an embedded real
PostgreSQL is included for development and tests.

```bash
npm install
npm run db:start        # embedded PostgreSQL 19 on :55432, data in ./.pgdata
npm run db:migrate      # apply Drizzle SQL migrations + ledger triggers
npm run seed:admin      # requires ADMIN_SEED_EMAIL / ADMIN_SEED_PASSWORD in env
npm run seed:demo
npm run dev             # API :4000 + web :3000
```

Open http://localhost:3000. The API docs are at http://localhost:4000/docs (also proxied at
http://localhost:3000/docs).

### Environment

Copy `.env.example` to `.env` (gitignored) and fill:

- `SESSION_SECRET`, `FIELD_ENCRYPTION_KEY` (32 bytes, base64/hex — e.g. `openssl rand -base64 32`),
  `CRON_SECRET`.
- `HEPAID_SECRET_KEY`, `HEPAID_WEBHOOK_SECRET`, `DOJAH_APP_ID`, `DOJAH_SECRET_KEY`, `SMTP_PASSWORD`
  for real sandbox integrations.
- `DATABASE_URL` for Neon/CI instead of the embedded database.
- `MAIL_TRANSPORT=console` writes rendered emails to `.dev-mail/*.eml` (open the file to get the
  verification/reset link); `smtp` sends via ZeptoMail.
- `ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD` for the admin seed.

The config loader validates the environment with zod and fails fast in production if a required
secret is missing. Development generates ephemeral fallbacks only when a secret is absent; set stable
values so encrypted fields and sessions survive restarts.

### Webhooks locally

Run a tunnel and register the endpoint in the HePaid console (Products → Webhooks, Test mode):

```bash
cloudflared tunnel --url http://localhost:4000
# register https://<tunnel-host>/api/v1/webhooks/hepaid
```

Copy the `whsec_…` value into `HEPAID_WEBHOOK_SECRET`. Send a test `ping` from the console, then use
the admin pay-in or a real bank transfer to the collection account.

### Tests and verification

```bash
npm run lint
npm run typecheck
npm test                # 86 unit + integration tests against real PostgreSQL
npm run ledger:verify   # invariants after any run
node scripts/a11y.mjs   # axe WCAG 2.2 AA checks in Chrome (12 pages)
node scripts/ui-smoke.mjs # browser screenshots + console-error smoke
npx lighthouse http://localhost:3000 --only-categories=accessibility  # 100 on public pages
```

The integration suite uses injected test doubles **inside tests only**; the running application always
uses the real HePaid/Dojah/SMTP adapters. It covers fixture vectors, property tests, DB-enforced ledger
immutability, concurrent executions, replayed webhooks, transfer timeout → reconcile, out-of-order
terminal states, IDOR, KYC gating, admin protection and a full API-level end-to-end story.

## Deployment (as deployed)

Live: **https://paysplit-sigma-ebon.vercel.app** — one Vercel project (`idi13/paysplit`, root
`apps/web`) serves both the Next.js web app and the Fastify API, backed by Neon Postgres
(`eu-central-1`).

1. **Neon** Postgres project `paysplit`; `DATABASE_URL` is the pooled connection string. Migrations
   and ledger triggers were applied with `npm run db:migrate`.
2. **Vercel** project rooted at `apps/web`. `apps/web/vercel.json` builds the shared package, the API
   (`apps/api/dist/serverless.js`) and the web app. The API is exposed by Next.js route handlers that
   import `@paysplit/api/serverless`:
   - `apps/web/app/api/v1/[...path]/route.ts` → all API routes (same origin, so the session and CSRF
     cookies stay first-party)
   - `apps/web/app/docs/[[...path]]/route.ts` → OpenAPI JSON + docs (UI assets in `public/docs/static`)
   - `apps/web/app/health/route.ts`, `apps/web/app/ready/route.ts`
3. **No long-lived worker on Vercel.** Mutating API requests call `after()` to drain the Postgres job
   table and email outbox after the response; the GitHub Actions `Scheduler tick` workflow
   (`POST /api/v1/internal/cron/tick`, every 15 minutes, idempotent) is the safety net, and
   `WORKER_ENABLED=false` on Vercel.
4. **GitHub Actions secrets** `API_BASE_URL` and `CRON_SECRET` are set on `midi2154/paysplit`, so the
   cron workflow drives reconciliation, missed-split recovery and reminders.
5. **HePaid webhook**: register `https://paysplit-sigma-ebon.vercel.app/api/v1/webhooks/hepaid`
   (Test mode) in the HePaid console and set `HEPAID_WEBHOOK_SECRET` to the `whsec_…` it shows.

The separate-process layout (`render.yaml` + `API_PROXY_TARGET` for local dev) is still supported:
run `npm run dev` locally and leave `API_PROXY_TARGET` pointing at `http://localhost:4000`. The
standalone API (`apps/api/src/index.ts`) applies migrations then boots on Render or any Node host.

## API

- OpenAPI UI: `/docs` (JSON at `/docs/json`, exported at [`docs/openapi.json`](docs/openapi.json)).
- Base path `/api/v1`. Errors use `{ "error": { code, message, details?, requestId } }`.
- Cursor pagination on history endpoints; all money fields are integer minor-unit strings.
- Money-mutating endpoints require `Idempotency-Key`: `POST /splits/run-now`,
  `POST /wallets/:id/move-to-salary`, `POST /admin/pay-ins`.
- `/health` is liveness; `/ready` checks the database and reports provider configuration.

## Known limitations / what I would do next

- **Live provider calls are verified for HePaid, Dojah and ZeptoMail.** The HePaid sandbox adapter
  was exercised live (wallet → credit → balance → resolve → transfer → status, `npm run hepaid:check`),
  Dojah sandbox KYC was completed live (BVN `22222222222` + liveness selfie approved) and ZeptoMail
  delivered the verification, split, receipt and security emails. The one remaining live step is
  registering the production HePaid webhook endpoint and setting `HEPAID_WEBHOOK_SECRET`
  (see `docs/HUMAN_TODO.md`); until then real bank credits rely on the 15-minute reconciliation tick,
  and the admin pay-in path works end to end.
- **No WebSocket/SSE client.** HePaid has no socket or streaming API (verified against its docs and
  OpenAPI): event delivery is signed HTTP webhooks plus reconciliation polling of
  `GET /v1/transfers/{reference}`. The UI reads through TanStack Query; there is no realtime push channel.
- HePaid provides no API to simulate an incoming bank credit. Admin pay-ins therefore use the real
  credit-wallet salary primitive (synchronous, no webhook). Real salary pay-ins use `wallet.credited`.
- A HePaid **test balance** is required for credit-wallet pay-ins and payouts.
- HePaid test-mode account-name lookup may depend on an available sandbox gateway; beneficiary creation
  intentionally requires a successful lookup.
- No MFA, configurable/admin-managed limits, Sentry, push/SMS, international KYC adapter, account
  closure or automated PII retention.
- Rate limiting is in-process per API instance (Render free runs one instance).
- Cookie auth is designed for the same-origin Next rewrite; direct cross-site API calls may be blocked
  by browser third-party cookie policies.
- The UI follows the shared PaySplit duplicate Figma file (`SSkAXuZpJfvYI8PqcDI1CO`) for its design
  system and layouts; the original file is not shared with the connected account, so exact parity with
  it is not claimed.
- Lighthouse 12 **accessibility 100** on landing, login and signup; the authenticated pages (dashboard,
  wallets, rules, transactions, settings, KYC, admin) are covered by the axe run with no
  serious/critical violations. Performance was not tuned for free-tier hosting.

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/DECISIONS.md`](docs/DECISIONS.md)
- [`docs/PROVIDERS.md`](docs/PROVIDERS.md) · [`docs/provider-docs/`](docs/provider-docs/)
- [`docs/ACCEPTANCE_CHECKLIST.md`](docs/ACCEPTANCE_CHECKLIST.md) · [`docs/SECURITY_REVIEW.md`](docs/SECURITY_REVIEW.md)
- [`docs/TOOL_CHOICES.md`](docs/TOOL_CHOICES.md) · [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md)
- [`docs/HUMAN_TODO.md`](docs/HUMAN_TODO.md) · screenshots in [`docs/screens/`](docs/screens/)
