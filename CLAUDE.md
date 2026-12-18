# CLAUDE.md — PaySplit build instructions

You are building **PaySplit**, a fintech salary-splitter, end to end (web app + backend + real sandbox integrations),
as a Talent Nation Full Stack Engineer assessment. Timebox: 5–7 days. **A smaller, correct, well-built slice beats a large, broken one.**

## 0. Read order (do this first, every new session)
1. This file.
2. `docs/00-BUILD-BRIEF.md` — goals, precedence rules, MVP cut line.
3. `docs/DECISIONS.md` — pre-made architecture decisions (ADRs). Deviate only by appending a new ADR.
4. `docs/STATUS.md` — where the build is now (you maintain it).
5. The doc for the phase you are working on (`docs/06-BUILD-PLAN.md` lists them).
Full source specs live in `docs/source/` (PRD = most detailed; Role brief = what is graded; Scope = hard-parts rubric).

## 1. Precedence when documents disagree
`Role brief (FullStack)` > `PRD v1.2` > `Project Scope`. Where the PRD is more specific than the Role brief, follow the PRD unless it
contradicts the Role brief. Log every conflict you resolve in `docs/DECISIONS.md`.

## 2. Non-negotiable rules (the graders look at these first)
**Money**
- Money is **integer minor units** (kobo) in a `bigint`/`BigInt`. Never `number` for stored money, never floats, currency always explicit (`NGN`).
- Percentages are stored as **basis points** (integer, 10000 = 100%). Percentage requested amount = `floor(originalSalaryMinor * bps / 10000)` using BigInt. Round **down**; never over-allocate.
- All money math lives in `src/core/money/` and `src/core/allocation/` — pure functions, no I/O, no provider imports, 100% unit + property tested.

**Ledger**
- Double-entry, append-only. Every movement = one `ledger_transaction` with ≥2 `ledger_entries`, debits == credits per currency.
- Entries are immutable (DB trigger blocks UPDATE/DELETE). Corrections = reversing transactions.
- **Balances are derived from entries**, never mutated in place. Do not add a mutable `balance` column as source of truth.
- All posting goes through ONE service (`src/server/ledger/post.ts`). No other code inserts entries.

**Idempotency & concurrency**
- Every external transfer has a unique idempotency key derived deterministically (`execution_id + rule_id`), also passed to the provider as its unique reference.
- Webhooks: persist raw event first with `UNIQUE(provider, provider_event_id)`; process idempotently; tolerate duplicate/out-of-order delivery; terminal states never regress.
- One split execution per salary credit (`UNIQUE(salary_credit_id)`). Lock with `SELECT … FOR UPDATE` / advisory locks inside DB transactions.
- Uncertain provider outcome (timeout/5xx/unknown) → state `UNCERTAIN`; **reconcile by querying the provider before any retry**. Never blind-retry a payout.

**Security**
- Secrets only from env vars. Never in the repo, client bundle, logs, or error messages. Run `scripts/check-secrets.sh` before every commit.
- Authorization on every endpoint, checked server-side, object-level (user can only touch own rows). Admin routes need `role=admin`.
- KYC gating enforced in the **service layer** (not just UI): unverified users can configure, cannot activate rules/disburse/receive-split/move money.
- Validate all input with zod at the edge. Mask PII (BVN/NIN/account numbers). Never log PII, tokens, or provider secrets (pino redaction list).
- Rate-limit auth + sensitive endpoints. Audit-log sensitive actions (login, rule changes, disbursements, KYC, admin actions).

**Providers**
- Real sandboxes for auth email (ZeptoMail SMTP), KYC (Dojah), payments (HePaid). **Do not mock them at runtime.** Fakes are allowed only inside automated tests.
- Core (allocation, ledger, scheduler) never imports a vendor SDK/HTTP client. Everything vendor-specific sits behind ports in `src/server/ports/` with adapters in `src/server/adapters/`.
- Before writing any adapter: read the provider's live docs and write findings to `docs/provider-notes/<provider>.md` (see `docs/04-PROVIDERS.md`). **Never invent endpoints, headers, or webhook shapes.**

## 3. Stack (defaults; see ADR-001)
TypeScript (strict) · Next.js (App Router) · Tailwind + shadcn/ui · Postgres (Neon free) + Drizzle ORM + SQL migrations ·
Better Auth (email+password, verification, sessions) · zod · pino · nodemailer (ZeptoMail SMTP) · pdf-lib (receipts/statements) ·
Vitest + fast-check + Playwright · pnpm · Docker Compose (local Postgres) · Vercel (app) + GitHub Actions (CI + 5-min scheduler tick).

## 4. Repo layout (target)
```
src/core/            pure domain: money, allocation, state machines, schedule math (NO I/O)
src/server/db/       drizzle schema, migrations, tx helpers
src/server/ledger/   the single posting service + balance queries
src/server/services/ onboarding, kyc, wallets, beneficiaries, rules, split, transfers, notifications, statements, admin
src/server/ports/    VerificationProvider, PaymentProvider, EmailProvider interfaces
src/server/adapters/ dojah/, hepaid/, zeptomail-smtp/, (test fakes under tests/fakes only)
src/server/jobs/     scheduler tick, retry, reconciler, outbox
src/server/webhooks/ signature verify + event persistence + dispatch
src/app/             Next.js routes (thin) — (auth), (app) user dashboard, admin, api/*
src/components/      UI
openapi/openapi.yaml API contract — single source of truth, kept in sync
tests/               unit, property, integration (real Postgres), e2e
docs/                specs, ADRs, provider notes, STATUS, deliverables
```

## 5. How to work
- Work **phase by phase** (`docs/06-BUILD-PLAN.md`). Each phase ends with its exit checks green, a commit, and an update to `docs/STATUS.md`.
- **Build the pure core + ledger + tests BEFORE UI.** Money correctness is the main grade.
- Plan first for anything non-trivial (write the plan, then code). Keep commits small, conventional-commit messages.
- Prefer migrations over ad-hoc schema edits. DB constraints are part of correctness (unique, check, FK, triggers).
- UI must match the Figma (`docs/design/README.md`). If you cannot access Figma, ask the user for exported frames — do not guess a new design.
- Every screen: loading, empty, error, success states; labelled form fields; keyboard + screen-reader sane (WCAG 2.2 AA target).
- Add tests with the code, not after. A phase is not done with failing/missing tests for its money/security paths.
- Keep `openapi/openapi.yaml`, `README.md`, and `docs/deliverables/TOOL_CHOICE_WRITEUP.md` current as you go — not at the end.

## 6. When to stop and ask the human
Only for: missing/invalid credentials, a provider capability that doesn't exist in the sandbox (e.g. no way to simulate a pay-in),
Figma access, deployment account access, or a decision that would change the money model. Otherwise decide, log an ADR, continue.
Never fake a provider capability silently. If a sandbox can't do something, say so and propose the closest honest alternative.

## 7. Definition of Done (whole project)
See `docs/09-DELIVERABLES.md`. In short: public repo + README, live URL on free host, 3–5 min demo script/video, tool-choice writeup,
all MVP requirements in `docs/REQUIREMENTS.md` checked, CI green, `scripts/check-secrets.sh` clean, no secrets in git history.

## 8. Slash commands & agents available
`/status` `/phase <n>` `/verify` `/money-audit` `/security-audit` `/provider-discovery <name>` `/deliverables` ·
agents: `money-auditor`, `security-auditor`.

## 9. Figma tooling
For anything involving Figma, use the Figwright MCP tools (figwright), not the official Figma MCP. Use the figma-codegen skill to turn designs into code and figma-build to build designs in Figma.
