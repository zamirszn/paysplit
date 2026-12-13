# 04 — Provider Integration Guide

**Rule: discover before you code.** The kit author could not retrieve HePaid's docs, so no endpoint, header, status name or webhook shape is assumed here.
For each provider run `/provider-discovery <name>` (or do the steps manually) and write answers to `docs/provider-notes/<name>.md` BEFORE writing the adapter.
Test every call with curl/a script first and save sanitised sample responses to `tests/fixtures/<provider>/`.

## HePaid (payments) — docs: https://hepaid-docs.tobee.dev/  · key: `HEPAID_SECRET_KEY` (test key, `hp_test_sk_…`)
Questions the notes file must answer (with exact paths/names):
1. Base URL(s) for test mode; auth scheme/header; rate limits; versioning.
2. How to **create a dedicated virtual/collection account** per user; response fields (bank, account number/name, id); is it instant or async (webhook)?
3. How to **simulate a pay-in** to that virtual account in sandbox (endpoint or dashboard action). If impossible → STOP and ask the human (see CLAUDE.md §6).
4. **Bank list** + **account name resolution (name enquiry)** endpoints.
5. **Transfer/payout** API: required fields, amount unit (kobo vs naira — verify!), fees, **idempotency/reference field**, how to **fetch a transfer by reference**, final/in-flight status names.
6. **Webhooks:** event names, payload shapes, signature scheme (header, algorithm, secret source), retry policy, ordering/duplication behaviour, how to register the URL (dashboard vs API), test-mode delivery to localhost (use a tunnel such as cloudflared/ngrok for local dev).
7. Error format, timeouts, and which errors are retryable vs definitive.
Map provider statuses → our normalised transfer states in a table inside the notes file.

## Dojah (KYC) — https://dojah.io/  · keys: `DOJAH_APP_ID`, `DOJAH_PUBLIC_KEY`, `DOJAH_SECRET_KEY` (you create a sandbox account; none provided)
Answer: sandbox base URL & auth headers; NIN lookup and BVN lookup/validation endpoints and sandbox test values; whether BVN requires OTP/consent code (PRD FR-04
"verification code" step); **liveness** options (hosted widget / Web SDK / API) and what must be served over HTTPS for camera access; result delivery (webhook vs poll); mapping to our normalised statuses.
Keep NIN/BVN out of logs; store only last4 + HMAC. If the sandbox cannot do liveness end-to-end, document exactly what it can do and implement the closest real path.

## ZeptoMail SMTP (email) — values in `.env.local`
`smtp.zeptomail.com`, port 587 (STARTTLS) or 465 (SSL), user `emailapikey`, password from env, sender must be on `@talentnation.ai` (confirm exact from-address; default `noreply@talentnation.ai`).
Send via nodemailer behind `EmailProvider`. Templates (HTML + text, accessible, no PII beyond need): verify-email, welcome, password-reset, KYC result, salary received, split executed/partial, receipt per successful disbursement (PDF attached or link), failed-transfer alert, insufficient-funds, upcoming split, monthly summary, new-login alert (stretch).
Dev safety: in non-production, redirect all outbound mail to `DEV_EMAIL_SINK` if set. Don't spam real addresses; the sender domain is a shared assessment domain.

## Normalised-event contract
Adapters return normalised events; services never see raw provider payloads. Persist the raw payload in `provider_events` for audit and replay.
