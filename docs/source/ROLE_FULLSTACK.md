**Full Stack Engineer**

**Build PaySplit end to end — web, backend, and integrations**

Read alongside the PaySplit Project Scope. Version 0.1 (Draft).

# 1. Project description

PaySplit is a fintech app that automatically routes a user's incoming salary into multiple destinations — savings and transfers to other people — based on rules the user defines, executed automatically every pay cycle.

**Example. **A user earns 600,000 monthly and sets rules: 10% to one destination, 100,000 to their mother, 50,000 to their brother, and save 200,000. Each pay cycle PaySplit splits the income and sends each amount to the right place automatically, keeping a clear record of every movement.

**Your mandate. **Build the complete PaySplit product end to end — the web app, the backend, and the integrations — and deliver it working and deployed. You own both the frontend and the backend, and you integrate them.

- **Verification (KYC). **Nigerian candidates integrate Nigerian KYC (NIN/BVN + a liveness check). Candidates elsewhere use a global identity-verification provider of their choice with a liveness check.

- **Payments. **Use any payment sandbox you choose, in test mode. No real money moves.

- **Real integrations. **Authentication, KYC and payments must be wired to real provider sandboxes you sign up for — not mocked.

- **Free tools only. **You should be able to build and run everything without any paid subscription, using your own sandbox accounts.

**Important. **We give you goals, not step-by-step instructions. How you design, structure and secure the system is up to you, and is part of what we are looking at. Choose your own stack.

# 2. Supporting materials provided

| **Material** | **What it is / how to use it** |
| --- | --- |
| **Project Scope** | [https://docs.google.com/document/u/5/d/1q6TDxvXVgaL7TXoS0pa1--2LTcRIdUVRk9yKwuHOMUs/copy](https://docs.google.com/document/u/5/d/1q6TDxvXVgaL7TXoS0pa1--2LTcRIdUVRk9yKwuHOMUs/copy) |
| **Product Requirement Document** | [https://docs.google.com/document/d/1UsvaidInrOr8-MqEGXFQdBpvZoyL9EnBXORd4yPBlQM/copy](https://docs.google.com/document/d/1UsvaidInrOr8-MqEGXFQdBpvZoyL9EnBXORd4yPBlQM/copy) |
| **Figma designs (web + mobile)** | [https://www.figma.com/design/lvhOGOmnrBQYJDRNdbIP9D/PaySplit?node-id=1-8&t=cN3gkEO1ZQnKDdL3-1](https://www.figma.com/design/lvhOGOmnrBQYJDRNdbIP9D/PaySplit?node-id=1-8&t=cN3gkEO1ZQnKDdL3-1) The intended product experience. Build the web app to match; mobile designs are for reference and parity. |
| **HePaid Paysplit(for payment gateway)      ** | **Documentation: **[**https://hepaid-docs.tobee.dev/**](https://hepaid-docs.tobee.dev/)** Credentials: [REDACTED - see .env.local: HEPAID_SECRET_KEY]** |
| **SMTP Credentials** | 1. Server name: smtp.zeptomail.com 2. ⁠Port & Authentication: 465 (SSL), 587 (TLS) 3. ⁠Domain / Sender Address: @talentnation.ai 4. ⁠Username: emailapikey 5. ⁠Password: [REDACTED - see .env.local: SMTP_PASSWORD] |
| **Other free-sandbox suggestions** | A short list of free KYC, payment and hosting sandboxes by region - [Dojah](https://dojah.io/) , [Paystack](https://paystack.com/) , [Verce](https://vercel.com/). You are free to choose others. |

Hint: secretes must not be exposed but stored securedly.

# 3. What is expected

Build a working PaySplit that a real user could sign up for and use. At minimum it should do the following well:

## Core product

- Users can sign up, sign in, and manage their account securely.

- Users complete KYC before they can send money; unverified users can set things up but cannot disburse.

- Each user gets a dedicated collection account (a virtual/dedicated account via a payment sandbox); salary is received into it, and a pay-in (simulated in sandbox) triggers the split. Do not debit a user's external bank account — fund the split from the collection account.

- Users can create a savings wallet, add beneficiaries, and define split rules by fixed amount and/or percentage.

- The split runs automatically on a pay cycle, and can also be triggered manually; money is sent to beneficiaries and moved to savings.

- Users can see balances, upcoming and past splits, and per-transaction detail, and can get receipts/statements.

- The web app matches the provided Figma, with a dashboard, the split-rule builder, history and settings.

## Qualities that matter

- Money is handled accurately — amounts always add up, nothing is lost or created, and rounding is handled sensibly.

- The system keeps a reliable, auditable record of every movement and of each account's balance.

- Transfers are safe to retry and must never pay a beneficiary twice; failures and provider delays are handled gracefully.

- The automatic split runs reliably and never double-runs for the same pay cycle.

- The app is secure: proper authentication and authorization, careful handling of secrets and personal data, and validated inputs.

- Users are kept informed — in-app and email notifications on key events such as a completed split or a failed transfer.

- The experience is complete: sensible empty, loading and error states, and reasonable accessibility.

## Deliverables

- A code repository with a clear README (setup, how to run, and an overview of your approach).

- A working deployment (a live URL) on a free host.

- A short demo video (3–5 minutes) walking through the product.

- **A tool-choice writeup: **the tools, sandboxes, platforms, languages and frameworks you used, and why you chose each. This is required.

**Timebox. **You have one week (5–7 days). We would rather see a smaller, correct, well-built slice than a large, broken one — prioritize accordingly.

Talent Nation · ConfidentialPage
