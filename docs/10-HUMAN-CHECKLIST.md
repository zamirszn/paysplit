# 10 — Things only the human can do (Claude Code should ask for these early, in Phase 0)

☐ Copy `.env.example` → `.env.local` and paste real values (HePaid test key + SMTP password from the assessment brief; **never commit**).
☐ Create a **Dojah** sandbox account → `DOJAH_APP_ID / DOJAH_PUBLIC_KEY / DOJAH_SECRET_KEY` (and enable test/sandbox mode).
☐ Create a **Neon** project → pooled `DATABASE_URL` (+ direct `DATABASE_URL_UNPOOLED` for migrations).
☐ Create a **Vercel** account/project, link the GitHub repo, add env vars as encrypted settings.
☐ Create a **public GitHub repo**; add Actions secrets `APP_URL` and `CRON_SECRET`.
☐ Figma: either install the Figma MCP in Claude Code or export key frames (PNG) into `docs/design/frames/` (see `docs/design/README.md`).
☐ Register HePaid webhook URL (dashboard) to `https://<your-vercel-app>/api/webhooks/hepaid` once deployed; use a tunnel (cloudflared/ngrok) for local testing.
☐ Confirm the sender address on `@talentnation.ai` for SMTP.
☐ Record the 3–5 min demo video (script in `docs/deliverables/DEMO_SCRIPT.md` once generated).
☐ **Rotate** the HePaid key and SMTP password after the assessment (they were shared in a document).
