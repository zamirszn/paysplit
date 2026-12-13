# 09 — Deliverables (all four are required)

1. **Public repo + README** — template: `templates/deliverables/README.template.md`. Must contain: what it is, architecture diagram, setup (env vars table w/o values), run/test commands,
   how to exercise the happy path against sandboxes, the money & ledger model summary, idempotency/reconciliation approach, security notes, known limitations, deployment notes.
2. **Live deployment on a free host** — Vercel (app) + Neon (db) + GitHub Actions (tick). Verify: health endpoint OK, register/verify email works from the live URL, webhook URL registered with HePaid,
   cron tick runs (check Actions log), seeded admin exists, no test-only flags on.
3. **Demo video 3–5 min** — script template: `templates/deliverables/DEMO_SCRIPT.template.md` (Claude Code fills in real URLs/values). Show the *hard parts*: duplicate webhook, retry safety, insufficient-funds partial split, ledger view, KYC gate.
4. **Tool-choice writeup** — `docs/deliverables/TOOL_CHOICE_WRITEUP.md` from `templates/deliverables/TOOL_CHOICE_WRITEUP.template.md`. For every tool/sandbox/platform/language/framework: what, why, alternatives considered, trade-off. Graded on reasoning.

## Pre-submission gate (`/deliverables` runs this)
☐ CI green on main ☐ `scripts/check-secrets.sh` clean and `git log -p` has no secrets ☐ all MVP rows in REQUIREMENTS.md ticked or listed as known limitation ☐ OpenAPI matches routes ☐ README commands verified from a clean clone ☐
☐ live URL walkthrough done end to end ☐ writeup complete ☐ demo recorded ☐ `.env.example` current ☐ STATUS.md final.
