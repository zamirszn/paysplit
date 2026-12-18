# PaySplit

Automatic salary splitting. Your salary lands in a dedicated virtual account and is routed to
wallets and verified beneficiaries by user-defined rules — backed by a double-entry, append-only
ledger, idempotent transfers, reconciliation and a full audit trail.

**Live:** https://paysplit-inky.vercel.app · **API contract:** `openapi/openapi.yaml`
· **Tool-choice writeup:** [`docs/deliverables/TOOL_CHOICE_WRITEUP.md`](docs/deliverables/TOOL_CHOICE_WRITEUP.md)
· **Status:** [`docs/STATUS.md`](docs/STATUS.md) · **Demo script:** [`docs/deliverables/DEMO_SCRIPT.md`](docs/deliverables/DEMO_SCRIPT.md)

## What it does (MVP)

- **Onboarding** — email + password registration with verification, profile (country + phone), KYC identity
  lookup (BVN/NIN) and liveness/face-match, gated in the service layer.
- **Salary account** — one dedicated virtual account per verified user, reserved through the payment provider.
- **Destinations** — savings wallets (optional target) and bank beneficiaries (name-enquiry verified, encrypted).
- **Split rules** — one rule per destination, fixed amount (kobo) or percentage (basis points of the original
  credit), priority 1–10, draft/active/paused, KYC-gated activation.
- **Automatic split** — when a salary credit is confirmed by the provider webhook, rules run in priority order,
  at most once per credit. Whole-or-skip; never partially pays; the remainder stays in the salary account.
- **Transfers** — beneficiary payouts are held, submitted with deterministic idempotency keys, then settle or
  release from the provider webhook; uncertainty is reconciled by querying the provider, never by a blind retry.
- **History** — ledger-derived transaction feed with filters, search and keyset pagination, split history and
  detail, PDF receipts, CSV/PDF statements whose totals reconcile, and in-app + email notifications.
- **Admin console** — separate, role-gated console with platform totals, user inspection, salary history and an
  isolated admin test pay-in.

## Architecture

```
Browser ─► Next.js App Router (thin pages + /api routes, zod at the edge)
              │
              ├─► src/server/services/*  (orchestration, authZ, KYC gates, audit)
              │        │
              │        ├─► src/core/*    (pure: money, allocation, KYC state, schedule, statements)
              │        └─► src/server/ledger/post.ts  (the ONLY posting path) ─► Postgres
              │
              └─► ports (PaymentProvider · VerificationProvider · EmailProvider)
                       └─► adapters: HePaid · Dojah · ZeptoMail SMTP

Provider webhooks ─► /api/webhooks/hepaid ─► verify HMAC ─► persist raw event (unique) ─► idempotent dispatch
GitHub Actions (5 min) ─► /api/internal/tick ─► catch-up splits · submit/reconcile transfers · email outbox
```

Deeper design notes: [`docs/01-ARCHITECTURE.md`](docs/01-ARCHITECTURE.md),
[`docs/DECISIONS.md`](docs/DECISIONS.md) (ADRs 001–019).

## Quick start

```bash
pnpm i
cp .env.example .env.local        # fill values (table below)
docker compose up -d db           # Postgres 16 on :5432
pnpm db:migrate
pnpm seed:admin                   # needs ADMIN_EMAIL / ADMIN_INITIAL_PASSWORD in .env.local
pnpm dev                          # http://localhost:3000
```

Sign in at `/login` (customer) or `/admin/login` (admin). Without provider credentials the app still runs:
registration is created but the verification email fails loudly (`EmailConfigurationError`), HePaid/Dojah
calls return a clear "provider not configured" error, and the tick leaves queued emails pending rather than
silently pretending they were sent. Set `SMTP_PASSWORD` and `DEV_EMAIL_SINK` to exercise email in dev.

### Environment variables

| Name | Purpose | Where to get it |
|---|---|---|
| `APP_URL` | Public app URL (links, origin checks) | your deployment |
| `NODE_ENV` | Runtime mode (`development`, `test` or `production`; default `development`) | platform / local |
| `LOG_LEVEL` | pino log level (`fatal`…`silent`; default `info`) | optional |
| `BETTER_AUTH_SECRET` | Session/auth signing secret | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | Auth base URL (usually same as `APP_URL`) | your deployment |
| `DATABASE_URL` | Postgres connection (Neon pooled `-pooler` for the app) | Neon / local Docker |
| `DATABASE_URL_UNPOOLED` | Direct connection for migrations (Neon unpooled) | Neon / local Docker |
| `ENCRYPTION_KEY` | 32-byte base64 key for AES-256-GCM (beneficiary accounts, transient BVN/NIN) | `openssl rand -base64 32` |
| `HMAC_KEY` | 32-byte base64 key for BVN/NIN hashing | `openssl rand -base64 32` |
| `CRON_SECRET` | Bearer token for `POST /api/internal/tick` | `openssl rand -hex 32` |
| `HEPAID_SECRET_KEY` / `HEPAID_BASE_URL` / `HEPAID_WEBHOOK_SECRET` | Payments sandbox | HePaid docs / assessment brief |
| `DOJAH_APP_ID` / `DOJAH_SECRET_KEY` / `DOJAH_WEBHOOK_SECRET` / `DOJAH_BASE_URL` | KYC sandbox (webhook secret not required for the direct REST path) | Dojah dashboard |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` / `SMTP_FROM` | Transactional email (ZeptoMail) | assessment brief |
| `DEV_EMAIL_SINK` | Non-prod: redirect all outbound email here | local dev |
| `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD` / `ADMIN_FIRST_NAME` / `ADMIN_LAST_NAME` | Seeded admin account (names optional; default `PaySplit` / `Admin`) | you choose (password ≥ 12 chars) |

Never commit `.env.local`. `scripts/check-secrets.sh` runs pre-commit and in CI.

## Try the happy path

1. **Register** at `/register` → open the verification email → `/verify-email` if it needs resending.
2. **Onboard** at `/onboarding`: country + phone → BVN/NIN with the Dojah sandbox identity → liveness selfie.
3. **Create the salary account** from the dashboard once KYC is approved.
4. **Destinations**: create a wallet (`/destinations/wallets/new`), then a beneficiary
   (`/destinations?tab=beneficiaries`) — the bank name-enquiry runs through HePaid.
5. **Rules**: `/rules/new` — e.g. 20% to a wallet, a fixed ₦40,000 to a beneficiary.
6. **Pay in**: in the HePaid sandbox, transfer to the reserved account number (ADR-011). The webhook confirms the
   credit and the split runs automatically — this requires the endpoint registered in the HePaid console
   (pending the org invite; see limitations). Without it, an admin can record an isolated test credit from
   `/admin/users/:id`, which runs the same split planner.
7. **Inspect**: `/dashboard`, `/transactions`, transaction detail + receipt, `/api/statements?from=…&to=…&format=csv|pdf`,
   `/splits`, `/notifications`.

## Money & ledger model

- **Integer minor units only.** Money is `bigint` kobo (`BigInt` in JS, `bigint` in Postgres). No floats,
  no `number` for stored money; currency is explicit (`NGN`). APIs transport money as decimal strings.
- **Percentages are basis points** (integer, `10000` = 100%). A percentage allocation is
  `floor(originalSalaryMinor × bps / 10000)`, rounded down — never over-allocating.
- **All money math is pure**, in `src/core/money` and `src/core/allocation`, unit- and property-tested
  (1,000 fast-check runs). The percentage base is the **original** salary credit, not the remaining balance.
- **Double-entry, append-only ledger.** Every movement is one `ledger_transaction` with ≥2 balanced
  `ledger_entries` (debits = credits per currency). A DB trigger rejects `UPDATE`/`DELETE`. Corrections are
  reversing transactions. Balances are **derived** from entries (`account_balances` view) — no mutable
  balance column.
- **One posting path.** All entries are written by `src/server/ledger/post.ts`; nothing else inserts entries.

## Reliability

- **One split per salary credit** — `UNIQUE(salary_credit_id)`; concurrent webhooks and the tick race safely.
- **Webhook dedupe & ordering** — raw events persisted with `UNIQUE(provider, provider_event_id)`, processed
  idempotently; duplicates and out-of-order delivery are tolerated; terminal states never regress.
- **Deterministic idempotency keys** — every transfer key is derived from `execution_id + rule_id` and passed to
  the provider as its reference.
- **Hold → submit → settle/release** — funds move to a payout-in-flight account on hold; success settles,
  definitive failure releases, a post-settlement reversal restores the salary.
- **Uncertain ≠ retry** — timeouts/5xx mark the transfer `UNCERTAIN`; the reconciler queries the provider before
  any further attempt. Never a blind retry.
- **Scheduler** — `POST /api/internal/tick` (bearer `CRON_SECRET`) runs every 5 minutes via GitHub Actions:
  retries persisted webhooks, catches up unsplit credits, submits held transfers, reconciles stale ones,
  emits monthly summaries and flushes the email outbox.

## Security

- Session auth (Better Auth) with server-side, object-level authorization on every route; admin routes require
  `role = admin`.
- **KYC gating in the service layer** — unverified users can configure but cannot activate rules, disburse,
  receive splits or move money.
- Raw BVN/NIN is never stored: keyed HMAC + last4, plus AES-256-GCM ciphertext only until the salary account is
  provisioned. Beneficiary account numbers are encrypted and shown masked.
- zod validation at the edge, Postgres-backed rate limits on auth/KYC/statements/admin pay-ins, origin checks on
  mutations, pino redaction of secrets/PII, and an append-only audit log for sensitive actions.
- Security headers on every response (CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`,
  `Permissions-Policy`, HSTS in production) and a dependency-free `GET /api/health` that checks the database
  without leaking configuration.

## Testing

```bash
pnpm test        # unit + property (pure core, adapters, statements, time)
pnpm test:int    # integration against real Postgres (ledger, auth, KYC, webhooks, splits, admin)
pnpm test:e2e    # Playwright; public + guard specs always run, authenticated specs need E2E_EMAIL/E2E_PASSWORD
pnpm verify      # lint + typecheck + unit + openapi check
pnpm test:int && pnpm build && bash scripts/check-secrets.sh
```

Last local run (2026-12-17): **126 unit/property tests**, **121 integration tests** against Postgres 16,
**32 Playwright tests** (public + authenticated + a11y, using the seeded demo customer), and `pnpm build`
succeeded. Without `E2E_EMAIL`/`E2E_PASSWORD`, 19 public specs run and the authenticated ones skip. CI
(GitHub Actions) runs lint, typecheck, migrations, unit + integration tests and the secret scan on every push.

To run the authenticated specs locally, seed a pre-verified demo customer (a test fixture, never for production):

```bash
DEMO_EMAIL=demo@paysplit.local DEMO_PASSWORD='<12+ chars>' pnpm seed:demo
E2E_EMAIL=demo@paysplit.local E2E_PASSWORD='<same>' pnpm test:e2e
```

## Known limitations & assumptions

- **Salary identification:** all credits to the dedicated virtual account are treated as salary (ADR-005).
- **HePaid sandbox:** test environment only. The test key is configured and **live-verified** (2026-12-16) for product
  identity, balances, the bank list (374 banks) and virtual-account create/get — a live VA reserved `Active` on Monnify.
  The gateway truncates the per-account `accountName` to `"PAY"`, so the UI prefers the VA-level name. Name enquiry
  rejects the reserved numbers (`422 invalid_recipient`), so **transfers and transfer webhooks are not yet
  live-verified**; they need a resolvable test recipient. Fees/timing/reversal remain unverified.
- **HePaid webhooks:** HePaid's self-sign-up is closed; console access to the `TN Build` organisation (which owns the
  provided key) is pending an invite from the assessment organiser. Until then the `whsec_` signing secret cannot be
  created, so live `virtual_account.credited` delivery is unverified. The endpoint is implemented and tested with
  signed fixtures; the demo path uses the admin test credit.
- **No sandbox pay-in API:** HePaid has no API that simulates a bank transfer into a virtual account. The documented
  path is a manual transfer via the bank simulator (ADR-011).
- **Admin test pay-in:** the admin action records an isolated `admin_test` salary credit and runs the real split
  planner. It is excluded from "salary paid", emits no user notification and is labelled test activity (ADR-018). It
  does **not** exercise the provider confirmation flow.
- **KYC:** direct Dojah REST lookups + liveness rather than the hosted widget (no dashboard flow setup required).
  Dojah sandbox lookups and liveness/selfie verification are live-verified (`scripts/live-verify-dojah.ts`, 2026-12-18);
  the sandbox accepts a placeholder image and always passes liveness for the test identities, so real liveness quality
  awaits production credentials (see `docs/provider-notes/dojah.md` §9).
- **Email:** ZeptoMail SMTP is live-verified (2026-12-18): STARTTLS on 587 and a live authenticated send through the
  adapter (`scripts/live-verify-zeptomail.ts`; see `docs/provider-notes/zeptomail.md` §4). SMTP has no delivery
  webhooks, so the outbox only tracks local attempts/errors.
- **Ledger DB role separation** remains a hardening item (ADR-012). Never-provisioned KYC ciphertext is purged by the
  scheduler tick 30 days after approval; a purged user must re-verify before reserving a salary account (ADR-014).
- Figma was accessed via a duplicated, MCP-readable copy; a few secondary states (empty/error) are composed from
  the same tokens rather than captured frames.
- **HePaid webhook secret not configured on the live deployment** (`HEPAID_WEBHOOK_SECRET` is empty), so live
  pay-ins/webhooks are not exercised on the public URL; admin test credits work. No resolvable HePaid test recipient
  yet, so live beneficiary transfers are also unverified (see `docs/STATUS.md`).

## Deployment

### Option A — Docker Compose (self-hosted, one command)

`Dockerfile` (multi-stage, non-root, standalone Next.js output, built-in `/api/health`
healthcheck) plus `docker-compose.prod.yml` (Postgres 16 → one-shot migrations → app → one-shot
admin seed).

```bash
cp .env.example .env             # set BETTER_AUTH_SECRET, HMAC_KEY, ENCRYPTION_KEY, ADMIN_EMAIL/PASSWORD
docker compose -f docker-compose.prod.yml up -d --build
```

The stack applies migrations before the app starts and creates the admin account last, so the app is
never reachable against an unmigrated schema. Database data lives in the `pgdata` volume; provider
credentials are passed at runtime and never baked into the image. The image runs as a non-root user
and exposes the app's own health probe to Docker.

### Option B — Vercel + Neon + GitHub Actions (free tier)

Target: **Vercel** (app) + **Neon** (Postgres) + **GitHub Actions** (5-minute tick).

1. Provision Neon (already linked in `neon.ts` / `.neon` for project `round-dust-26177912`, branch `production`):

   ```bash
   neon init -y --org-id <org-id> --project-id round-dust-26177912 --branch production --services postgres
   neon deploy          # applies neon.ts and pulls DATABASE_URL + DATABASE_URL_UNPOOLED into .env.local
   pnpm db:migrate      # uses DATABASE_URL_UNPOOLED (direct), never the pooler
   pnpm seed:admin
   ```

   `neon deploy` writes `DATABASE_URL` (pooled, for the app's `pg` pool) and `DATABASE_URL_UNPOOLED` (direct,
   for Drizzle migrations). The app's `getPool()` also calls `@vercel/functions` `attachDatabasePool` so
   Vercel Fluid releases idle connections (no-op elsewhere); see ADR-019.
2. Import the repo into Vercel; add every variable from the table above (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`,
   `APP_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `HMAC_KEY`, `ENCRYPTION_KEY`, `CRON_SECRET`, admin and
   provider credentials).
3. Run `pnpm db:migrate && pnpm seed:admin` once against the production database (step 1 covers a local checkout).
4. Add `APP_URL` and `CRON_SECRET` as GitHub Actions secrets so `.github/workflows/tick.yml` can call the tick.
5. Register the live `https://<app>/api/webhooks/hepaid` URL with HePaid.

Either way, check `GET /api/health` returns `{"status":"ok","database":"ok"}` before declaring it live.

The app is live at **https://paysplit-inky.vercel.app** (Vercel project `zamirs-projects-97147f81/paysplit`,
production branch `main`, Neon project `round-dust-26177912`, branch `production`). GitHub Actions secrets
`APP_URL` and `CRON_SECRET` are set; the 5-minute `scheduler-tick` workflow calls `POST /api/internal/tick` on the
live URL. The admin account is seeded (`ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD` in Vercel Production env — change the
password after first sign-in).
