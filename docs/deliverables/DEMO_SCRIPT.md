# PaySplit demo script (target 4:30)

Record at 1440×900 against the deployed URL (or `pnpm dev` with sandbox credentials). Keep secrets and
full BVN/NIN off screen; the app masks them by design.

## Preconditions

- Postgres running, migrations applied, `pnpm seed:admin` done, a fresh demo user ready. For a customer session
  without the provider email flow, seed the local test fixture: `DEMO_EMAIL=… DEMO_PASSWORD=… pnpm seed:demo`.
- **Full live path needs:** `SMTP_PASSWORD` (real verification email), Dojah sandbox keys (KYC approval) and the
  HePaid webhook endpoint registered with its `whsec_` secret. As of 2026-12-17 the HePaid key is live but the
  console invite is pending, and Dojah/SMTP keys are not available — use the **fallback** column for those shots
  and say plainly that the evidence comes from the integration suite, not the provider.
- HePaid live-verified so far: product identity, balances, 374 banks, virtual-account create/get.

| Time | Shot | Points to make | If a credential is missing |
|---|---|---|---|
| 0:00 | Title card + `docs/01-ARCHITECTURE.md` diagram | Salary splitting with a double-entry, append-only ledger. Money never lives in a mutable balance column. | — |
| 0:15 | Landing `/` → sign in `/dashboard` | One-line product; ledger-derived balances and next-split state. | — |
| 0:30 | Register → verification email → `/onboarding` | Real ZeptoMail email, then profile (country + phone) → BVN/NIN lookup → liveness → `APPROVED`. | No SMTP/Dojah: register, show the verification email failing loudly rather than silently, then skip to an already-approved demo user and cite `tests/integration/{auth,kyc-service}.test.ts`. |
| 1:30 | KYC gate on a fresh, unverified account: `POST /api/rules/:id/activate` | The service layer returns `KYC_REQUIRED` (403) — not only a UI gate. Show the response body. | Works without any provider key. |
| 1:45 | Dashboard → create salary account → `/destinations` | HePaid reserves the dedicated account (live-verified: VA `Active` on Monnify, Sterling + Wema). Create two wallets (one with a target) and two beneficiaries; masked account numbers. | Without KYC approval the salary account is gated; show the live VA via `scripts/live-verify-hepaid.ts` output instead and note the gate. |
| 2:30 | `/rules/new` ×4 with priorities | The brief's worked example: 10% (₦60,000) to a savings wallet, ₦100,000 to mother, ₦50,000 to brother, ₦200,000 to another wallet. Show the priority-ordered summary and allocation bar. Percent base is the **original** credit. | Rule creation works while unverified; activation stays gated. |
| 3:00 | Admin `/admin/login` → `/admin/users/:id` → test pay-in ₦600,000 | Split runs through the same planner. Point out the "Admin test credit" label and that salary-paid totals exclude it (ADR-018). | Requires an eligible user (KYC approved + active VA); otherwise show the admin overview/user inspection and cite `tests/integration/admin.test.ts`. |
| 3:30 | `/splits/:id` | Allocated vs remainder (₦600,000 → ₦410,000 allocated, ₦190,000 remains in salary with the brief's example rules), each rule's requested/allocated/status, snapshot preserved. | Same evidence is asserted in `tests/integration/splits.test.ts`. |
| 3:50 | Hard parts | (1) Replay the same `virtual_account.credited` webhook — no duplicate credit or split (`UNIQUE(salary_credit_id)`). (2) A too-small second credit — the rule is skipped whole and the remainder kept (`SKIP_INSUFFICIENT`). (3) A forced failed/uncertain payout — hold released or provider queried, notification sent, never a blind retry. | Run `pnpm test:int` and show the passing cases: duplicate/concurrent webhook delivery, one-execution-per-credit, uncertain-then-reconcile. Do not describe these as live provider runs. |
| 4:10 | `/transactions/:id` → receipt PDF → CSV statement | Amounts reconcile with ledger deltas; internal wallet moves are not counted as income. | Data exists only after a split; otherwise show the integration assertions for statement totals. |
| 4:25 | Close: repo, README, known limitations | Tests: **126 unit/property, 121 integration, 32 Playwright** (public + authenticated + a11y, last local run 2026-12-17). Say what is live-verified vs pending: HePaid VA/banks live; transfers, webhooks, Dojah, SMTP and deployment pending. | — |

## Pre-record checklist

- [ ] `pnpm verify`, `pnpm test:int`, `pnpm test:e2e`, `pnpm build`, `bash scripts/check-secrets.sh` green
- [ ] Fresh database or a clean demo user; admin seeded
- [ ] Provider keys present where a shot claims provider behaviour; otherwise use the fallback and label it
- [ ] HePaid webhook endpoint registered (or explicitly say it is pending)
- [ ] Notification inbox has at least one unread item
- [ ] Browser zoom 100%, no other tabs, no `.env` values visible
