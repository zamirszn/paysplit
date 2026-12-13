# REQUIREMENTS — traceability checklist

Source: `docs/source/PRD.md` §8 (read the acceptance criteria there before implementing). Tick when implemented **and tested**. Update every phase.

| ✔ | ID | Requirement | PRD priority | Phase | Test / evidence |
|---|---|---|---|---|---|
| ☑ | FR-01 | Register + verify email | Must | 2 | `tests/integration/auth.test.ts` — register wrapper, verification email → session (fake SMTP in test; live SMTP pending creds) |
| ☐ | FR-02 | Dashboard access & resumable onboarding | Must | 2 | API ready (`GET /api/me` returns `nextStep`); dashboard UI pending Figma |
| ☑ | FR-03 | Profile: country + phone | Must | 2 | `tests/unit/server/profile-phone.test.ts`, `tests/integration/auth.test.ts` — E.164 normalisation, audit-logged update |
| ☑ | FR-04 | Regional identity verification + liveness (NIN/BVN) | Must | 2 | `tests/integration/kyc-service.test.ts`, `tests/unit/server/dojah-adapter.test.ts` — real Dojah adapter behind port; live sandbox pending keys |
| ☑ | FR-05 | KYC status display/mapping, masked PII | Must | 2 | `tests/unit/core/kyc-status.test.ts`, `tests/integration/kyc-service.test.ts` — hash/last4 only, approved requires both steps |
| ☑ | FR-06 | Backend enforcement of KYC/eligibility | Must | 2 | `tests/integration/kyc-service.test.ts` (eligibility), `src/server/services/eligibility.ts` + `requireApproved` service gate |
| ☑ | FR-07 | Provision dedicated virtual salary account | Must | 3 | `tests/integration/salary-account.test.ts`, `tests/unit/server/hepaid-adapter.test.ts` — KYC-gated, idempotent, pending polling; UI pending design. Live sandbox pending key |
| ☑ | FR-08 | Expected salary day (clamp to month end; never triggers split) | Must | 3 | `tests/unit/core/schedule.test.ts`, `tests/integration/profile-salary-day.test.ts`, `GET /api/splits/next` — display only |
| ☑ | FR-09 | Create/manage wallets (+optional target) | Must | 4 | `tests/integration/destinations.test.ts` — categories, target, derived balance, archive guards; UI pending design |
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
| ☐ | FR-20 | Split history + detail | Must | 6 | Backend + `tests/integration/activity.test.ts`; history/detail UI still to build |
| ☐ | FR-21 | Dashboard | Must | 6 | `GET /api/dashboard`, `tests/integration/activity.test.ts` (balances/activity derived from ledger); dashboard UI pending |
| ☐ | FR-22 | Transaction history, filters, search | Must | 6 | `GET /api/transactions[/:id]`, `tests/integration/activity.test.ts` (filters, search, cursor paging, object isolation); UI pending |
| ☐ | FR-23 | Transaction detail + receipts + statements | Must | 6 | Receipt PDF + CSV/PDF statements, `tests/integration/activity.test.ts` (reconciliation, empty period); UI pending |
| ☐ | FR-24 | Notification prefs + transactional emails | Must | 6 | In-app inbox, prefs, outbox + monthly summaries, `tests/integration/activity.test.ts` (dedupe, mandatory, retry); UI pending |
| ☐ | FR-25 | Profile/salary account/settings | Must | 6 | APIs ready (profile, salary account, notification prefs); settings UI pending |
| ☑ | FR-26 | Access control & data protection | Must | 2 | Session-cookie authZ, object-level access, zod validation, PII masking/redaction, Postgres rate limits, append-only audit log (`tests/integration/{auth,audit,rate-limit}.test.ts`) |
| ☑ | FR-27 | Double-entry ledger | Must | 1 | `tests/integration/ledger.test.ts` — balanced/immutable/derived balances, deferred trigger, raw-SQL bypass tests; `src/server/ledger/post.ts` single posting path |
| ☑ | FR-28 | Idempotency, retries, failure handling | Must | 5 | `tests/integration/{splits,webhook-hepaid}.test.ts` — unique credit execution, unique transfer/keys, webhook dedupe, UNCERTAIN reconciled before retry, failed/reversed holds released, terminal states |
| ☐ | FR-29 | Admin auth + access | Must | 7 | |
| ☐ | FR-30 | Admin: users list/detail + overview | Must | 7 | |
| ☐ | FR-31 | Admin: salary txns + destination/rule inspection | Must | 7 | |
| ☐ | FR-32 | Admin: eligible-user pay-in + split review | Must | 7 | |
| ☐ | FR-33 | Admin profile/settings | Must (min. viable) | 7 | |

## Role-brief 'qualities that matter' (graded)
☐ Amounts always add up; nothing lost/created; sensible rounding  ☐ Auditable record of every movement + per-account balance  ☐ Transfers safe to retry; never pay twice; failures/delays graceful
☐ Auto split reliable; never double-runs a cycle  ☐ Secure (authN/Z, secrets, PII, validation)  ☐ In-app + email notifications on key events  ☐ Complete UX: empty/loading/error states, accessibility

## Scope §6 cross-cutting
☐ Notifications ☐ Transactional email ☐ Receipts & statements ☑ Audit log ☐ Observability (structured logs, health check, error tracking optional) ☐ All UI states ☐ WCAG 2.2 AA ☐ Currency/timezone ☑ Rate limiting ☐ Data export & privacy ☐ Tests ☐ README ☐ OpenAPI
