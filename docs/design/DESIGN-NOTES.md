# PaySplit design notes

> **STATUS: BLOCKED — design source not yet available to Claude Code.**
> Last updated 2026-12-13 (Phase 0).

Per `docs/design/README.md`, the UI must match the Figma file. Neither access path is available yet:

1. **Figma MCP** — not registered in this Claude Code session.
2. **Exported frames** — `docs/design/frames/` only contains `.gitkeep`.

What *was* retrievable: Figma's public oEmbed preview
(`api-cdn.figma.com/resize/images/…&width=1280&height=1280`) returns a 1280×603 canvas overview thumbnail showing that
the file contains ~7 groups of desktop screens plus mobile variants. The frames are far too small to read colours,
type, spacing, copy or component states. No design decisions will be inferred from the thumbnail.

## Unblocking options

- **Preferred:** install the Figma MCP and authenticate, then re-run `/phase 0` step 5. The command from Figma's
  current docs is added by the human, e.g.
  `claude mcp add --transport http figma https://mcp.figma.com/mcp`.
- **Alternative:** export each key screen as PNG (2× if possible) into `docs/design/frames/` with these names:
  `landing`, `login`, `register`, `verify-email`, `onboarding-profile`, `kyc-status`, `dashboard`, `salary-account`,
  `wallets`, `wallet-detail`, `wallet-new`, `beneficiaries`, `beneficiary-new`, `rules`, `rule-builder`,
  `split-history`, `split-detail`, `transactions`, `transaction-detail`, `settings`, `notifications`, `admin-users`,
  `admin-user-detail`, `admin-pay-in`, plus empty/loading/error states if they are separate frames.

## What will be produced once unblocked

Screen inventory · design tokens (colour, type scale, spacing, radii, elevation) · component list mapped to shadcn/ui ·
per-screen states (loading/empty/error/success) and copy · screen → route → FR id mapping · Tailwind/theme variable
overrides in `src/app/globals.css`.

**No visual design has been invented.** Until then, only headless/structural UI work (routes, data, accessibility
primitives) proceeds, using neutral shadcn defaults that will be re-themed from the Figma tokens.
