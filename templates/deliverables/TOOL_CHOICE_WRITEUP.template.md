# Tool-choice writeup

| Area | Choice | Why | Alternatives considered | Trade-off / what I'd change at scale |
|---|---|---|---|---|
| Language | TypeScript (strict) | | | |
| App framework | Next.js App Router | | | |
| Database | Postgres on Neon | | | |
| ORM/migrations | Drizzle | | | |
| Auth | Better Auth | | | |
| Payments sandbox | HePaid (provided) | | Paystack | |
| KYC sandbox | Dojah (NIN/BVN + liveness) | | Smile ID, Prembly | |
| Email | ZeptoMail SMTP (provided) via nodemailer | | Resend, Brevo | |
| Scheduler | GitHub Actions tick + Vercel cron | | pg-boss, Inngest | |
| PDF | pdf-lib | | | |
| Validation | zod | | | |
| UI | Tailwind + shadcn/ui | | | |
| Testing | Vitest, fast-check, Playwright | | | |
| Hosting | Vercel + Neon + GH Actions | | Render, Railway | |
| Observability | pino (+Sentry optional) | | | |

## Architecture rationale (ports/adapters, pure core, ledger-first)
## Money correctness decisions (minor units, bps, floor rounding, derived balances)
## Reliability decisions (idempotency, holds, reconciliation)
## What I deliberately did not build, and why
