# STATUS (Claude Code: update at the end of every phase and before ending a session)

**Current phase:** 4 — Wallets, beneficiaries, rules **backend complete locally** (Phase 5 next; UI blocked by design access)
**Last green commit:** see `git log -1`
**Decisions pending / blockers:** see "Blockers" below
**Provider discovery:** HePaid ✅ docs + adapter (unit-tested) / ☐ live-verified · Dojah ✅ docs / ☐ live-verified (no keys) · ZeptoMail ✅ docs + TLS / ☐ auth send (no password)
**Design source:** Figma MCP authenticated but returns access-denied for `lvhOGOmnrBQYJDRNdbIP9D` (see Blockers)
**Deployed URL:** —  **Repo URL:** — (no remote yet)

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

## Blockers (CLAUDE.md §6 — human action needed)

1. **Provider credentials.** `.env.local` now exists locally with generated auth/encryption/HMAC secrets and a local
   `DATABASE_URL`; it has **no** HePaid, Dojah or SMTP credentials. Live provider verification and email/KYC/transfer
   paths need: `HEPAID_SECRET_KEY`/`HEPAID_BASE_URL`, `DOJAH_APP_ID`/`DOJAH_SECRET_KEY` (+ public/webhook keys),
   `SMTP_PASSWORD` and the confirmed `SMTP_FROM` sender.
2. ~~No Postgres~~ **Resolved:** Docker 29 installed; `docker compose up -d db` runs `postgres:16`; migrations applied and
   integration tests green.
3. **Figma file access.** The MCP is authenticated but `create_session`/`get_metadata` for
   `lvhOGOmnrBQYJDRNdbIP9D` return “Figma could not access the requested file” (debug UUIDs
   `eadc9d98-e593-4b76-853b-81c545ea14ae`, `71dafb51-0f3e-4604-9917-340fc76b7dd2`, and earlier ones). Share the file with
   the connected account (view is enough) or provide an accessible URL. No visual design is invented.
4. **Dojah sandbox account**: create one and provide the keys above.
5. ~~HePaid pay-in simulation~~ **Resolved by ADR-011:** guided manual sandbox transfer via the documented bank simulator;
   the real webhook drives the split. No fake runtime provider call.

Also still needed later: public GitHub repo + remote, Vercel + Neon accounts, Actions secrets `APP_URL`/`CRON_SECRET`,
confirmed `@talentnation.ai` sender address.

## Next 3 actions

1. **Unblock design** — share `lvhOGOmnrBQYJDRNdbIP9D` with the MCP account or export frames to `docs/design/frames/`.
   Then write the real DESIGN-NOTES, theme Tailwind/shadcn, and build the shell/base components.
2. **Phase 5** — split execution engine, transfers + idempotency, scheduler tick, uncertain→reconcile, wallet→salary.
3. Human supplies blocker 1 (HePaid/Dojah/SMTP). Then live-verify `GET /v1/product`, VA reservation, Dojah NIN/BVN and the
   webhook endpoint, and replace synthetic fixtures with captured responses.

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
  number). A purge/re-verification policy for never-provisioned users is Phase 8 hardening (ADR-014).
- HePaid flows (VA reservation, webhook delivery, transfer) are implemented from docs and unit/integration-tested with port
  fakes only; live sandbox verification awaits `HEPAID_SECRET_KEY` and `HEPAID_WEBHOOK_SECRET`.
- Salary credits use `amountPaid` when the provider reports less than `amount`; split allocation (Phase 5) must budget only
  from funds actually received.
