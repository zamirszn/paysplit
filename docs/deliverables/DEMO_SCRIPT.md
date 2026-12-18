# PaySplit demo script (target 4:30)

Record at 1440×900 against the live deployment (`https://paysplit-inky.vercel.app`) or `pnpm dev` with sandbox
credentials. Keep secrets and full BVN/NIN off screen; the app masks them by design.

## Preconditions

- **Live deployment (2026-12-18):** migrations applied, admin seeded, and the 5-minute GitHub Actions tick configured
  (`docs/STATUS.md`). Use a fresh customer account for the register → KYC shot. For a local recording: Postgres
  running, migrations applied, `pnpm seed:admin` done, and — to skip the provider email flow — seed a verified
  fixture with `DEMO_EMAIL=… DEMO_PASSWORD=… pnpm seed:demo`.
- **Live-verified 2026-12-18:** ZeptoMail SMTP (live auth send; `scripts/live-verify-zeptomail.ts`), Dojah sandbox
  (NIN/BVN lookup + liveness/selfie; `scripts/live-verify-dojah.ts`), and the deployment at
  `https://paysplit-inky.vercel.app` (`/api/health` ok; live registration sent the verification email). HePaid is
  live-verified (2026-12-16) for product identity, balances, 374 banks and virtual-account create/get.
- **Still pending:** `HEPAID_WEBHOOK_SECRET` (HePaid console invite) and a resolvable HePaid test recipient. Without
  them, live `virtual_account.credited` delivery and live beneficiary transfers are unverified: use the admin test
  pay-in and the **fallback** column where those are needed, and say plainly that the evidence comes from the
  integration suite, not the provider.

| Time | Shot | Points to make | If a credential is missing |
|---|---|---|---|
| 0:00 | Title card + `docs/01-ARCHITECTURE.md` diagram | Salary splitting with a double-entry, append-only ledger. Money never lives in a mutable balance column. | — |
| 0:15 | Landing `/` → sign in `/dashboard` | One-line product; ledger-derived balances and next-split state. | — |
| 0:30 | Register → verification email → `/onboarding` | Real ZeptoMail email, then profile (country + phone) → BVN/NIN lookup → liveness → `APPROVED`. | If SMTP/Dojah are unavailable: register and show the verification email failing loudly rather than silently, then skip to an already-approved demo user and cite `tests/integration/{auth,kyc-service}.test.ts`. |
| 1:30 | KYC gate on a fresh, unverified account: `POST /api/rules/:id/activate` | The service layer returns `KYC_REQUIRED` (403) — not only a UI gate. Show the response body. | Works without any provider key. |
| 1:45 | Dashboard → create salary account → `/destinations` | HePaid reserves the dedicated account (live-verified: VA `Active` on Monnify, Sterling + Wema). Create two wallets (one with a target) and two beneficiaries; masked account numbers. | Without KYC approval the salary account is gated; show the live VA via `scripts/live-verify-hepaid.ts` output instead and note the gate. |
| 2:30 | `/rules/new` ×4 with priorities | The brief's worked example: 10% (₦60,000) to a savings wallet, ₦100,000 to mother, ₦50,000 to brother, ₦200,000 to another wallet. Show the priority-ordered summary and allocation bar. Percent base is the **original** credit. | Rule creation works while unverified; activation stays gated. |
| 3:00 | Admin `/admin/login` → `/admin/users/:id` → test pay-in ₦600,000 | Split runs through the same planner. Point out the "Admin test credit" label and that salary-paid totals exclude it (ADR-018). | Requires an eligible user (KYC approved + active VA); otherwise show the admin overview/user inspection and cite `tests/integration/admin.test.ts`. |
| 3:30 | `/splits/:id` | Allocated vs remainder (₦600,000 → ₦410,000 allocated, ₦190,000 remains in salary with the brief's example rules), each rule's requested/allocated/status, snapshot preserved. | Same evidence is asserted in `tests/integration/splits.test.ts`. |
| 3:50 | Hard parts | (1) Replay the same `virtual_account.credited` webhook — no duplicate credit or split (`UNIQUE(salary_credit_id)`). (2) A too-small second credit — the rule is skipped whole and the remainder kept (`SKIP_INSUFFICIENT`). (3) A forced failed/uncertain payout — hold released or provider queried, notification sent, never a blind retry. | Run `pnpm test:int` and show the passing cases: duplicate/concurrent webhook delivery, one-execution-per-credit, uncertain-then-reconcile. Do not describe these as live provider runs. |
| 4:10 | `/transactions/:id` → receipt PDF → CSV statement | Amounts reconcile with ledger deltas; internal wallet moves are not counted as income. | Data exists only after a split; otherwise show the integration assertions for statement totals. |
| 4:25 | Close: repo, README, known limitations | Tests: **126 unit/property, 121 integration, 32 Playwright** (public + authenticated + a11y, last local run 2026-12-17). Say what is live-verified vs pending: HePaid VA/banks live-verified; Dojah, ZeptoMail SMTP and the deployment live-verified; HePaid webhook secret and a resolvable transfer recipient still pending. | — |

## Pre-record checklist

- [ ] `pnpm verify`, `pnpm test:int`, `pnpm test:e2e`, `pnpm build`, `bash scripts/check-secrets.sh` green
- [ ] Fresh database or a clean demo user; admin seeded
- [ ] Provider keys present where a shot claims provider behaviour; otherwise use the fallback and label it
- [ ] HePaid webhook endpoint registered — still pending as of 2026-12-18, so say so explicitly
- [ ] Notification inbox has at least one unread item
- [ ] Browser zoom 100%, no other tabs, no `.env` values visible
