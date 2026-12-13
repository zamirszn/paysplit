---
description: Run the full quality gate
---
Run, in order, and report results (fix failures rather than skipping): `scripts/check-secrets.sh`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:int` (needs `docker compose up -d db`),
`pnpm openapi:check`. If a script does not exist yet, say so and create it if it belongs to the current phase. Summarise pass/fail and any flaky areas.
