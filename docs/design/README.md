# Design source (Figma)

Figma file: https://www.figma.com/design/lvhOGOmnrBQYJDRNdbIP9D/PaySplit?node-id=1-8&t=cN3gkEO1ZQnKDdL3-1
Build the **web** app to match; mobile frames are reference for responsive parity.

## How Claude Code gets the designs (pick one)
1. **Figma MCP** (best): human runs the install command from Figma's current docs (e.g. `claude mcp add --transport http figma https://mcp.figma.com/mcp`, then authenticate), then Claude Code can read frames/tokens/variables directly.
2. **Exported frames:** human exports each key screen as PNG into `docs/design/frames/<screen>.png` (dashboard, onboarding/KYC, wallets, beneficiaries, rule builder, split history, transactions, settings, admin). Claude Code views the images.
3. If neither is available, **stop and ask** — do not invent a visual design.

## First task (Phase 0)
Write `docs/design/DESIGN-NOTES.md`: screen inventory, design tokens (colours, type scale, spacing, radii), component list, states shown, copy for empty/error states,
and a mapping screen → route → FR ids. Configure Tailwind theme + shadcn tokens from it.
