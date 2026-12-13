# 01 — Architecture

```
 Browser ──► Next.js routes (thin, zod-validated) ──► services (src/server/services)
                                                       │        │
                                  pure core (src/core) ◄┘        └─► ledger.post()  ─► Postgres
                                  money · allocation · state machines
                                                       │
                       ports (VerificationProvider / PaymentProvider / EmailProvider)
                                                       │
                          adapters: Dojah · HePaid · ZeptoMail SMTP
 Provider webhooks ─► /api/webhooks/<provider> ─► verify signature ─► persist raw event (unique) ─► dispatch (idempotent)
 GitHub Actions (5 min) ─► /api/internal/tick ─► pick up unsplit credits · retry/reconcile transfers · reminders · outbox flush
```

## Ports (vendor-independent; normalised model)
```ts
interface VerificationProvider {
  startKyc(input: StartKycInput): Promise<KycSession>;       // NIN/BVN submit, returns session/widget token
  getStatus(sessionId: string): Promise<NormalisedKycStatus>;
  handleWebhook(raw: RawWebhook): Promise<NormalisedKycEvent[]>;
}
interface PaymentProvider {
  provisionVirtualAccount(u: UserRef): Promise<VirtualAccount>;
  listBanks(): Promise<Bank[]>;
  resolveAccount(bankCode: string, accountNumber: string): Promise<{ accountName: string }>;
  payIn(args: { virtualAccountId: string; amountMinor: bigint; reference: string }): Promise<ProviderRef>; // sandbox simulate
  transfer(args: { idempotencyKey: string; amountMinor: bigint; beneficiary: PayoutDetails; narration?: string }): Promise<TransferResult>;
  getTransfer(reference: string): Promise<NormalisedTransferStatus>;                  // used by reconciler
  handleWebhook(raw: RawWebhook): Promise<NormalisedPaymentEvent[]>;
}
interface EmailProvider { send(msg: EmailMessage): Promise<{ messageId: string }>; }
```
Normalised statuses — KYC: `pending|in_review|approved|rejected` mapped to the 7 PRD states · Transfer: `created|held|submitted|pending|success|failed|uncertain|retrying|reversed`.
Transfer state machine lives in `src/core/transfer-state.ts`; terminal states (`success`, `failed`, `reversed`) never regress.

## Split execution algorithm (service layer)
1. TX begin; lock `salary_credits` row `FOR UPDATE`; insert `split_executions` (unique on credit) — if conflict ⇒ return existing (idempotent).
2. Gate: user KYC `APPROVED`, account active; else execution = `BLOCKED` with reason, nothing posted.
3. Load active rules (priority asc, created_at asc, id asc) — snapshot them into `split_execution_items` (history survives later edits/deletes).
4. Call pure `allocate({ originalMinor, availableMinor, rules })` → ordered decisions `{ruleId, requested, allocated, status: ALLOCATE|SKIP_INSUFFICIENT|SKIP_ZERO}`.
5. For each ALLOCATE: wallet ⇒ post ledger tx immediately (SUCCESS); beneficiary ⇒ post HOLD tx, create `transfers` row `held` with idempotency key.
6. COMMIT. Then (outside the DB tx) submit each held transfer to the provider; update state from response/webhook; post settle or reverse tx accordingly.
7. Execution status derived: all ok ⇒ `SUCCESSFUL`; some ok + some skipped/failed ⇒ `PARTIALLY_COMPLETED`; none ok ⇒ `FAILED`; any transfer unresolved ⇒ `PENDING`.
Notifications are written via a transactional outbox (unique dedupe key per event) and flushed by the tick/inline.

## Reliability rules for transfers
- Submit step is a separate job record (`transfer_attempts`) so every try is recorded (PRD FR-28).
- Timeout/5xx/network error ⇒ `uncertain`; reconciler calls `getTransfer(reference)`; only if provider confirms *not found / failed* may a retry occur, with the SAME idempotency key.
- Webhook says success after we marked failed (or vice-versa) ⇒ trust provider final state, post corrective ledger entries, raise an audit/reconciliation alert.
- Daily reconciliation job compares our `transfers` & `salary_credits` to provider lists; mismatches written to `reconciliation_issues` and shown in admin.

## Frontend structure
Route groups: `(public)` landing/login/register/verify-email/reset · `(app)` dashboard, salary-account, wallets, beneficiaries, rules (builder), splits (history), transactions, notifications, settings · `admin`.
Data fetching via typed client generated from/validated against OpenAPI; TanStack Query for caching; forms with react-hook-form + zod; shadcn/ui primitives; one `formatMoney`/`formatDate` util.
