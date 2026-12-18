# REQUIREMENTS — traceability checklist

Source: `docs/source/PRD.md` §8 (read the acceptance criteria there before implementing). Tick when implemented **and tested**. Update every phase.

| ✔ | ID | Requirement | PRD priority | Phase | Test / evidence |
|---|---|---|---|---|---|
| ☑ | FR-01 | Register + verify email | Must | 2 | `tests/integration/auth.test.ts` — register wrapper, verification email → session (SMTP port fake in tests); ZeptoMail SMTP live auth send verified 2026-12-18 (`scripts/live-verify-zeptomail.ts`; `docs/provider-notes/zeptomail.md` §4) and live registration sent the verification email through live SMTP (`docs/STATUS.md`) |
| ☑ | FR-02 | Dashboard access & resumable onboarding | Must | 2 | `/dashboard` + `/onboarding` stepper resume from `GET /api/me.nextStep`; setup prompts covered by `tests/integration/activity.test.ts` (unique-prompt regression) and authenticated e2e |
| ☑ | FR-03 | Profile: country + phone | Must | 2 | `tests/unit/server/profile-phone.test.ts`, `tests/integration/auth.test.ts` — E.164 normalisation, audit-logged update |
| ☑ | FR-04 | Regional identity verification + liveness (NIN/BVN) | Must | 2 | `tests/integration/kyc-service.test.ts`, `tests/unit/server/dojah-adapter.test.ts` — real Dojah adapter behind port; sandbox live-verified 2026-12-18 (`scripts/live-verify-dojah.ts`: NIN/BVN lookup, NOT_FOUND mapping, liveness/selfie; sandbox accepts a placeholder image — `docs/provider-notes/dojah.md` §9) |
| ☑ | FR-05 | KYC status display/mapping, masked PII | Must | 2 | `tests/unit/core/kyc-status.test.ts`, `tests/integration/kyc-service.test.ts` — hash/last4 only, approved requires both steps |
| ☑ | FR-06 | Backend enforcement of KYC/eligibility | Must | 2 | `tests/integration/kyc-service.test.ts` (eligibility), `src/server/services/eligibility.ts` + `requireApproved` service gate |
| ☑ | FR-07 | Provision dedicated virtual salary account | Must | 3 | `tests/integration/salary-account.test.ts`, `tests/unit/server/hepaid-adapter.test.ts` — KYC-gated, idempotent, pending polling; UI on dashboard. HePaid test key live-verified 2026-12-16 (`scripts/live-verify-hepaid.ts`: VA create/get, live VA `Active` on Monnify — `docs/provider-notes/hepaid.md` §8) |
| ☑ | FR-08 | Expected salary day (clamp to month end; never triggers split) | Must | 3 | `tests/unit/core/schedule.test.ts`, `tests/integration/profile-salary-day.test.ts`, `GET /api/splits/next` — display only |
| ☑ | FR-09 | Create/manage wallets (+optional target) | Must | 4 | `tests/integration/destinations.test.ts` — categories, target, derived balance, archive guards; UI at `/destinations` and `/destinations/wallets/:id` |
| ☑ | FR-10 | Wallet detail + activity | Must | 4 | Detail/balance/target/linked rule backend done; activity feed in Phase 6 |
| ☑ | FR-11 | Move wallet → salary account | Should | 5 | `tests/integration/splits.test.ts` — KYC-gated, locked balance check, idempotent key, overdraw rejected |
| ☑ | FR-12 | Beneficiaries + bank/name lookup | Must | 4 | `tests/integration/destinations.test.ts`, `tests/unit/server/hepaid-adapter.test.ts` — resolve, encrypted storage, masked views, revalidation |
| ☑ | FR-13 | Beneficiary detail | Must | 4 | Detail + masked number + linked rule backend done; recent transfer history in Phase 6 |
| ☑ | FR-14 | Create split rule (one per destination) | Must | 4 | `tests/integration/destinations.test.ts` — draft creation, duplicate destination conflict, validation |
| ☑ | FR-15 | Allocation + priority semantics | Must | 1 | `tests/unit/core/allocation.test.ts`, `tests/property/allocation.property.test.ts` — worked example, ordering, skip, 1,000-run invariants |
| ☑ | FR-16 | Review & activate rule | Must | 4 | `tests/integration/destinations.test.ts` — draft creates no money; explicit activation; KYC gate |
| ☑ | FR-17 | View/manage rules (edit/pause/resume/delete) | Must | 4 | `tests/integration/destinations.test.ts` — status transitions, soft delete frees destination, reorder |
| ☑ | FR-18 | Auto split + Run Now, no duplicates | Must | 5 | `tests/integration/splits.test.ts` — auto on webhook, one execution per credit (incl. concurrent), Run Now, tick catch-up |
| ☑ | FR-19 | Insufficient funds / skip / remainder | Must | 1 | `tests/unit/core/allocation.test.ts` (skip never partial, dust stays in remainder), property tests, `tests/integration/splits.test.ts` (mixed success/skip status) |
| ☑ | FR-20 | Split history + detail | Must | 6 | `/splits` history and `/splits/:id` detail; backend + `tests/integration/activity.test.ts` |
| ☑ | FR-21 | Dashboard | Must | 6 | `/dashboard` + `GET /api/dashboard`; ledger-derived balances/activity tested in `tests/integration/activity.test.ts` |
| ☑ | FR-22 | Transaction history, filters, search | Must | 6 | `/transactions` with type/status/date/search + cursor paging; `GET /api/transactions[/:id]`; object isolation tested |
| ☑ | FR-23 | Transaction detail + receipts + statements | Must | 6 | Detail + receipt PDF button + CSV/PDF statement export; totals reconcile (`tests/integration/activity.test.ts`) |
| ☑ | FR-24 | Notification prefs + transactional emails | Must | 6 | `/notifications` inbox + setting toggles; in-transaction dedupe, mandatory notices, outbox retry tested |
| ☑ | FR-25 | Profile/salary account/settings | Must | 6 | `/settings` profile, salary account, payday, notification prefs, password change; `/onboarding` KYC flow |
| ☑ | FR-26 | Access control & data protection | Must | 2 | Session-cookie authZ, object-level access, zod validation, PII masking/redaction, Postgres rate limits, append-only audit log (`tests/integration/{auth,audit,rate-limit}.test.ts`) |
| ☑ | FR-27 | Double-entry ledger | Must | 1 | `tests/integration/ledger.test.ts` — balanced/immutable/derived balances, deferred trigger, raw-SQL bypass tests; `src/server/ledger/post.ts` single posting path |
| ☑ | FR-28 | Idempotency, retries, failure handling | Must | 5 | `tests/integration/{splits,webhook-hepaid}.test.ts` — unique credit execution, unique transfer/keys, webhook dedupe, UNCERTAIN reconciled before retry, failed/reversed holds released, terminal states |
| ☑ | FR-29 | Admin auth + access | Must | 7 | Separate `/admin` console + `/admin/login`, `requireAdmin` on every route, customer sessions get 403 (`tests/integration/admin.test.ts`), audit log. Seed via `pnpm seed:admin` |
| ☑ | FR-30 | Admin: users list/detail + overview | Must | 7 | `/admin` totals + recent activity; `/admin/users` search/paging with verification + eligibility reason; `/admin/users/:id` profile, account, wallets, beneficiaries, rules, executions, receipts, transactions |
| ☑ | FR-31 | Admin: salary txns + destination/rule inspection | Must | 7 | `/admin/salaries` platform-wide receipts with user/date/search filters; masked destination data and rule method/priority/status in user detail |
| ☑ | FR-32 | Admin: eligible-user pay-in + split review | Must (sandbox-limited) | 7 | `/api/admin/users/:id/test-credit` + admin pay-in UI: eligibility enforced, `admin_test` source, split result shown. **HePaid has no pay-in API (ADR-011/018), so no provider event is simulated** |
| ☑ | FR-33 | Admin profile/settings | Must (min. viable) | 7 | `/admin/settings` name/phone update (audit-logged) + password change via Better Auth |

## Role-brief 'qualities that matter' (graded)
☑ Amounts always add up; nothing lost/created; sensible rounding (`tests/unit/core/money*`, `tests/property/*`)  ☑ Auditable record of every movement + per-account balance (`account_balances` view + append-only ledger)  ☑ Transfers safe to retry; never pay twice; failures/delays graceful (`tests/integration/splits.test.ts`)
☑ Auto split reliable; never double-runs a cycle (`UNIQUE(salary_credit_id)` + concurrency tests)  ☑ Secure (authN/Z, secrets, PII, validation)  ☑ In-app + email notifications on key events (notifications service + outbox)  ☑ Complete UX: empty/loading/error states, accessibility (per-screen skeletons/error boundaries/empty states; automated axe audit passes for public + authenticated pages — see WCAG row below)

## Scope §6 cross-cutting
☑ Notifications ☑ Transactional email ☑ Receipts & statements ☑ Audit log ☑ Observability (structured logs + `/api/health`; error tracking optional, not wired) ☑ All UI states ☐ WCAG 2.2 AA (labels, roles and focus states present; automated axe audit for public + authenticated pages passes in Playwright; no manual screen-reader audit yet) ☑ Currency/timezone (NGN only; Africa/Lagos date keys) ☑ Rate limiting ☐ Data export & privacy (CSV/PDF statements export via `GET /api/statements`; no full account-data export/GDPR deletion) ☑ Tests (126 unit/property, 121 integration, 32 e2e) ☑ README ☑ OpenAPI
