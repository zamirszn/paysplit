# HePaid — provider notes

Researched **2026-12-13** from the live docs and the published OpenAPI 3.0 spec. No live API call was made yet:
`HEPAID_SECRET_KEY` was not present in `.env.local` when this file was written. Every endpoint below is quoted from the
docs, not guessed.

Sources:

- Docs index: https://hepaid-docs.tobee.dev/llms.txt
- API reference / conventions: https://hepaid-docs.tobee.dev/api-reference/introduction
- Webhooks + signature: https://hepaid-docs.tobee.dev/webhooks
- Event types + samples: https://hepaid-docs.tobee.dev/webhooks/event-types
- OpenAPI spec: https://hepaid-docs.tobee.dev/openapi/product.json
- Quickstart: https://hepaid-docs.tobee.dev/quickstart

## 1. Environments, auth, common rules

| Environment | Base URL | Notes |
|---|---|---|
| Test | `https://hepaid-be-dev-14573850302.europe-west1.run.app/v1` | Use `hp_test_…` keys. The only working environment today. |
| Production | `https://api.hepaid.com/v1` | **Not deployed yet** per docs. |
| Staging | `https://api.staging.hepaid.com/v1` | **Not deployed yet** per docs. |

- Auth: `Authorization: Bearer <secret key>` on every request. Secret keys start `hp_test_sk_`; public keys `hp_test_pk_`
  are read-only and must never be used server-side for writes.
- The key decides the mode. Test data and live data never mix.
- Every response uses the same envelope: `{ success: boolean, data: T | null, error: { code, message, details } | null }`.
  Branch on the stable `error.code`, never on `message`.
- Amounts are **integers in minor units** (kobo for NGN) everywhere — there are no decimals in the API.
- Timestamps are ISO 8601 with offset, UTC.
- Rate limit: **300 requests/minute per key**, refilled continuously; over limit → `429 rate_limited`.
- Every write (`POST`/`PUT`/`PATCH`/`DELETE`) **requires** `Idempotency-Key` (unique string ≤ 255 chars).
  - Same key + same request → stored response replayed with header `Idempotent-Replayed: true`.
  - Same key + different body/path → `422 idempotency_key_reused`.
  - Same key while first request in flight → `409 idempotency_in_progress` (retry same key after a wait).
  - Missing header → `400 idempotency_key_required`.
  - Keys are organisation+mode scoped and never expire; use one per logical operation.
- References (ours) must match `^[A-Za-z0-9_.:-]+$`, max 100 chars, unique per product+mode.
  Our deterministic key `executionId_ruleId` (UUIDs) satisfies this.

## 2. Virtual account (salary collection account)

`POST /v1/virtual-accounts` — secret key + `Idempotency-Key`.

Request body (all documented in the spec):

```json
{
  "reference": "user_<uuid>",
  "customer": { "email": "user@example.com", "name": "Ada Obi", "externalId": "<user uuid>" },
  "accountName": "ADA OBI",
  "currency": "NGN",
  "identity": { "type": "Bvn", "number": "22222222222" },
  "metadata": { "userId": "<uuid>" }
}
```

- `identity` (`{ type: "Bvn" | "Nin", number: 11 digits }`) or `identities` (one of each) is **required** by Nigerian
  gateways. HePaid passes it to the gateway and keeps only `identityType`; it does not store the number.
- Response `data` is a `VirtualAccountDto`: `id`, `reference`, `mode`, `status`, `currency`, `accountName`,
  `customer`, `accounts[]` (`bankCode`, `bankName`, `accountNumber`, `accountName`), `identityType`, `gateway`,
  `metadata`, `failureReason`, `createdAt`, `deallocatedAt`.
- `status`: `Pending` (gateway reserving) → `Active`; or `Deallocated`, `Failed`. Creation may be asynchronous, so
  provision → poll `GET /v1/virtual-accounts/{reference}` until `Active`/`Failed` (bounded retries).
- `GET /v1/virtual-accounts/{reference}` returns the account (public or secret key).
- `GET /v1/virtual-accounts?page=&pageSize=` lists accounts. `POST /v1/virtual-accounts/{reference}/deallocate` closes one.
- Possible upstream error: `422 no_gateway_available` / `422 gateway_refused` / `422 identity_required`. The spec's
  example messages include “No gateway can reserve NGN accounts in Test mode.” **Must verify against the real test key
  before depending on VA provisioning.**

## 3. Pay-in (salary credit) — sandbox limitation

A bank transfer into a virtual account becomes a transaction with `source: "VirtualAccount"`, and HePaid sends a
`virtual_account.credited` webhook whose `data` is `{ transaction, virtualAccount }`.

- Read credits with `GET /v1/virtual-accounts/{reference}/transactions?page=1&pageSize=25`.
- `TransactionDto` fields we need: `id`, `reference`, `status`, `amount`, `amountPaid`, `fee`, `currency`,
  `source`, `virtualAccountId`, `sender`, `paidAt`, `createdAt`.
- **There is no HePaid API endpoint that simulates a bank transfer into a virtual account.** The docs' documented test
  path is to pay the account from a bank simulator: for wallet funding they explicitly say to pay the Wema number
  (bank code `035`) from Monnify's Bank Simulator (`https://websim.sdk.monnify.com/`).
- Consequence: an admin "pay-in" cannot be a server-side API call. The honest options are (a) admin UI shows the
  user's reserved account and opens the simulator for a real test transfer, then the real webhook arrives; or (b) if
  the sandbox supports it, a test-only simulator. **This is a blocker to raise with the human (CLAUDE.md §6).**

## 4. Banks and name enquiry

- `GET /v1/banks` — list of `{ code, name, logoUrl }`, cached one day. Works with secret or public key.
- `GET /v1/banks/resolve?currency=NGN&bankCode=<code>&accountNumber=<10 digits>` — name enquiry, secret key only.
  Response `data`: `{ bankCode, accountNumber, accountName, bankName }`.
  The returned `accountName` must be sent back verbatim as the transfer recipient's `accountName`.

## 5. Transfers (payouts)

`POST /v1/transfers` — secret key + `Idempotency-Key`.

```json
{
  "reference": "<executionId>_<ruleId>",
  "amount": 100000,
  "currency": "NGN",
  "recipient": {
    "bankCode": "058",
    "bankName": "GTBank",
    "accountNumber": "0123456789",
    "accountName": "CHUKWU EMEKA JOHN"
  },
  "narration": "PaySplit salary split",
  "metadata": { "executionId": "...", "ruleId": "..." }
}
```

- `amount` is what the recipient receives, in kobo, min 100. HePaid's fee is taken **on top** from the organisation
  balance (or `sourceWallet`, which we do not use). `TransferDto.fee` reports it; available balance must cover
  amount + fee or we get `422 insufficient_balance`.
- Statuses: `Pending` → `Processing` → `Succeeded` | `Failed`; `Reversed` can follow `Succeeded` when the receiving
  bank returns the money.
- Failed and reversed transfers return the amount (and, on failure, the fee) to the source balance. Treat provider
  state as authoritative and post corrective ledger entries.
- `GET /v1/transfers/{reference}` returns the current transfer — the reconciler uses this. Prefer webhooks to polling.
- `GET /v1/transfers?page=&pageSize=` lists transfers (useful for daily reconciliation).
- `GET /v1/balances` returns `[{ currency, mode, available, inTransit }]` in minor units — for float reconciliation.

### Status → our normalised transfer state

| HePaid | Ours |
|---|---|
| (request not yet sent / locally held) | `held` |
| `Pending` | `submitted` |
| `Processing` | `pending` |
| `Succeeded` | `success` |
| `Failed` | `failed` |
| `Reversed` | `reversed` |
| timeout / network error / 5xx / unparseable | `uncertain` — query `GET /v1/transfers/{reference}` before any retry |
| `409 idempotency_in_progress` | retry the same key after backoff (not a new attempt outcome) |
| `409 duplicate_reference` | reconcile with `GET /v1/transfers/{reference}`; never create a second transfer |

Terminal states (`success`, `failed`, `reversed`) never regress in our state machine. A provider webhook that
contradicts a terminal state is recorded, reconciled, and corrected with a reversing ledger transaction + alert.

## 6. Webhooks

Register the endpoint in the HePaid console (Products → Webhooks), choose mode, copy the `whsec_…` signing secret
(shown once; rotating invalidates the old one immediately). Public HTTPS only — use a tunnel for local development.
Every active endpoint of the product in that mode receives every event (max 5 endpoints/product); you cannot subscribe
to a subset, so return 2xx for events you ignore. Each endpoint has its own secret.

Headers:

- `HePaid-Signature: t=<unix seconds>,v1=<hex>`
- `HePaid-Event-Id` — event `id`, stable across retries (**dedupe on this**)
- `HePaid-Event-Type` — event `type`
- `Content-Type: application/json; charset=utf-8`

Signature check:

1. Read `t` and `v1` from the header.
2. `expected = HMAC-SHA256(secret, "{t}.{raw body}")`, lowercase hex. The key is the whole secret, including `whsec_`.
3. Constant-time compare with `v1`.
4. Reject if `|now - t| > 300s`. Sign the **raw bytes**; re-serialising JSON breaks verification.

Delivery semantics: respond any `2xx` within 10 seconds; slow work after responding. Up to 8 attempts over ~10 minutes
(5s growing to ~5min). Duplicates happen and keep the same `id`; order is not guaranteed — on an out-of-order event,
fetch current state with the matching GET.

Body envelope: `{ id, type, createdAt, mode, data }`.

Event types relevant to PaySplit:

| Event | `data` | Use |
|---|---|---|
| `virtual_account.credited` | `{ transaction, virtualAccount }` | salary credit → `salary_credits` + ledger |
| `transfer.succeeded` | transfer | mark transfer success, settle ledger |
| `transfer.failed` | transfer | mark failed, reverse hold |
| `transfer.reversed` | transfer | mark reversed, corrective entries |
| `transfer_batch.completed` | batch | not used (we send individual transfers) |
| `ping` | `{ message, endpointId }` | endpoint smoke test |

Other events exist (`payment.*`, `wallet.*`, `refund.*`, `subscription.*`, batch) and must be acknowledged and ignored
safely. Sample payloads are saved under `tests/fixtures/hepaid/`.

## 7. Errors → retry classification

| HTTP / code | Class | Action |
|---|---|---|
| `400 validation_failed` | definitive | fix request; new Idempotency-Key after correcting |
| `400 idempotency_key_required` | bug | fix client |
| `401 unauthorized`, `403 secret_key_required` | definitive/config | alert; do not retry blindly |
| `404 not_found` | definitive for that reference | reconcile; don't create a duplicate |
| `409 duplicate_reference` | definitive | GET by reference and adopt existing |
| `409 idempotency_in_progress` | retryable | same key, backoff |
| `422 idempotency_key_reused` | bug | new key only for a genuinely new operation |
| `422 insufficient_balance` | definitive (until funded) | mark failed with reason; alert |
| `422 invalid_recipient` | definitive | mark failed; ask user to re-resolve beneficiary |
| `422 gateway_refused` / `no_gateway_available` | definitive for now | mark failed; surface provider reason |
| `429 rate_limited` | retryable | backoff according to docs |
| `500 internal_error`, `502 gateway_unavailable` | **uncertain** | reconcile via GET by reference before retrying; then same key |

## 8. Live verification (2026-12-16, test key)

Verified against the real test API with the secret key configured locally, through the production adapter
(`scripts/live-verify-hepaid.ts`), not hand-rolled curl alone.

| Check | Result |
|---|---|
| `GET /v1/product` | 200 — product `PaySpit`, organisation `TN Build`, mode `Test`, `keyKind: Secret` |
| `GET /v1/balances` | 200 — NGN available `11222728410` kobo, `inTransit: 0` |
| `GET /v1/banks` | 200 — **374** banks returned; query `page`/`pageSize` did not reduce the list |
| `POST /v1/virtual-accounts` | 200 — status `Active` immediately, Monnify, two accounts (Sterling `232`, Wema `035`); repeated through the production adapter with uppercase `BVN` |
| `GET /v1/virtual-accounts/{reference}` | 200 — same account; adapter maps it to `ACTIVE` with details |
| `GET /v1/banks/resolve` | `422 invalid_recipient` for the reserved account's own numbers (name enquiry does not resolve them) |
| `POST /v1/transfers` | **not yet live-verified** — needs a resolvable test recipient; resolve failed for the VA's numbers |

Findings that affect the app:

- **Gateway truncates the account name.** Creation sent `PAYSPLIT LIVECHECK`, but both returned accounts carry
  `accountName: "PAY"` while the VA-level `accountName` is intact. If the UI shows the per-account name, it can look
  broken; prefer the VA-level `accountName`, or show the bank's version only as secondary text.
- `page`/`pageSize` are ignored by `/v1/banks`; the adapter already treats the response as the full list.
- The adapter's `identity.type` sends the app enum **`BVN`/`NIN` (uppercase)**; the live API accepted `BVN` even though
  the docs example shows `Bvn`. No case mapping is needed, but keep the integration test covering the uppercase form.
- VA creation is synchronous in practice (`Active` on the first response), but the bounded-poll path stays as a guard.
- Sandbox balance is funded (~₦112.2m test money), so transfers will be testable once a valid recipient exists.

## 9. Open questions / blockers

1. **`HEPAID_WEBHOOK_SECRET` is still missing.** Register an endpoint in the HePaid console (Products → Webhooks),
   copy the `whsec_…` value, and provide a public HTTPS URL (tunnel or deployed app) for local webhook verification.
2. **No pay-in simulation API.** Need a human decision on the honest admin "pay-in" path (simulator link vs another
   sandbox mechanism). Do not fake a provider capability. Note: a HePaid transfer *to* a VA's bank number could be a
   way to create a real credit, but name enquiry rejects the reserved numbers, so it is unproven.
3. ~~Whether the test organisation has an NGN gateway account~~ **Resolved:** VA reservation succeeded live.
4. **A resolvable test recipient account** (bank code + account number) is needed to live-verify `POST /v1/transfers`,
   its fee, and the transfer webhook. Transfer fee rules for this organisation are still unknown.
