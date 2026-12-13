# 05 — API Contract (starting outline → becomes `openapi/openapi.yaml`)

The OpenAPI file is the single source of truth (Scope §8). Generate it from zod schemas (e.g. `@asteasolutions/zod-to-openapi`) or hand-write and
validate in CI; serve docs at `/api/docs`. Conventions: JSON; money as **string minor units** + `currency`; cursor pagination `?cursor=&limit=`;
errors `{ error: { code, message, fieldErrors? , requestId } }`; every mutating endpoint that moves money accepts an `Idempotency-Key` header.

## Auth & account
`POST /api/auth/*` (Better Auth: sign-up, sign-in, sign-out, verify-email, forgot/reset password) · `GET/PATCH /api/me` · `PUT /api/me/profile` (country, phone) ·
`PUT /api/me/salary-day` · `GET/PUT /api/me/notification-preferences` · `GET /api/me/export` (data export)

## KYC
`GET /api/kyc` (status + next step) · `POST /api/kyc/identity` {idType: NIN|BVN, idNumber} · `POST /api/kyc/identity/confirm` {code} (if provider needs it) · `POST /api/kyc/liveness/session` · `GET /api/kyc/status`

## Salary account
`POST /api/salary-account` (provision; KYC-gated, idempotent) · `GET /api/salary-account` (details + derived balance)

## Wallets / beneficiaries
`GET/POST /api/wallets` · `GET/PATCH/DELETE /api/wallets/:id` · `POST /api/wallets/:id/move-to-salary` {amountMinor} (Idempotency-Key)
`GET /api/banks` · `POST /api/beneficiaries/resolve` {bankCode, accountNumber} · `GET/POST /api/beneficiaries` · `GET/PATCH/DELETE /api/beneficiaries/:id`

## Rules & splits
`GET/POST /api/rules` · `GET/PATCH/DELETE /api/rules/:id` · `POST /api/rules/:id/activate|pause|resume` · `PUT /api/rules/reorder`
`GET /api/splits/preview` (what Run Now would do) · `POST /api/splits/run-now` (Idempotency-Key) · `GET /api/splits` · `GET /api/splits/:id` · `GET /api/splits/next` (expected salary/split dates)

## Money views
`GET /api/dashboard` · `GET /api/transactions?type&status&walletId&beneficiaryId&from&to&q&cursor` · `GET /api/transactions/:id` · `GET /api/transactions/:id/receipt.pdf`
`GET /api/statements?from&to&format=csv|pdf`

## Notifications
`GET /api/notifications` · `POST /api/notifications/:id/read` · `POST /api/notifications/read-all`

## Webhooks / internal
`POST /api/webhooks/hepaid` · `POST /api/webhooks/dojah` (signature verified, raw body preserved) · `POST /api/internal/tick` (bearer `CRON_SECRET`) · `GET /api/health` (db + provider reachability, no secrets)

## Admin (`role=admin`)
`POST /api/admin/auth/*` · `GET /api/admin/overview` · `GET /api/admin/users?q&kyc` · `GET /api/admin/users/:id` (+ wallets, beneficiaries masked, rules, executions)
`GET /api/admin/salary-transactions` · `POST /api/admin/payins` {userId, amountMinor} · `GET /api/admin/runs` · `GET /api/admin/runs/:id` · `PATCH /api/admin/me`

## Authorization matrix (test it)
Anonymous: auth + health only · User: only own resources (404 not 403 for others' ids) · Admin: admin routes + read-only user data · KYC-unapproved user: 403 `KYC_REQUIRED` on activate/run/move/transfer/receive-split.
