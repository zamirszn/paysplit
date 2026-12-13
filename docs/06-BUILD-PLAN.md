# 06 — Build Plan (phases, exit checks)

Budget: ~7 days. Each phase: plan → build with tests → run exit checks → commit → update `docs/STATUS.md` + `docs/REQUIREMENTS.md`.

| # | Phase | Est. | Read | Exit checks |
|---|---|---|---|---|
| 0 | **Setup & discovery** | 0.5d | 04, design/README | repo scaffolded, CI green, docker Postgres up, provider notes for HePaid/Dojah/ZeptoMail written, curl-verified; Figma frames reviewed; secrets check script wired as pre-commit |
| 1 | **Pure core + ledger** | 1d | 02, 03 | money utils + allocation engine with unit + property tests; migrations for ledger with triggers; `ledger.post()` with integration tests (balanced, immutable, derived balances, concurrency) |
| 2 | **Auth, email, onboarding, KYC** | 1d | 04, 05 | register→verify email (real SMTP)→profile→NIN/BVN→liveness→status mapping; backend KYC gate middleware + tests; rate limit + audit log; masked PII |
| 3 | **Virtual account + pay-in + webhooks** | 0.75d | 04, 02 | provision account; webhook receiver (signature, dedupe, out-of-order); pay-in → `salary_credits` + ledger credit; duplicate webhook test; salary-account UI |
| 4 | **Wallets, beneficiaries, rules** | 0.75d | 03 | CRUD + one-rule-per-destination (DB + service), bank list + name resolve, rule builder UI w/ review step, draft/active/pause, validation |
| 5 | **Split execution + transfers + scheduler** | 1.25d | 01, 03 | auto split on credit, Run Now preview/confirm, hold/settle/reverse postings, idempotent transfers, uncertain→reconcile, tick endpoint + GH Action, no-double-run tests (concurrent), Wallet→salary |
| 6 | **Dashboard, history, receipts, statements, notifications, settings** | 1d | 05 | all FR-20..25; filters/search/pagination; PDF receipt; CSV+PDF statement totals reconcile to ledger; in-app + email notifications deduped |
| 7 | **Admin** | 0.5d | 05 | seeded admin, user list/detail, eligible-only pay-in → real webhook → split breakdown, audit log |
| 8 | **Hardening & delivery** | 1d | 07, 08, 09 | security review pass, a11y pass, empty/loading/error states audit, e2e happy path, OpenAPI complete, deploy to Vercel+Neon, GH Action tick live, README, writeup, demo script |

## Per-phase working loop
1. `/phase <n>` — restate scope, list files you'll touch, list tests you'll write. 2. Implement. 3. `/verify`. 4. `/money-audit` (phases 1,3,5,6) or `/security-audit` (2,7,8). 5. Commit, update STATUS.

## Daily sanity checks
`pnpm lint && pnpm typecheck && pnpm test && scripts/check-secrets.sh` must pass before every commit.
