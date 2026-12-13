# Demo script (target 4:30)

0:00 Problem + one-line product (15s) · show architecture slide/diagram (15s)
0:30 Register → email verify (real ZeptoMail email) → profile → KYC (Dojah sandbox, NIN/BVN + liveness) → status APPROVED (60s)
1:30 Show KYC gate: unverified account cannot activate rule / API returns KYC_REQUIRED (15s)
1:45 Salary account provisioned (HePaid) → create wallet (target) + 2 beneficiaries (name lookup) → rules with priorities, review step (60s)
2:45 Admin pay-in 600,000 → webhook arrives → automatic split → breakdown: allocated, remainder 190,000 (45s)
3:30 Hard parts: replay the same webhook (no duplicate) · second pay-in too small → "Skipped — Insufficient funds" partial · force a failed/uncertain transfer → reconcile + notification (45s)
4:15 Transaction detail → receipt PDF → CSV statement; show ledger balances reconcile (15s)
4:30 Close: tests/CI badge, live URL, repo.
