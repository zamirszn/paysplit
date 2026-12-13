---
description: Audit money/ledger/idempotency correctness
---
Use the `money-auditor` agent on the current diff (or the whole repo if no diff). It must check the invariants in `CLAUDE.md §2` and `docs/03-ALLOCATION-ENGINE.md`,
try to find a way to double-pay, lose/create money, or desync balances, and propose/implement failing tests for anything found.
