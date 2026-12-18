# Tool-choice writeup

Every choice below is the one in the repo; trade-offs are stated plainly, including where the assessment
constraint (provided sandboxes, free hosting) determined the answer.

| Area | Choice | Why | Alternatives considered | Trade-off / what I'd change at scale |
|---|---|---|---|---|
| Language | TypeScript (strict) | One language across the pure money core, services, API and UI; `BigInt` is native; strict mode + zod remove a class of money and input bugs. | Go (money services), Python | Node is slower per-request than Go; at high payout volume I'd move the transfer worker to Go and keep the same DB invariants. |
| App framework | Next.js 16 App Router | Server components read services directly behind a session guard, so the money model has one implementation; thin route handlers keep the API explicit; one deploy for UI + API. | Remix, SvelteKit, separate SPA + API | RSC adds framework-specific mental overhead (cache components, `instant` config). A separate API would give cleaner contract boundaries for mobile later. |
| Database | Postgres (Docker locally, Neon in prod) | Correctness features carry the ledger: `bigint`, deferred constraint triggers, `SELECT … FOR UPDATE`, partial unique indexes, `jsonb` snapshots, append-only triggers. | MySQL, SQLite (embedded), DynamoDB | Single-writer scaling limits; Neon serverless pooling adds a little latency. No row-level multi-region writes. |
| ORM/migrations | Drizzle + SQL migrations | Typed schema with the SQL visible; migrations are plain SQL so triggers/checks are reviewable; avoids opaque generated queries on the money path. | Prisma, Kysely, raw `pg` | Drizzle's raw `execute` bypasses type mapping (found the timestamp-as-string bug in Phase 6). Prisma would have caught that, at the cost of less control over triggers. |
| Auth | Better Auth | Email + password with verification, sessions, reset and rate limiting out of the box; schema is plain Postgres; runs in the same process. | Auth.js/NextAuth, Clerk, custom JWT | Less mature ecosystem; adding a custom password-hash path for the admin seed required using its own `hashPassword`. Clerk would have offloaded security but adds a paid dependency and data residency questions. |
| Payments sandbox | HePaid (provided) | Assessment-provided; docs cover virtual accounts, transfers, bank lookup and webhook signatures. Behind a `PaymentProvider` port so the vendor is swappable. | Paystack, Flutterwave | **No sandbox pay-in API**, so end-to-end confirmation is a bank-simulator transfer (ADR-011) and admin testing uses an isolated `admin_test` credit (ADR-018). The test key is live-verified (2026-12-16) for product identity, balances, 374 banks and VA create/get (a live Monnify VA reserved `Active`); name enquiry rejects reserved numbers, so transfers and webhooks remain unverified pending a test recipient and console access. Paystack's test tools are richer; the port would make that a one-adapter change. |
| KYC sandbox | Dojah (BVN/NIN + liveness) | Assessment-provided; direct REST lookups avoid hosted-widget flow setup and keep the gate in our service layer. | Smile ID, Prembly, Youverify | Sandbox live-verified 2026-12-18 for NIN/BVN lookups and liveness/selfie (`scripts/live-verify-dojah.ts`). The sandbox accepts a placeholder image and always passes liveness for test identities, so real liveness quality needs production credentials and real captures. |
| Email | ZeptoMail SMTP via nodemailer | Provided credentials; standard SMTP keeps the `EmailProvider` port thin and lets a non-prod sink replace it in tests. | Resend, Brevo, Postmark | SMTP lacks webhook delivery reporting, so the outbox tracks attempts/errors locally. Resend/Postmark would give delivery events. |
| Scheduler | GitHub Actions 5-min tick + Vercel-compatible route | Free, no extra infrastructure, and the tick is an authenticated HTTP endpoint so it can be driven by any cron. | pg-boss/Graphile Worker, Inngest, Vercel cron | 5-minute granularity is coarse for payouts; correctness does not depend on the tick (webhooks do the fast path, the tick catches up), but latency for retries/reconciliation is minutes. Inngest/pg-boss would give durable, sub-minute jobs. |
| PDF | pdf-lib | Pure JS, works on serverless, deterministic output, no headless browser. | Puppeteer/HTML-to-PDF, PDFKit | Hand-laid-out PDFs take more code and ASCII-only fonts (no `₦` glyph). HTML-to-PDF would reuse UI styles at a much heavier runtime cost. |
| Validation | zod 4 | Same schemas at the route edge and in services; typed errors map to field-level responses. | Yup, Valibot, hand-rolled | Runtime bundle cost; zod v4 syntax differs from v3 guides. |
| UI | Tailwind 4 + shadcn/ui on Radix | Design tokens map straight from the Figma style guide; accessible primitives (focus, keyboard, labels) for WCAG 2.2 AA; components live in the repo so they are editable. | MUI, Chakra, custom CSS | shadcn is a starting point, not a design system — the product-specific pieces (wallet cards, allocation bar, donut) are hand-built. |
| Testing | Vitest, fast-check, Playwright | Vitest is fast and TS-native; fast-check proves allocation invariants over 1,000 random cases; integration tests run against real Postgres (triggers and locks only prove themselves there). Playwright covers public pages, route guards, authenticated journeys and an axe WCAG audit. | Jest, Mocha | Authenticated/a11y specs need a seeded customer; per-screen e2e depth is the next gap. 126 unit/property, 121 integration and 32 Playwright tests passed locally on 2026-12-17. |
| Hosting | Vercel + Neon + GitHub Actions | Free tiers, zero-ops, first-class Next.js support, Postgres with pooled connections. | Render, Railway, Fly.io | Serverless cold starts and connection limits shaped the pooling/locking design; no long-running worker process. Deployed 2026-12-18 to Vercel + Neon at https://paysplit-inky.vercel.app with GitHub Actions secrets wired for the 5-minute tick. |
| Observability | pino with redaction | Structured JSON logs, request ids in error envelopes, PII/secrets redacted at the logger. | Sentry, Axiom, Datadog | No error aggregation or alerting yet; Sentry is stubbed in `.env.example`. |
| Money core | Pure functions + `BigInt` minor units | The graded part. No I/O, no provider imports, no floats; property tests assert conservation and never-over-allocate. | Decimal.js, Dinero.js | Hand-rolled functions need more tests and review — which is why they are the most heavily tested part of the repo. |

## Architecture rationale (ports/adapters, pure core, ledger-first)

The vendor boundary is the riskiest part of a fintech build, so it sits behind three narrow ports
(`PaymentProvider`, `VerificationProvider`, `EmailProvider`). Core allocation, ledger and scheduling code
never imports a vendor SDK or HTTP client; adapters are the only place that knows HePaid/Dojah/ZeptoMail
shapes. That let the entire money path be tested against fakes and real Postgres before any credential
arrived, and makes swapping a provider a one-file change.

The ledger is the single source of truth: every movement is a balanced pair of immutable entries, balances
are derived, and one posting service is the only writer. Reads (dashboard, transactions, statements) are
projections over the ledger, so a bug in a screen cannot create or lose money. The split planner is pure and
deterministic, and the executor is a thin, transactional adapter around it.

## Money correctness decisions

- Integer minor units (`bigint`) end to end; basis points for percentages; floor rounding.
- The percentage base is the **original** credit, not the running balance, so rule order cannot change a
  percentage's meaning; rules are applied in priority → createdAt → id order.
- Whole-or-skip: a rule that cannot be fully funded is skipped with a reason, never partially paid; dust stays
  in the remainder.
- Balances are derived from entries; the DB refuses unbalanced postings, zero-entry transactions, negative
  normal-side balances and any mutation of posted entries.

## Reliability decisions

- Deterministic idempotency keys (`execution_id + rule_id`) passed to the provider; replaying a webhook or a
  submit is a no-op.
- Raw webhook persistence with `UNIQUE(provider, provider_event_id)` before processing; duplicate and
  out-of-order delivery are safe; terminal states never regress.
- Hold/settle/release/reverse around every payout; `UNCERTAIN` is resolved by querying the provider, never by
  retrying blind.
- The tick is idempotent and locks-free by design: correctness comes from unique constraints and row locks
  inside each operation, so overlapping ticks cannot double-post.

## Verification status (2026-12-18)

- **Local gate (2026-12-17):** lint, typecheck, 126 unit/property tests, 121 integration tests against real Postgres 16,
  32 Playwright specs with the seeded demo customer (19 public without credentials, including authenticated journeys
  and an axe WCAG audit), production build, OpenAPI check and the secret scan all pass.
- **HePaid:** the test key is live-verified (2026-12-16) for `/v1/product`, balances, 374 banks and VA create/get (a
  live Monnify VA reserved `Active`). Transfers and webhook delivery are not live-verified yet: name enquiry rejects
  reserved account numbers, and console access (for the `whsec_` webhook secret) is pending an invite to the
  assessment organisation.
- **Dojah:** sandbox lookups (NIN/BVN, not-found mapping) and liveness/selfie verification live-verified on 2026-12-18
  via `scripts/live-verify-dojah.ts`; sandbox liveness accepts a placeholder image and always passes test identities,
  so real liveness quality needs production credentials (`docs/provider-notes/dojah.md` §9).
- **ZeptoMail:** SMTP configured and live-verified on 2026-12-18 — auth + STARTTLS on port 587 and one live send
  through the adapter (`scripts/live-verify-zeptomail.ts`; `docs/provider-notes/zeptomail.md` §4). Live registration on
  the deployment sent its verification email through live SMTP (`docs/STATUS.md`).
- **Deployment:** live at https://paysplit-inky.vercel.app on Vercel + Neon (`round-dust-26177912`, branch
  `production`); `GET /api/health` returns ok, the admin account is seeded, GitHub Actions tick secrets are set and a
  manual `tick.yml` dispatch succeeded. Still not configured: `HEPAID_WEBHOOK_SECRET` (console invite pending) and a
  resolvable HePaid transfer recipient.

## What I deliberately did not build, and why

- **Provider pay-in simulation.** HePaid has no such API; faking it would have meant a runtime mock, which the
  brief forbids. The admin path is explicitly labelled test activity instead.
- **A second ledger or organisation-level expense ledger.** Provider fees are recorded on the transfer but not
  posted to the user ledger, because posting them would overdraw `PROVIDER_FLOAT` on a fully allocated salary
  (ADR-016). An org-level ledger is the right home and is out of MVP scope.
- **Database role separation** (runtime INSERT/SELECT-only role) — designed in ADR-012, scheduled as hardening.
- **Account closure, multi-currency, SMS/push notifications, analytics** — outside the MVP cut line; the
  notification model already separates channels and preferences so push/SMS can be added without schema churn.
- **A separate backend service.** For this scope, one Next.js deployment with clean service boundaries was
  the honest trade-off; the ports make extraction to a worker service later cheap.
