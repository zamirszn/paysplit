# Dojah — provider notes (Nigeria KYC)

Researched **2026-12-13** from live docs. No live call was made yet: sandbox keys were not present in `.env.local` at
the time of writing. Endpoints and shapes below are quoted from the docs, not guessed.

Sources:

- Docs index: https://docs.dojah.io/llms.txt
- Introduction / base URLs: https://docs.dojah.io/api-reference/get-started/introduction
- Authentication: https://docs.dojah.io/api-reference/get-started/authentication
- Environments: https://docs.dojah.io/api-reference/get-started/environments
- Sandbox test data: https://docs.dojah.io/api-reference/get-started/sandbox-test-data
- Lookup NIN: https://docs.dojah.io/api-reference/individual-verification/nigeria/lookup-nin
- Lookup BVN: https://docs.dojah.io/api-reference/individual-verification/nigeria/lookup-bvn
- BVN/NIN + selfie: https://docs.dojah.io/api-reference/individual-verification/nigeria/bvn-nin-selfie
- Liveness: https://docs.dojah.io/api-reference/face-auth/liveness-check
- Webhooks + signatures: https://docs.dojah.io/api-reference/core-concepts/webhooks-signatures
- Verification statuses: https://docs.dojah.io/api-reference/core-concepts/verification-statuses

## 1. Environments and auth

| Environment | Base URL | Data | Billing |
|---|---|---|---|
| Sandbox | `https://sandbox.dojah.io` | Mock / deterministic | Free |
| Production | `https://api.dojah.io` | Live | Pay-per-call from wallet; `402` when low |

Every request:

```http
Authorization: <secret key>        # RAW — no "Bearer" prefix; a Bearer prefix causes 401
AppId: <app id>
Content-Type: application/json     # for POST
```

Public key is client-side only (widget); secret key server-side only. Both are per-app under Developers → Configuration.

## 2. Identity lookups (Nigeria)

### NIN — `GET /api/v1/kyc/nin?nin=<11 digits>`

Returns `entity` with the holder's record (names, gender, date of birth, phone, base64 photo). Sandbox NIN:
`70123456789`. Errors: `400`, `401`, `402`, `404` (no record), `424` (upstream unavailable, retry), `429`.

### BVN — `GET /api/v1/kyc/bvn/full?bvn=<11 digits>`

Returns `entity` with names, gender, date of birth, phone numbers, base64 image. The response masks the BVN
(e.g. `2*****234567`). Sandbox BVN: `22222222222`.

> Docs note: BVN Basic/Advance are no longer sold to **new direct API integrations**; `GET /kyc/bvn/full` is still
> documented, and BVN Validate is available. Verify which tier the sandbox app actually permits before coding the full
> flow; fall back to `GET /api/v1/kyc/bvn/validate` only if the docs confirm its query shape.

### No OTP/consent code required for the lookup endpoints above.

PRD FR-04 says “where the configured provider process requires a verification code.” Dojah's NIN/BVN lookup and
selfie-verify endpoints do not require an OTP, so the code step is correctly skipped for this provider. The sandbox OTP
(`1234`) applies only to Dojah's messaging endpoints, which we do not use for KYC.

## 3. Liveness + face match (the path we will implement)

Two server-side calls, both with a Base64 selfie captured in the browser:

### Liveness — `POST /api/v1/ml/liveness`

```json
{ "image": "<base64 JPEG, no data: prefix>" }
```

Response (trimmed): `entity.liveness = { liveness_check: boolean, liveness_probability: number }`,
plus `entity.face` (`face_detected`, `multiface_detected`, quality). Approve liveness only when
`face_detected === true && multiface_detected === false && liveness_check === true`.

### Selfie vs ID photo — `POST /api/v1/kyc/bvn/verify` or `POST /api/v1/kyc/nin/verify`

```json
{ "bvn": "22222222222", "selfie_image": "<base64 JPEG>", "threshold": 90 }
```

- For NIN: key is `"nin"`; optional `first_name` / `last_name` also accepted.
- `threshold` is 50–100, default **90**; `selfie_verification.match === true` only when confidence ≥ threshold.
- Response returns the identity record plus `selfie_verification: { confidence_value, match }`.

**Decision:** use direct REST API calls (not the EasyOnboard widget) because it needs no dashboard flow
configuration, no `widget_id`, and no public HTTPS tunnel for local development. The browser captures the selfie with
`getUserMedia` (localhost is a secure context; production uses HTTPS), sends it to our server route, and only the
server talks to Dojah. This is a real Dojah integration, not a mock.

Approval rule (service layer): identity record found **and** liveness passed **and** `match === true` **and**
`confidence_value >= 90` → `APPROVED`. Anything else is mapped per §5.

## 4. Test values (sandbox only)

| Check | Sandbox value |
|---|---|
| NIN | `70123456789` |
| BVN | `22222222222` |
| OTP | `1234` |
| NUBAN name enquiry | account `3046507407`, bank code `011` |

Sandbox calls never charge the wallet. Sandbox results are mock data and must never drive a live trust decision.

## 5. Status mapping

Dojah's own lifecycle: `Ongoing`, `Pending`, `Completed`, `Failed`, `Abandoned`. `Completed` means **finished, not
passed** — inspect each step/result before approving.

Our normalised statuses (ADR-007):

| Situation | Our status |
|---|---|
| Nothing started | `NOT_STARTED` |
| Identifier submitted / selfie in progress | `IN_PROGRESS` |
| Dojah/async review pending `Pending` / `Ongoing` | `PENDING_REVIEW` |
| Identity found, but selfie/liveness did not pass and the user can retry | `ACTION_REQUIRED` |
| Identity found + liveness passed + match ≥ threshold | `APPROVED` |
| Dojah `Failed`, or repeated mismatch after retries | `REJECTED` |
| Previously approved, provider says re-verification needed | `REVERIFICATION_REQUIRED` |
| User left the flow (`Abandoned`) | `ACTION_REQUIRED` |

Provider errors: `404` → identity not found → `ACTION_REQUIRED` with a clear message (re-enter identifier);
`424`/`429` → retryable → keep `IN_PROGRESS` and surface “try again”; `402` → operational alert (wallet funding),
do not blame the user.

## 6. Webhooks (only if we move to hosted flows)

- Subscribe: `POST /api/v1/webhook/subscribe` with `{ "webhook": "https://…/api/webhooks/dojah", "service": "kyc_widget" }`
  (secret key + AppId). Services documented: `kyc_widget`, `address`, `sms`, `AML Monitoring`.
- Delivery headers: `x-dojah-signature` = HMAC-SHA256 hex of the **raw body** keyed with the subscription **webhook
  secret** (`DOJAH_WEBHOOK_SECRET`), and `x-dojah-signature-v2` = SHA256 of the secret alone. Verify
  `x-dojah-signature` in constant time over raw bytes.
- IP allowlist alternative: `135.119.89.106`.
- Payload is top-level (no `entity` wrapper), includes `reference_id`, `verification_status`, `status`, per-step
  `data`, and expiring file URLs.
- Because we use the direct REST path, KYC outcomes are synchronous; no webhook is required for MVP. The route can
  still be implemented for completeness with raw-body verification.

## 7. PII handling

- Send BVN/NIN only over TLS to Dojah from the server. Never log them, never put them in URLs that are logged
  (prefer POST verify; for GET lookups ensure access logs redact query strings), never store them raw.
- Store only: `identifierType` (`BVN`/`NIN`), masked last 4, keyed HMAC-SHA256 hash for dedupe, Dojah reference id,
  and normalised status/reason.
- Dojah returns base64 face images and expiring URLs; do not persist either. Compare server-side and discard.
- HePaid virtual account provisioning needs the raw identifier; pass it through in the same request flow from the
  user's in-memory submission and never persist it (see `docs/DECISIONS.md` ADR-007 for the encrypted-at-rest
  exception if a later flow requires storage).

## 8. Open questions / blockers

1. ~~**Sandbox keys missing**~~ **Resolved 2026-12-18**: `DOJAH_APP_ID`, `DOJAH_PUBLIC_KEY`, `DOJAH_SECRET_KEY` are set
   in `.env.local`; `DOJAH_WEBHOOK_SECRET` is still empty (not needed: we use the synchronous direct REST path, §6).
2. ~~Confirm the sandbox app permits BVN full lookup vs only BVN Validate, and whether liveness/selfie-verify is
   enabled for it.~~ **Resolved 2026-12-18**: the sandbox app permits `GET /api/v1/kyc/nin`,
   `GET /api/v1/kyc/bvn/full`, `POST /api/v1/ml/liveness` and `POST /api/v1/kyc/{bvn,nin}/verify`.
3. `DOJAH_BASE_URL` is `https://sandbox.dojah.io`; production would be `https://api.dojah.io`.

## 9. Live sandbox verification (2026-12-18)

Run through the production adapter (`scripts/live-verify-dojah.ts`), environment `https://sandbox.dojah.io`:

| Call | Input | Result |
|---|---|---|
| `lookupIdentity` NIN | `70123456789` | `FOUND` |
| `lookupIdentity` BVN | `22222222222` | `FOUND` |
| `lookupIdentity` NIN | `70000000000` (unknown) | `NOT_FOUND` (404 mapped) |
| `checkLiveness` NIN | `70123456789` + 1x1 placeholder JPEG | `PASSED`, confidence 99.90 |
| `checkLiveness` BVN | `22222222222` + 1x1 placeholder JPEG | `PASSED`, confidence 99.81 |

**Sandbox caveat:** the sandbox accepts a 1x1 placeholder image and always returns a passing liveness/face match for
the test identities. That is sandbox mock behaviour — the adapter still requires `liveness_check && face_detected &&
!multiface_detected` and `match && confidence >= threshold`, so a real failure still maps to `FAILED`. Do not treat
sandbox `PASSED` as evidence of real liveness quality; that needs production credentials.

Auth confirmed: raw secret key in `Authorization` (no `Bearer`) + `AppId` header.
