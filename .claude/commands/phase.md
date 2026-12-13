---
description: Plan and execute a build phase (usage /phase <number>)
argument-hint: <phase number 0-8>
---
Execute **phase $ARGUMENTS** from `docs/06-BUILD-PLAN.md`.
1. Read the docs listed for that phase, `CLAUDE.md` rules, `docs/DECISIONS.md`, and the relevant PRD sections in `docs/source/PRD.md`.
2. Before coding, write a short plan: files to create/change, DB migrations, endpoints (update `openapi/openapi.yaml`), tests to write, UI states needed. Flag any blocker needing the human.
3. Implement with tests alongside. Money/ledger/idempotency paths need unit + integration tests.
4. Run `/verify`. For phases 1,3,5,6 also run the `money-auditor` agent; for 2,7,8 the `security-auditor` agent. Fix findings.
5. Tick `docs/REQUIREMENTS.md`, update `docs/STATUS.md`, commit (conventional message). Stop and summarise.
