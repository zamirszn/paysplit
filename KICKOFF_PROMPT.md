# Paste this as your first message in Claude Code (run `claude` inside this folder)

```
You are the Full Stack Engineer for the PaySplit assessment. Start by reading CLAUDE.md, docs/00-BUILD-BRIEF.md, docs/DECISIONS.md and docs/STATUS.md,
then skim docs/source/PRD.md. Then run Phase 0 from docs/06-BUILD-PLAN.md:

1. `git init`, install hooks (scripts/install-hooks.sh), scaffold the Next.js + TypeScript + Tailwind + shadcn/ui + Drizzle + Vitest project IN THIS FOLDER
   without deleting existing files; add package scripts: dev, build, lint, typecheck, test, test:int, test:e2e, db:migrate, openapi:check.
2. Move templates/github-workflows/*.yml to .github/workflows/.
3. Bring up local Postgres (docker compose up -d db).
4. Run provider discovery for hepaid, dojah and zeptomail (docs/04-PROVIDERS.md). My secrets are in .env.local (you can't read it — use env vars at runtime). Ask me for anything missing (docs/10-HUMAN-CHECKLIST.md).
5. Review the Figma per docs/design/README.md and write docs/design/DESIGN-NOTES.md.
6. Commit, update docs/STATUS.md, and tell me what you need from me before Phase 1.

Then continue phase by phase using /phase <n>, pausing only for blockers listed in CLAUDE.md §6. Correct and complete beats broad and broken.
```
