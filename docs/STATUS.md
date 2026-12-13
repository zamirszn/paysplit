# STATUS (Claude Code: update at the end of every phase and before ending a session)

**Current phase:** 0 — Setup & discovery (scaffold complete; 4 human blockers before Phase 0 can be signed off)
**Last green commit:** see `git log -1` (Phase 0 scaffold)
**Decisions pending / blockers:** see "Blockers" below
**Provider discovery:** HePaid ✅ docs / ☐ live-verified · Dojah ✅ docs / ☐ live-verified (no keys) · ZeptoMail ✅ docs + TLS / ☐ auth send (no password)
**Deployed URL:** —  **Repo URL:** — (no remote yet)

## Done

- Git repo initialised on `main`; `scripts/install-hooks.sh` installed the pre-commit secret scan.
- Next.js 16.5.1 (App Router, `src/`, TS strict, ES2022 for BigInt) + React 19.3 + Tailwind 4 + shadcn/ui scaffolded in place
  without deleting kit files. Foundational shadcn components added (button, card, input, label, badge, separator,
  skeleton, sonner, alert).
- Tooling: ESLint 10, `tsc --noEmit` with Next typegen, Vitest 5 (unit/property + separate integration config),
  Playwright 1.66 config, drizzle-kit 0.31 + drizzle config, `tsx`, zod 4, pino, nodemailer, pdf-lib.
- Package scripts: `dev build start lint typecheck test test:watch test:int test:e2e db:generate db:migrate db:studio
  openapi:check seed:admin check:secrets verify` — all pass except DB-dependent ones (no Postgres yet).
- `openapi/openapi.yaml` created (3.1.0 envelope/error schemas) and `scripts/check-openapi.ts` validates structure,
  unique operationIds and local `$ref`s. `pnpm openapi:check` green.
- GitHub Actions workflows moved to `.github/workflows/` (`ci.yml`, `tick.yml`).
- Provider discovery written from live docs + OpenAPI spec: `docs/provider-notes/hepaid.md`, `dojah.md`, `zeptomail.md`.
  Sanitised fixtures added under `tests/fixtures/{hepaid,dojah}/`.
- Figma: not accessible (no MCP, no exported frames). `docs/design/DESIGN-NOTES.md` documents the blocker and the exact
  frames needed; no design invented.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (3 tests), `pnpm build`, `pnpm openapi:check`, `scripts/check-secrets.sh`
  all green.

## Blockers (CLAUDE.md §6 — human action needed)

1. **`.env.local` does not exist** in the project (only `.env.example`). Provider keys, SMTP password, Better Auth /
   encryption / HMAC secrets and `DATABASE_URL` are therefore unavailable. Create it and paste the real values; I cannot
   read it, but I can use it via env vars at runtime.
2. **No Postgres / Docker** on this machine (`docker`, `psql` absent; no Docker service). Choose one:
   install Docker Desktop (then `docker compose up -d db`), or provide a Neon `DATABASE_URL` +
   `DATABASE_URL_UNPOOLED`. Phase 1 integration tests need real Postgres.
3. **Figma access**: install the Figma MCP or export frames into `docs/design/frames/` (see `docs/design/README.md`
   and the list in `docs/design/DESIGN-NOTES.md`). UI implementation is otherwise blocked; backend/core can proceed.
4. **Dojah sandbox account**: `DOJAH_APP_ID` / `DOJAH_SECRET_KEY` (+ `DOJAH_PUBLIC_KEY`, `DOJAH_WEBHOOK_SECRET`).
5. **HePaid pay-in simulation**: no API exists to simulate a bank transfer into a virtual account. Need a decision on the
   honest admin "pay-in" path (show reserved account + Monnify Bank Simulator, or another supported sandbox mechanism).
   Do not fake it.

Also still needed later: public GitHub repo + remote, Vercel + Neon accounts, Actions secrets `APP_URL`/`CRON_SECRET`,
confirmed `@talentnation.ai` sender address.

## Next 3 actions

1. Human supplies blockers 1–4; then run live curl verification of HePaid (`GET /v1/product`, bank list/resolve) and
   Dojah (sandbox NIN/BVN, liveness) and replace synthetic fixtures with captured sandbox responses.
2. Start **Phase 1** (pure core + ledger) — this needs no provider keys, only Postgres for integration tests. If Postgres
   is still unavailable, build and unit/property-test `src/core/money` + `src/core/allocation` first.
3. Once Figma is available, write the real `DESIGN-NOTES.md`, configure Tailwind tokens, then proceed with Phase 2+ UI.

## Known limitations (feed into README)

- Salary identification: all credits to the virtual account are treated as salary (ADR-005).
- HePaid test environment is the only deployed environment; production URLs are not live yet.
- HePaid has no sandbox API to simulate a bank pay-in; the documented test path is an external bank simulator.
- KYC uses Dojah's direct REST lookups + liveness/selfie match rather than the hosted EasyOnboard widget
  (no dashboard flow setup needed; see `docs/provider-notes/dojah.md` §3).
