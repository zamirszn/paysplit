# 00 — Build Brief

## Product in one paragraph
PaySplit gives each verified user a dedicated virtual collection account. When salary lands (confirmed via provider webhook),
PaySplit runs the user's active split rules in priority order — fixed amount or percentage — moving money to internal Wallets
(ledger-only) and external Beneficiaries (real sandbox transfers), leaves the remainder in the salary account, and records every movement
in a double-entry ledger. Users see balances, upcoming/past splits, transaction detail, receipts and statements. Admins can trigger test pay-ins.

Worked example: salary 600,000 → 10% (60,000) to one destination, 100,000 to mother, 50,000 to brother, 200,000 to savings → 190,000 remains in salary account.

## What is graded (from the Role brief + Scope §5, §13)
Correctness of money logic · double-entry ledger · idempotency/retries/webhooks · reconciliation · scheduler without double-runs ·
security (authN/Z, PII, secrets, validation, audit) · real sandbox integrations behind provider-agnostic ports · UX fidelity to Figma incl. all UI states ·
notifications + email · receipts/statements · tests · docs (README, OpenAPI) · the tool-choice writeup and trade-off reasoning.

## Region
Build for **Nigeria** (NGN, kobo, Africa/Lagos, BVN-or-NIN + liveness via Dojah). Expose a region router and an `InternationalVerificationAdapter`
stub that returns a clear "not supported at launch" status — do not build a second KYC integration.

## MVP cut line (must be excellent) vs stretch
**MVP (Phase 0–8):**
auth + email verify + password reset · profile/country/phone · BVN/NIN + liveness via Dojah · KYC status + backend gating ·
virtual account via HePaid · salary pay-in webhook → salary credit · wallets (+ optional target) · beneficiaries (bank list + account name lookup) ·
split rules (fixed/percent, priority, one-per-destination, draft/active/paused) · auto split on confirmed salary + Run Now ·
insufficient-funds skip + remainder · transfers with idempotency/reconciliation · Wallet→salary movement (ledger-internal) ·
dashboard · history w/ filters+detail · receipts (PDF) · statements (CSV/PDF) · in-app + email notifications · settings ·
minimal admin (user list, eligible-user pay-in, run inspection) · audit log · rate limiting · health check · OpenAPI · tests · deploy.

**Stretch (only if MVP is green):** MFA, Sentry, new-login alerts, monthly summary email polish, data export, push/SMS, admin password reset UI polish.
**Out of scope (PRD §6.2):** linking external bank accounts, manual wallet funding, direct external wallet withdrawals, non-monthly schedules, auto-moving remainder.

## Cut order if time runs short (drop from the bottom)
1. Stretch items → 2. Admin polish (keep pay-in + user list) → 3. PDF statement (keep CSV) → 4. Wallet target progress UI → keep everything else.
**Never cut:** ledger, idempotency, KYC gating, webhook handling, allocation tests, secrets hygiene, README, writeup.

## Interpretation decisions already made
See `docs/DECISIONS.md` (pay-cycle semantics, salary identification, scheduler hosting, etc.).
