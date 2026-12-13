# Design source (Figma)

**MCP-accessible copy (use this one):**
https://www.figma.com/design/9dxSwOFhMrXuIUYfnTmG1X/PaySplit--Copy-?node-id=0-1

Original (view-only, owned by a team the MCP account is not in — MCP cannot read it):
https://www.figma.com/design/lvhOGOmnrBQYJDRNdbIP9D/PaySplit?node-id=1-8

Key pages in the file: `Web App design` (1:8), `Landing Page` (1:2),
`Style Guide / Design system` (1:5), `Icons` (1:7), `App Design` (1:9, mobile parity),
`Design Walkthrough` (1:10).

Build the **web** app to match; mobile frames are reference for responsive parity.

## How Claude Code gets the designs
1. **Figma MCP** — connected and working against the copy (`9dxSwOFhMrXuIUYfnTmG1X`). Use
   `create_session` → `get_metadata` / `get_screenshot` / `get_design_context`.
   The account is on Figma **Starter**, which has a monthly MCP tool-call cap; if calls start
   returning a rate-limit paywall, use the captured frames below and retry after the cap resets.
2. **Captured frames:** `docs/design/frames/` contains PNGs of the first inventory pass
   (dashboard, KYC steps, rules, transactions, destinations, settings, admin, auth, landing).
3. If neither is available, **stop and ask** — do not invent a visual design.

Root cause of the original block (recorded for future sessions): the MCP account
`mubaraklawal52@gmail.com` is not a member of the team that owns the original file. Duplicating
the file into an accessible team fixes it. See `DESIGN-NOTES.md`.

## First task (Phase 0) — DONE
`docs/design/DESIGN-NOTES.md` contains the screen inventory, design tokens (colours, type scale,
spacing, radii), component list, per-screen notes, states and a screen → route → FR mapping.
Remaining before Phase 6 UI is complete: capture secondary frames (beneficiary list, receipt
modal, notification panel, statements, empty/error states) when the MCP quota resets.
