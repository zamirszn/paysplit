# PaySplit

Automatic salary splitting: salary lands in a dedicated virtual account and is routed to wallets and beneficiaries by user-defined rules — with a double-entry ledger, idempotent transfers and full audit trail.

**Live:** <URL> · **API docs:** <URL>/api/docs · **Demo video:** <link> · **Tool-choice writeup:** docs/deliverables/TOOL_CHOICE_WRITEUP.md

## Architecture
<diagram + 1 paragraph; link docs/01-ARCHITECTURE.md>

## Quick start
```bash
pnpm i && cp .env.example .env.local   # fill values (see table)
docker compose up -d db && pnpm db:migrate && pnpm dev
```
### Environment variables
| Name | Purpose | Where to get it |
|---|---|---|

## Try the happy path (sandbox)
1. Register → verify email … 2. KYC with sandbox values … 3. Create salary account … 4. Add wallet/beneficiary/rules … 5. Admin pay-in … 6. See the split, receipt, statement.

## Money & ledger model  (integer minor units, basis points, double-entry, derived balances)
## Reliability  (idempotency keys, webhook dedupe, hold/settle/reverse, reconciliation, scheduler)
## Security  (authN/Z, KYC gating, PII handling, secrets, rate limits, audit log)
## Testing  (`pnpm test`, `pnpm test:int`, `pnpm test:e2e`)
## Known limitations & assumptions
## Deployment
