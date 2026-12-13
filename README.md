# PaySplit — Claude Code Kit

Everything Claude Code needs to build the PaySplit Full Stack assessment end to end: specs, architecture decisions, ledger/allocation design, provider discovery guide,
phased build plan, security + testing checklists, deliverable templates, slash commands, audit subagents and safety scripts.

## Use it (5 steps)
1. Unzip, `cd paysplit-claude-kit`, `git init` (Claude Code will do this too).
2. `cp .env.example .env.local` and paste your **real** HePaid key and SMTP password (from the assessment brief). `.env.local` is git-ignored and denied to Claude's Read tool. Add Dojah + Neon values when you have them (see `docs/10-HUMAN-CHECKLIST.md`).
3. Give Claude Code the designs: install the Figma MCP **or** export frames into `docs/design/frames/` (`docs/design/README.md`).
4. Run `claude` in this folder and paste the prompt from `KICKOFF_PROMPT.md`.
5. Drive with `/status`, `/phase <n>`, `/verify`, `/money-audit`, `/security-audit`, `/deliverables`.

## Map
| Path | What |
|---|---|
| `CLAUDE.md` | Master rules Claude Code loads automatically |
| `docs/00-BUILD-BRIEF.md` | Goals, grading focus, MVP cut line |
| `docs/DECISIONS.md` | Pre-made ADRs (stack, money, ledger, pay-cycle semantics, scheduler, KYC) |
| `docs/01…08` | Architecture, data model, allocation spec, providers, API outline, build plan, security, testing |
| `docs/09-DELIVERABLES.md`, `templates/deliverables/` | Repo/README, deployment, demo script, tool-choice writeup |
| `docs/REQUIREMENTS.md` | FR-01…FR-33 traceability checklist |
| `docs/source/` | PRD, Project Scope, Role brief as markdown (secrets redacted) |
| `.claude/` | settings, slash commands, `money-auditor` and `security-auditor` agents |
| `scripts/check-secrets.sh` | Secret scanner for pre-commit/CI |
| `templates/github-workflows/` | CI + 5-minute scheduler tick |

## Security note
The assessment brief contained live-looking sandbox credentials in plain text. They are **not** included in this kit. Treat them as exposed: use them only in `.env.local`/Vercel encrypted env, and rotate them when done.
