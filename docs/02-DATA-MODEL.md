# 02 — Data Model (starting point; refine via migrations)

All ids `uuid` (v7 if available). All timestamps `timestamptz` UTC. Money = `bigint` minor units + `currency char(3)`.

## Identity & access
- `users` (id, email unique citext, email_verified_at, role `user|admin`, first_name, last_name, country, phone, timezone default `Africa/Lagos`, expected_salary_day smallint 1–31 null, status, created_at)
- auth tables per Better Auth (accounts, sessions, verifications) — passwords hashed (argon2id/scrypt), never logged
- `kyc_verifications` (id, user_id, provider, region, id_type `NIN|BVN`, id_hash (HMAC), id_last4, status, identity_status, liveness_status, provider_session_id, failure_reason, updated_at) + `kyc_events` (raw normalised events, unique provider_event_id)
- `audit_logs` (id, actor_user_id, actor_role, action, entity_type, entity_id, ip, user_agent, metadata jsonb redacted, created_at) — append-only
- `rate_limits` (key, window_start, count) — Postgres-backed limiter

## Money & ledger
- `ledger_accounts` (id, type, owner_user_id null, wallet_id null, currency, created_at) — one `USER_SALARY` per user, one `USER_WALLET` per wallet, system accounts seeded
- `ledger_transactions` (id, reference unique, kind `SALARY_IN|WALLET_ALLOCATION|WALLET_TO_SALARY|TRANSFER_HOLD|TRANSFER_SETTLE|TRANSFER_REVERSE|FEE|ADJUSTMENT`, status `posted`, idempotency_key unique, execution_id null, transfer_id null, description, created_at)
- `ledger_entries` (id, transaction_id FK, account_id FK, direction `D|C`, amount_minor bigint CHECK >0, currency, created_at) — immutable, balanced per transaction (deferred constraint trigger)
- View `account_balances` (account_id, balance_minor) computed from entries (respect asset vs liability sign)
- `virtual_accounts` (id, user_id unique, provider, provider_ref, bank_name, account_number, account_name, status `pending|active|failed`)
- `salary_credits` (id, user_id, virtual_account_id, amount_minor, provider_reference unique, cycle_key, source `provider|admin_test`, confirmed_at, ledger_tx_id, admin_run_id null)

## Destinations & rules
- `wallets` (id, user_id, name, category, target_minor null, description, archived_at null)
- `beneficiaries` (id, user_id, name, category, bank_code, bank_name, account_number_enc, account_last4, account_name, narration, archived_at null)
- `split_rules` (id, user_id, name, destination_type `WALLET|BENEFICIARY`, wallet_id null, beneficiary_id null, method `FIXED|PERCENT`, fixed_minor null, percent_bps null, priority smallint 1–10, status `draft|active|paused`, deleted_at null, created_at)
  - CHECK exactly one destination set; CHECK method↔value consistency; **partial UNIQUE** on (wallet_id) and (beneficiary_id) where `deleted_at IS NULL` ⇒ one rule per destination
- `split_executions` (id, reference unique, user_id, salary_credit_id **UNIQUE**, trigger `AUTO|MANUAL|ADMIN_TEST`, status `PENDING|SUCCESSFUL|PARTIALLY_COMPLETED|FAILED|BLOCKED`, original_minor, available_minor, allocated_minor, remainder_minor, started_at, finished_at)
- `split_execution_items` (id, execution_id, rule_snapshot jsonb, destination_snapshot jsonb, priority, requested_minor, allocated_minor, status `SUCCESS|PENDING|FAILED|SKIPPED_INSUFFICIENT_FUNDS|SKIPPED_ZERO`, skip_reason, ledger_tx_id, transfer_id)
- `transfers` (id, reference unique, idempotency_key **UNIQUE**, execution_item_id, beneficiary_id, amount_minor, state, provider, provider_reference, attempts int, last_error, hold_tx_id, final_tx_id, created_at, updated_at)
- `transfer_attempts` (id, transfer_id, request_at, response_at, outcome, http_status, provider_response_redacted)

## Provider plumbing
- `provider_events` (id, provider, provider_event_id, event_type, raw_body, signature_valid, received_at, processed_at, processing_error) **UNIQUE(provider, provider_event_id)**
- `reconciliation_issues` (id, kind, entity_ref, our_state, provider_state, detected_at, resolved_at)
- `admin_runs` (id, admin_id, target_user_id, amount_minor, provider_reference, status, execution_id, created_at)

## Comms & receipts
- `notifications` (id, user_id, type, title, body, read_at, dedupe_key unique, created_at)
- `email_outbox` (id, user_id, template, to, payload jsonb (no secrets), dedupe_key unique, status `queued|sent|failed`, attempts, sent_at)
- `notification_preferences` (user_id, key, email bool, in_app bool) — mandatory security/compliance notices cannot be switched off

## Index/constraint musts
Unique: provider references, idempotency keys, one salary account per user, one execution per credit, one rule per destination.
Index: `ledger_entries(account_id, created_at)`, `transactions` filters (user, kind, status, date), `provider_events(processed_at)`.
