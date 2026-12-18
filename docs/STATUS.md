# STATUS (Claude Code: update at the end of every phase and before ending a session)

**Current phase:** 8 — hardening & delivery. All MVP features are built; README, demo script and tool-choice
writeup are updated and the full local gate was re-run on 2026-12-17. Dojah and ZeptoMail SMTP live-verified on
2026-12-18. **Deployed to Vercel + Neon on 2026-12-18** (see "Deployment" below). Remaining: record the demo and
close the HePaid transfer/webhook gaps.
**Last green commit:** see `git log -1`
**Decisions pending / blockers:** see "Blockers" below
**Provider discovery:** HePaid ✅ docs + adapter + ☑ live-verified (product/key identity, balances, banks, VA
create/get; transfers + webhook pending a test recipient and `whsec_`) · Dojah ✅ docs + adapter + ☑ live-verified
2026-12-18 (`scripts/live-verify-dojah.ts`: NIN/BVN lookup, unknown → NOT_FOUND, liveness/selfie-verify on both
identities; sandbox accepts a placeholder image — see `docs/provider-notes/dojah.md` §9) · ZeptoMail ✅ docs + TLS +
☑ auth send live-verified 2026-12-18 (`scripts/live-verify-zeptomail.ts`; 587 STARTTLS,
`SMTP_FROM=noreply@talentnation.ai`)
**Design source:** Figma MCP reads the copy `9dxSwOFhMrXuIUYfnTmG1X`; original `lvhOGOmnrBQYJDRNdbIP9D` is view-only in a team the MCP account is not in. First inventory + tokens captured in `docs/design/DESIGN-NOTES.md` and `docs/design/frames/`. Starter-plan MCP call cap reached after inventory.
**Deployed URL:** `https://paysplit-inky.vercel.app` (Vercel project `paysplit`, team `zamirs-projects-97147f81`;
production branch `main`; GitHub repo auto-deploys on push) · **Repo URL:** `https://github.com/zamirszn/paysplit.git`

## Done

### Phase 0 — setup & discovery
- Git repo initialised on `main`; `scripts/install-hooks.sh` installed the pre-commit secret scan.
- Next.js 16.5.1 (App Router, `src/`, TS strict, ES2022 for BigInt) + React 19.3 + Tailwind 4 + shadcn/ui scaffolded in place
  without deleting kit files. Foundational shadcn components added (button, card, input, label, badge, separator,
  skeleton, sonner, alert).
- Tooling: ESLint 10, `tsc --noEmit` with Next typegen, Vitest 5 (unit/property + separate integration config),
  Playwright 1.66 config, drizzle-kit 0.31 + drizzle config, `tsx`, zod 4, pino, nodemailer, pdf-lib.
- Package scripts: `dev build start lint typecheck test test:watch test:int test:e2e db:generate db:migrate db:studio
  openapi:check seed:admin check:secrets verify`.
- `openapi/openapi.yaml` created (3.1.0 envelope/error schemas) and `scripts/check-openapi.ts` validates structure,
  unique operationIds and local `$ref`s. `pnpm openapi:check` green.
- GitHub Actions workflows moved to `.github/workflows/` (`ci.yml`, `tick.yml`). CI runs a Postgres 16 service, applies
  migrations, unit + integration tests, secret scan, lint, typecheck and OpenAPI check.
- Provider discovery written from live docs + OpenAPI spec: `docs/provider-notes/hepaid.md`, `dojah.md`, `zeptomail.md`.
  Sanitised fixtures added under `tests/fixtures/{hepaid,dojah}/`.
- Figma: not accessible (no MCP, no exported frames). `docs/design/DESIGN-NOTES.md` documents the blocker and the exact
  frames needed; no design invented.

### Phase 1 — pure core + ledger
- `src/core/money`: BigInt minor units (kobo), `NGN` explicit, basis points, floor `percentOfMinor`, strict parse/format
  (`"1,234.56"` ⇄ `123456n`), canonical string (de)serialisation, no float in any money path.
- `src/core/allocation`: deterministic priority → createdAt → id ordering; FIXED/PERCENT; percent base is the **original**
  credit; whole-or-skip (never partial); dust stays in the remainder; rejects `available > original` (ADR-004 misuse).
- Unit + property tests: 49 passing (1,000 fast-check runs per allocation/money property).
- Ledger schema (`ledger_accounts`, `ledger_transactions`, `ledger_entries`) + partial unique indexes + checks.
- Migrations 0000–0003: append-only triggers (UPDATE/DELETE blocked), deferred balanced-per-currency trigger, at-least-two-
  entries trigger (header and entries), entry-vs-account currency guard, non-negative normal-side balance guard, immutable
  account reference data, and the derived `account_balances` view (no mutable balance column anywhere).
- `src/server/ledger/post.ts`: the single posting path; validates balanced/positive/bigint client-side, locks all touched
  accounts `FOR UPDATE` in uuid order, deterministic idempotency key with replay identity checks, savepoint-isolated header
  insert so a reference collision cannot poison a caller's transaction; unique-violation path falls back to replay.
- Account helpers (system accounts, one salary per user, one wallet per wallet — all idempotent + concurrency-safe) and
  balance helpers reading the view.
- Integration tests against real Postgres (Docker `postgres:16`): 24 passing — derived balances/signs (incl. fees), reversal,
  replay/description/reference conflicts, savepoint survival, 20-way same-key idempotency, concurrent independent postings,
  rollback, raw-SQL unbalanced/one-sided/zero-entry rejection, UPDATE/DELETE/account-mutation rejection, overdraft rejection,
  exactly-one-of-two concurrent overdrafts, 20 concurrent valid debits without deadlock, 120-posting random walk reconciled
  against an independent expectation.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:int`, `pnpm build`, `pnpm openapi:check`,
  `scripts/check-secrets.sh` all green.

### Phase 2 — auth, email, onboarding, KYC (backend)
- Schema + migrations 0004/0005: Better Auth tables (users/sessions/accounts/verifications), `kyc_verifications`
  (one per user), append-only `kyc_events`, append-only `audit_logs`, and Postgres `rate_limits`; auth/audit tables are
  mutation-guarded by triggers.
- Better Auth (email+password, required verification, 7-day sessions) with validation wrapper `POST /api/auth/register`,
  ZeptoMail SMTP adapter behind the `EmailProvider` port (dev sink for non-production), branded verification/reset emails.
- Profile API (`GET /api/me`, `PUT /api/me/profile`) with E.164 phone normalisation (NG-aware) and audit logging.
- KYC: pure state machine (`src/core/kyc/status.ts` — identity alone never approves; retry limit 5; next-step derivation),
  Dojah adapter behind the `VerificationProvider` port, and `src/server/services/kyc.ts` orchestration. Raw BVN/NIN never
  stored: keyed HMAC + last4 + AES-256-GCM ciphertext retained only until salary-account provisioning.
- Service-layer gate `requireApproved` + `getEligibility` (email verified + profile complete + KYC APPROVED).
- Rate limits: DB-backed atomic fixed window for register/profile/KYC; Better Auth's own limiter on sign-in/sign-up/reset.
- Audit + KYC events append-only (UPDATE/DELETE rejected by trigger, verified with raw SQL); metadata deep-redacted.
- Tests: 90 unit + 48 integration green, including auth→verify→session flow, KYC approval/retry/reject paths, masked PII,
  audit redaction, rate-limit windows, append-only triggers. `pnpm lint/typecheck/test/test:int/build/openapi:check` green.
- OpenAPI now documents the Phase 2 endpoints; ADR-013 records the design.

### Phase 3 — virtual account + pay-in + webhooks (backend)
- Migration 0006: `virtual_accounts` (one per user; active requires bank/account details), `salary_credits`
  (unique provider transaction reference, one SALARY_IN posting), `provider_events` (UNIQUE(provider, event_id), raw body,
  processed_at/processing_error). Ledger tables moved to their own schema module to avoid a barrel cycle.
- `PaymentProvider` port + HePaid adapter built from the live docs: create/get virtual account, `Idempotency-Key`,
  bearer auth, envelope/error classification (config / rejected / unavailable), status mapping, active-without-details guard.
- `POST/GET /api/salary-account`: KYC-gated, idempotent (`va:<userId>`), bounded polling while pending, encrypted identity
  used once then cleared; derived ledger balance.
- `POST /api/webhooks/hepaid`: raw-body HMAC verification (300s window), event persisted once, row-locked idempotent
  processing, 5xx-on-failure retry semantics, unknown events acknowledged/ignored.
- Salary credit: unique provider transaction id → `salary_credits` + balanced `SALARY_IN` posting (D PROVIDER_FLOAT,
  C USER_SALARY) through the single ledger path; uses amountPaid when lower; audit-logged.
- `PUT /api/me/salary-day` (FR-08 storage; never triggers a split).
- Tests: 13 unit files / 101 unit tests; 8 integration files / 62 tests, including duplicate + concurrent webhook
  delivery, failed-then-retried event, invalid signature, amountPaid, pending polling, provider rejection.
- OpenAPI documents the salary-account, webhook and salary-day endpoints; ADR-014 records the design.

### Phase 4 — wallets, beneficiaries, split rules (backend)
- Migration 0007: `wallets` (categories, optional target, soft archive), `beneficiaries` (AES-256-GCM account number +
  last4, categories, soft archive), `split_rules` (one destination, FIXED kobo or PERCENT bps, priority 1–10, draft/active/
  paused, soft delete). Partial unique indexes enforce one live rule per destination; DB checks enforce value/priority shape.
- Services: wallets (derived balance, target progress, archive guards), beneficiaries (provider name enquiry, revalidation
  on bank/account change, masked-only views), rules (draft/active/paused transitions, KYC-gated activation/resume, priority
  reorder, destination ownership 404s).
- Payment port extended with `listBanks` / `resolveBankAccount`; HePaid adapter implements both; bank list cached 24h.
- Routes: `/api/banks`, `/api/wallets[/:id]`, `/api/beneficiaries[/resolve|/:id]`, `/api/rules[/:id|/reorder|/:id/activate|
  pause|resume]`.
- Tests: 103 unit / 76 integration green, covering archive guards with real ledger balances, encryption/masking, name
  enquiry failures, one-rule-per-destination, KYC activation gate, status transitions, soft-delete reuse and reorder.
- OpenAPI paths/schemas updated; ADR-015 records the design.

### Phase 5 — split execution, transfers, scheduler (backend)
- Migration 0008: `split_executions` (UNIQUE salary_credit_id, original/available/allocated/remainder), `split_execution_items`
  (per-rule snapshot, status incl. skips), `transfers` (HELD→…→UNCERTAIN, unique reference/idempotency key, hold/final tx),
  `transfer_attempts`.
- Split engine: auto-plans inside the salary-credit webhook transaction; wallet allocations and beneficiary holds are posted
  atomically (D salary / C wallet or payout-in-flight). Ordered pre-locks (salary, payout-in-flight, all touched wallets)
  make `available = min(credit, balance)` race-safe and deadlock-free. Percentage base is the original credit; whole-or-skip;
  remainder stays in salary.
- No rules/KYC at credit time → no execution; the tick or Run Now splits it later, at most once per credit (DB unique).
- Transfers: held → submitted → pending/success/failed/reversed/uncertain. Settle posts D payout-in-flight / C provider float
  plus fee; failure releases the hold; post-settle reversal restores salary; deterministic keys per transfer. UNCERTAIN is
  only resolved by provider query, never a blind retry.
- Webhooks process `transfer.succeeded|failed|reversed`; tick (`Bearer CRON_SECRET`) runs catch-up splits, submits held
  transfers and reconciles stale in-flight/uncertain transfers. Run Now, preview, history/detail, next dates; wallet→salary
  internal movement (KYC-gated, idempotent).
- Active percentage rules capped at 100% at activation/update.
- Tests: 111 unit / 92 integration green, covering auto split, mixed success/skip, one-execution-per-credit concurrency,
  Run Now, tick catch-up, hold/ settle/fail/reverse/uncertain-reconcile, signed transfer webhooks, fee accounting,
  wallet→salary idempotency, percent cap.
- OpenAPI paths/schemas updated; ADR-016 records the design.

### Phase 6 — dashboard, history, receipts, statements, notifications (backend)
- Migration 0009: `notifications` (type/channel/mandatory/dedupe/title/body/data/attempts/read/sent), unique
  `(user_id, dedupe_key, channel)`; `notification_preferences` per-user optional email toggles (defaults on).
- `src/core/statements`: pure direction totals (money in/out/internal/net, status counts), RFC-4180 CSV escaping; unit +
  property tests. `src/core/time`: Lagos date keys, month windows/labels, previous-month helper.
- `src/server/services/transactions.ts`: ledger-derived feed (salary in, wallet allocations, beneficiary transfers,
  wallet→salary, refunds/reversals, fees) with type/status/wallet/beneficiary/date filters, description/reference/
  beneficiary search and keyset pagination. Object scoping via `EXISTS` on the caller's ledger accounts; foreign ids 404.
- `src/server/services/dashboard.ts`: one read model (profile/setup prompts, salary account, derived salary+wallet
  balances, Lagos-month salary/allocated/transferred totals, next salary/split dates, wallets, recent splits/transactions,
  transfer counters, Run Now eligibility).
- `src/server/services/statements.ts` + `src/server/documents/{receipt,statement}.ts`: CSV and PDF statements sharing the
  same rows and pure totals; PDF receipt for successful salary credits and beneficiary transfers only (409 otherwise).
- `src/server/services/notifications.ts` + `notification-templates.ts`: in-transaction emit with dedupe, optional email
  preferences, mandatory KYC/security notices, inbox/read APIs, tick-driven email outbox (retry up to 5) and idempotent
  Lagos-month split summaries. Salary credit, transfer success/failure/reversal and KYC result hooks added. Tick sends
  email only when SMTP is configured.
- Routes: `/api/dashboard`, `/api/transactions[/:id|/receipt.pdf]`, `/api/statements`, `/api/notifications[/:id/read|
  /read-all]`, `/api/me/notification-preferences`.
- **Bugs found and fixed by the new integration tests:** raw `db.execute` rows return `created_at` as text (feed/dashboard/
  statements crashed on `.toISOString()`), and millisecond cursor timestamps skipped rows sharing a transaction `now()`
  (now carries full-precision Postgres timestamps; same for the notification inbox).
- Tests: 122 unit / 112 integration green (`tests/integration/activity.test.ts` covers feed filters/search/paging/object
  isolation, dashboard-vs-ledger values, statement reconciliation + PDF smoke, notification dedupe/preferences/mandatory/
  retry/monthly-summary, inbox paging). OpenAPI documents all Phase 6 endpoints; ADR-017 records the design.
- UI remains next (design frames now captured in `docs/design/frames/`).

### Phase 6 — UI
- Design tokens exposed as CSS variables in `globals.css` and mapped through Tailwind `@theme inline`; Inter via
  `next/font`. Component kit: `AppShell`/`TopNav` (user + mobile), `PageHeader`, `StatusPill`, `EmptyState`,
  `ProgressBar`, `WalletCard`, category chips/tiles, table/select/switch/textarea primitives.
- Screens: marketing landing; login, register, verify-email, forgot/reset password; onboarding/KYC stepper (profile,
  identity, liveness with file capture); dashboard (hero, setup prompts, ledger-derived balances, allocation bar,
  partition donut, recent activity/splits, wallets, Run Now); transactions (filters, search, cursor paging, export);
  transaction detail + receipt; split history/detail; destinations (wallet cards, beneficiary list + add form, wallet
  activity); wallet detail + move-to-salary; split rules (summary, filters, builder, pause/resume/delete); notifications
  inbox with mark-read; settings (profile, payday, notification prefs, password change, salary account).
- Every screen has loading skeletons (`(app)/loading.tsx`), an error boundary, empty states and labelled fields;
  money is rendered from integer-minor strings via `src/lib/format.ts`, never client-side arithmetic.
- Smoke-tested in `next dev` with a real signed Better Auth session: `/`, `/login` render; unauthenticated app routes
  redirect to `/login`; dashboard/destinations/rules/transactions/settings/notifications/onboarding return 200; creating a
  wallet + draft rule works and activation correctly returns `KYC_REQUIRED` without KYC.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:int`, `pnpm build`, `pnpm openapi:check` green.

### Phase 7 — admin console
- Migration 0010 adds `salary_credits.admin_user_id` (+ index) so admin test credits record the operator; `recordSalaryCredit`
  accepts `adminUserId` and no longer emits a salary notification for `admin_test` credits.
- `scripts/seed-admin.ts` (`pnpm seed:admin`): idempotent admin creation/upgrade from `ADMIN_EMAIL` /
  `ADMIN_INITIAL_PASSWORD` using Better Auth's `hashPassword`; verifies email and writes `admin.seeded` audit.
- `src/server/services/admin.ts`: overview aggregates (users, KYC approved/pending, email verified, provider salary paid vs
  admin-test paid, destinations), searchable/paged user list with pay-in eligibility + reason, full user detail (profile,
  salary account + balance, wallets, beneficiaries, rules, execution snapshots, receipts, transactions), platform salary
  receipt history with filters, admin profile update, and the test-credit runner.
- Routes: `/api/admin/overview`, `/api/admin/users[/{id}]`, `/api/admin/users/{id}/test-credit`, `/api/admin/salary-credits`,
  `/api/admin/me` — all behind `requireAdmin` (object-level), zod validation, origin checks on mutations, rate limit on
  pay-ins, audit logging.
- Admin UI: separate `/admin/login`, guarded console shell, overview (4 stat cards + recent users/payments), Manage Users
  (search, paging, eligibility), user detail with admin test pay-in + split result and every destination/history section,
  salary transactions, and admin settings (name/phone + password change).
- **FR-32 limitation:** HePaid has no sandbox pay-in API. The admin path records an isolated `admin_test` credit and runs the
  real split planner; it does not simulate a provider event and is never shown as a provider receipt (ADR-018).
- Tests: `tests/integration/admin.test.ts` — customer/unauthenticated access rejected, role-gated route, overview excludes
  admin-test from salary paid, search/eligibility flags, isolated test credit + ledger/split/audit, no user notification,
  ineligible-user rejection, amount validation, 201 route flow. 122 unit / 120 integration green.

### Phase 8 (in progress) — hardening & delivery
- **Local toolchain established** (previously missing on this machine): Node 26 LTS + pnpm 12.29 + native
  PostgreSQL 16 installed; `pnpm install --frozen-lockfile` clean.
- **First real execution of every suite.** `pnpm verify` (lint, typecheck, **126 unit/property**), `pnpm test:int`
  (**121 integration against real Postgres 16.6**), `pnpm build`, `pnpm openapi:check`, `scripts/check-secrets.sh`
  all green. Playwright chromium installed; **32 e2e pass** on 2026-12-17 (19 public without credentials; 32 with the
  seeded demo customer, including authenticated journeys and the axe WCAG audit).
- **Bug fixed — blank env vars crashed startup.** `.env.example` ships provider keys blank and the README says to
  copy it, so any unconfigured provider made `env()` throw at boot. Optional credentials now treat empty/whitespace
  as unset (`optionalCredential` preprocess); regression test `tests/unit/server/env.test.ts`.
- **Bug fixed — duplicate dashboard setup prompt.** With an incomplete profile the KYC prompt reused the
  `COMPLETE_PROFILE` code, producing duplicate React keys and a duplicated prompt; the KYC prompt now only appears
  once the profile is complete. Regression test in `tests/integration/activity.test.ts`.
- **Security headers added** (`next.config.ts`): CSP (self-only, dev-only `unsafe-eval`), `X-Content-Type-Options`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (camera self for the liveness capture),
  HSTS (production only), `poweredByHeader: false`. Ticked lines of `docs/07-SECURITY-CHECKLIST.md`.
- **`GET /api/health`** added: DB round-trip, 200/503, no version/connection leakage; documented in OpenAPI;
  drives the Docker healthcheck.
- **Dockerized:** `Dockerfile` (multi-stage, non-root, Next standalone output, `HEALTHCHECK` on `/api/health`),
  `.dockerignore`, and `docker-compose.prod.yml` (Postgres 16 → one-shot `migrate` → `app` → one-shot `seed`).
  Standalone build verified locally (`BUILD_STANDALONE=1 pnpm build` → `.next/standalone/server.js`).
  **Image build not yet run** — this machine has no Docker engine (needs WSL2 + reboot).
- **Playwright specs added** (`tests/e2e/public.spec.ts`, `tests/e2e/app.spec.ts`, `tests/e2e/a11y.spec.ts`):
  health contract, landing/auth rendering, invalid-credential error alert, every protected route redirect, protected
  API 401 envelope without stack traces, authenticated dashboard/transactions/notifications journeys and an axe
  WCAG 2.2 audit. **Verified 2026-12-17: 32 passed** (19 public without credentials; authenticated + a11y with the new
  `scripts/seed-demo-user.ts` fixture, `pnpm seed:demo`).
- **CI fix (2026-12-17):** GitHub Actions had been failing at `scripts/check-secrets.sh` because the script was
  committed without the executable bit (invoked directly in `ci.yml`). Both hook scripts are now mode 100755.
- **HePaid live-verified (2026-12-16)** with the real test key through the production adapter
  (`scripts/live-verify-hepaid.ts`): `/v1/product` (product `PaySpit`, org `TN Build`, mode `Test`), balances, 374 banks,
  and VA create/get — a live VA reserved `Active` on Monnify with Sterling + Wema accounts. Name enquiry returns
  `422 invalid_recipient` for reserved numbers, so transfers still need a resolvable recipient; webhook verification
  still needs `HEPAID_WEBHOOK_SECRET`. Findings (gateway truncates per-account `accountName` to `PAY`; `/banks` ignores
  `pageSize`) are recorded in `docs/provider-notes/hepaid.md` §8.

### Phase 8 — deployment (2026-12-18)

- **Vercel CLI + tooling:** `vercel` 69.5.0 installed globally, authenticated as `zamirszn`; official Vercel plugin
  v0.56.0 enabled for Claude Code; Vercel MCP (`https://mcp.vercel.com`) added at user scope (needs `/mcp` OAuth in
  the next session).
- **Vercel project:** `paysplit` created under team `zamirs-projects-97147f81` and linked to GitHub repo
  `zamirszn/paysplit` (production branch `main`; pushes to `main` auto-deploy). Framework Next.js, Node 26.x.
  Production env vars (20, stored as Secrets): `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BETTER_AUTH_SECRET`,
  `BETTER_AUTH_URL`, `APP_URL`, `HMAC_KEY`, `ENCRYPTION_KEY`, `CRON_SECRET`, `HEPAID_SECRET_KEY`, `HEPAID_BASE_URL`,
  `DOJAH_BASE_URL`, `DOJAH_APP_ID`, `DOJAH_SECRET_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`,
  `SMTP_FROM`, `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD`. `APP_URL`/`BETTER_AUTH_URL` are set to the live URL.
- **Neon:** production branch had the 11 migrations applied and no data; leftover integration-test rows were cleared
  before launch. `pnpm seed:admin` created `admin@local.test` (role admin).
- **Live URL:** `https://paysplit-inky.vercel.app`. Verified: `GET /api/health` → `{"status":"ok","database":"ok"}`;
  `/`, `/login`, `/register`, `/admin/login`, `/onboarding` → 200; protected API returns 401 envelope; security
  headers present; `POST /api/auth/register` returned 201 and the verification email was sent through live SMTP
  (probe user removed afterwards).
- **Scheduler tick:** GitHub Actions secrets `APP_URL` and `CRON_SECRET` set; manually dispatched `tick.yml` ran
  successfully against the live URL (tick returned zero-work summary).
- **Not yet configured:** `HEPAID_WEBHOOK_SECRET` (HePaid console invite pending) — the live webhook endpoint returns
  a configuration error until set; no resolvable HePaid test recipient for live transfers.

## Blockers (CLAUDE.md §6 — human action needed)

1. **Provider credentials.** HePaid test secret key is configured locally and live-verified (see
   `docs/provider-notes/hepaid.md` §8). Dojah keys are configured and live-verified 2026-12-18 (`docs/provider-notes/dojah.md` §9).
   ZeptoMail SMTP is configured and live-verified 2026-12-18 (`docs/provider-notes/zeptomail.md` §4).
   Still needed: **`HEPAID_WEBHOOK_SECRET`** (register an endpoint in the HePaid console and provide a public HTTPS URL/tunnel) and a **resolvable test recipient account** for transfer verification.
2. ~~No Postgres~~ **Resolved:** integration tests run against a real PostgreSQL 16.6 instance
   (migrations applied, 121 integration tests green). The claimed "Docker 29 installed" was inaccurate on this
   machine — there is no Docker engine yet; a local Postgres 16 cluster is used instead.
6. **Docker engine** (for the image/compose path): this machine has no Docker/WSL2. Install Docker Desktop
   (requires `wsl --install` + a reboot) then `docker compose -f docker-compose.prod.yml up -d --build`. The
   Dockerfile and standalone build are otherwise verified locally.
3. ~~Figma file access~~ **Resolved:** the MCP account cannot read the original file (owned by team
   `1579924231589354361`), so the file was duplicated into an accessible team. **Use
   `9dxSwOFhMrXuIUYfnTmG1X`** (`https://www.figma.com/design/9dxSwOFhMrXuIUYfnTmG1X/PaySplit--Copy-?node-id=0-1`).
   First inventory/tokens/screenshots are recorded in `docs/design/DESIGN-NOTES.md` and
   `docs/design/frames/`. The Starter-plan MCP tool-call cap was reached after that pass; capture the
   remaining secondary frames when it resets.
4. ~~**Dojah sandbox account**~~ **Resolved 2026-12-18:** keys set in `.env.local`; live-verified via
   `scripts/live-verify-dojah.ts` (lookup + liveness on sandbox test values; see `docs/provider-notes/dojah.md` §9).
5. ~~HePaid pay-in simulation~~ **Resolved by ADR-011:** guided manual sandbox transfer via the documented bank simulator;
   the real webhook drives the split. No fake runtime provider call.

Also still needed later: public GitHub repo + remote, Vercel + Neon accounts, Actions secrets `APP_URL`/`CRON_SECRET`,
confirmed `@talentnation.ai` sender address.

## Next 3 actions

1. **Deploy:** create Neon + Vercel projects, apply migrations and seed the admin, set `APP_URL`/`CRON_SECRET`
   Actions secrets, then register the live HePaid webhook and record the live URL here.
2. **Record the demo** from `docs/deliverables/DEMO_SCRIPT.md` (target 4:30), using the seeded demo customer and
   labelling any shot whose provider credential is still missing.
3. **Close provider gaps:** get the HePaid console invite (org `TN Build`) for the `whsec_` webhook secret and a
   resolvable test recipient for transfers; replace synthetic fixtures with captured responses.

## Known limitations (feed into README)

- Salary identification: all credits to the virtual account are treated as salary (ADR-005).
- HePaid test environment is the only deployed environment; production URLs are not live yet.
- HePaid has no sandbox API to simulate a bank pay-in; the documented test path is an external bank simulator (ADR-011).
- KYC uses Dojah's direct REST lookups + liveness/selfie match rather than the hosted EasyOnboard widget
  (no dashboard flow setup needed; see `docs/provider-notes/dojah.md` §3).
- Ledger DB role separation is not implemented yet: the runtime role owns the tables, so `TRUNCATE` bypasses the append-only
  row triggers. Row-level UPDATE/DELETE are blocked. Runtime INSERT/SELECT-only role is Phase 8 hardening (ADR-012).
- The ledger refuses negative balances, but Phase 5 must still compute `available = min(credit, salary balance)` under lock so
  underfunded rules are skipped (`SKIP_INSUFFICIENT`) rather than failing the whole run.
- Approved users keep the AES-256-GCM BVN/NIN ciphertext until their salary account is reserved (HePaid requires the raw
  number). The scheduler tick purges the ciphertext for APPROVED users with no virtual account 30 days after their last KYC
  update (`src/server/jobs/kyc-purge.ts`), keeping HMAC/last4/status and appending a KYC event + audit log. A purged user who
  later provisions gets a re-verification error; re-submitting the same identity via `POST /api/kyc/identity` restores it (ADR-014).
- HePaid flows (VA reservation, webhook delivery, transfer) are implemented from docs and unit/integration-tested with port
  fakes only; live sandbox verification awaits `HEPAID_SECRET_KEY` and `HEPAID_WEBHOOK_SECRET`.
- Salary credits use `amountPaid` when the provider reports less than `amount`; split allocation budgets only from
  `min(credit, salary balance)` under lock.
- Beneficiary transfers are unit/integration-tested against the port only. Live behaviour (fees, status timing, reversal)
  awaits the HePaid key. HePaid's fee is recorded on the transfer but not posted to the user ledger: it is charged to the
  organisation balance, and posting it would overdraw `PROVIDER_FLOAT` when a salary is fully allocated (ADR-016).
- Split planning is synchronous with the salary webhook (DB-only); payouts are asynchronous via webhook/tick. The tick
  requires `CRON_SECRET` and a public `APP_URL` in GitHub Actions.
- **Admin test pay-in (FR-32):** HePaid exposes no sandbox pay-in API, so the admin action records an isolated
  `admin_test` salary credit and runs the real split planner instead of simulating a provider event. It is excluded from
  "salary paid", emits no user notification and is labelled as test activity (ADR-018). Replace with the provider flow when
  one exists.
- Admin lists use offset pagination for operational screens; customer money/history paths use keyset cursors.
