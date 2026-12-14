# PaySplit demo script (target 4:30)

Record at 1440×900 against the deployed URL (or `pnpm dev` with sandbox credentials). Keep secrets and
full BVN/NIN off screen; the app masks them by design.

| Time | Shot | Points to make |
|---|---|---|
| 0:00 | Title card + `docs/01-ARCHITECTURE.md` diagram | Salary splitting with a real double-entry ledger. Money never lives in a mutable balance column. |
| 0:15 | Landing page `/` | One-line product, brand and UI language from the Figma frames. |
| 0:30 | Register → verification email → `/onboarding` | Real ZeptoMail email, then profile (country + phone) → BVN/NIN lookup → liveness selfie → `APPROVED`. |
| 1:30 | KYC gate: open `/rules/new` on a fresh unverified account (or call the API) | The service layer returns `KYC_REQUIRED` — it is not only a UI gate. Show the 403 body. |
| 1:45 | Dashboard → create salary account → `/destinations` | HePaid reserves the dedicated account. Create a wallet with a target and two beneficiaries (name enquiry), masked account numbers. |
| 2:30 | `/rules` → new rule ×3 with priorities | 20% wallet, fixed ₦40,000 beneficiary, 10% wallet. Show the priority-ordered summary and the allocation bar. |
| 3:00 | Admin `/admin/users/:id` → test pay-in ₦600,000 | Split runs through the same planner. Point out the "Admin test credit" label and that salary-paid totals exclude it (ADR-018). |
| 3:30 | Split result + `/splits/:id` | Allocated vs remainder, each rule's requested/allocated/status, snapshot preserved. |
| 3:50 | Hard parts | (1) Replay the same webhook — no duplicate credit or split. (2) A too-small second credit — rule skipped whole, remainder kept. (3) Force a failed payout — hold released and notification sent. |
| 4:10 | `/transactions/:id` → receipt PDF → CSV statement | Amounts reconcile with ledger deltas; internal wallet moves are not counted as income. |
| 4:25 | Close: `pnpm verify`, `pnpm test:int` output, repo + known limitations | Tests: 122 unit / 120 integration. Live provider verification awaits sandbox credentials. |

## Pre-record checklist

- [ ] `pnpm verify`, `pnpm test:int`, `pnpm build`, `scripts/check-secrets.sh` green
- [ ] Fresh database or a clean demo user; admin seeded
- [ ] Provider keys in the environment (else mark those steps as "shown with port fakes")
- [ ] Notification inbox has at least one unread item
- [ ] Browser zoom 100%, no other tabs, no `.env` values visible
