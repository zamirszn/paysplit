# ZeptoMail SMTP — provider notes (transactional email)

Researched **2026-12-13**. SMTP endpoint and TLS were verified by connecting to the live server; an authenticated send
was **not** performed because `SMTP_PASSWORD` was not present in `.env.local` at the time of writing.

Sources:

- ZeptoMail SMTP help: https://www.zoho.com/zeptomail/help/smtp-home.html
- Provider brief in this repo: `docs/04-PROVIDERS.md`

## 1. Connection

| Setting | Value |
|---|---|
| Server | `smtp.zeptomail.com` |
| Ports | `587` (STARTTLS) or `465` (implicit TLS/SSL) |
| Username | `emailapikey` (ZeptoMail also accepts the From address) |
| Password | The Agent's SMTP password / token (from the ZeptoMail console; store as `SMTP_PASSWORD`) |
| Sender | Must be on a verified domain. Assessment default: `noreply@talentnation.ai` (`SMTP_FROM`) — confirm with the human |
| Timeout | Use 10 s connection + 20 s socket timeouts; surface failures, never silently drop |

Live checks performed:

- DNS resolves `smtp.zeptomail.com` → `136.143.189.238`.
- `openssl s_client -starttls smtp -connect smtp.zeptomail.com:587`: TCP connect + STARTTLS handshake succeeded,
  certificate `CN=zeptomail.com` (Sectigo DV), `Verify return code: 0 (ok)`, server advertised `250 SIZE 53477376`.

We will use **587 + STARTTLS** with nodemailer (`secure: false`, `requireTLS: true`) unless the assessment mailbox
requires 465; ADR-001 pins nodemailer.

## 2. Adapter plan

`EmailProvider` port (`src/server/ports/email.ts`) with a `ZeptoMailSmtpAdapter` (`src/server/adapters/zeptomail-smtp/`)
built on nodemailer's pooled transport (pool size 3–5, `maxMessages` bounded). The core never imports nodemailer.

- All templates are code-owned (HTML + plain-text alternative) and rendered with escaped values; no user HTML.
- No PII beyond what the email needs: no BVN/NIN, no full account numbers, no tokens beyond a single-use link.
- Links use `APP_URL`; reset/verify tokens are single-use, hashed at rest, and expire.
- Dev safety: when `NODE_ENV !== "production"` and `DEV_EMAIL_SINK` is set, **all** recipients are replaced with the sink
  address; the intended recipient is never in the `To` header (optional `X-Original-Recipient` only if needed for
  debugging, off by default). This prevents accidentally emailing real people from the shared assessment domain.
- Production failure handling: sending is retried by the outbox (bounded exponential backoff); permanent SMTP 5xx is
  recorded and surfaced, never retried forever. Emails are sent after the DB transaction commits (outbox pattern) so a
  mail failure cannot roll back a ledger posting.

## 3. Templates required (FR-20–25 and supporting flows)

verify-email · welcome · password-reset · KYC result · salary received · split executed / partially completed ·
receipt (PDF attached or link) · transfer failed · insufficient funds · upcoming split · monthly summary ·
new-login alert (stretch).

Each email: plain-text + HTML, clear subject, no marketing, accessible markup (semantic headings, sufficient contrast,
meaningful link text).

## 4. Open questions / blockers

1. **`SMTP_PASSWORD` missing** — cannot send a real test email. Human must put it in `.env.local`.
2. Confirm the exact verified sender address/name on `@talentnation.ai` (default `noreply@talentnation.ai`).
3. Confirm whether the ZeptoMail agent requires the username to be `emailapikey` or the From address; both are
   documented. Default to `emailapikey`.
