# PaySplit design notes

> **STATUS: BLOCKED — Figma MCP authenticated but the file is not accessible.**
> Last updated 2026-12-13 (Phase 2/3).

The Figma MCP is now connected. Calling `create_session` / `get_metadata` for
`lvhOGOmnrBQYJDRNdbIP9D` returns “Figma could not access the requested file” (debug UUIDs
`6a6adb04-5400-405b-a228-cde3b137108d`, `7f894ab1-9111-4d9e-9289-ef664cef484f`). The connected
Figma account does not have view access to this file.

**To unblock:** share the file with the account used by the Figma MCP (view access is enough), or
provide an accessible file URL/key, or export the frames listed below into `docs/design/frames/`.

Per `docs/design/README.md`, the UI must match the Figma file, so no visual design is invented. Backend
phases continue meanwhile.

## Previously observed
Figma's public oEmbed preview returned a 1280×603 canvas overview thumbnail showing ~7 groups of desktop
screens plus mobile variants — far too small to read colours, type, spacing, copy or states.

## Frames needed (if exporting)

`landing`, `login`, `register`, `verify-email`, `onboarding-profile`, `kyc-status`, `dashboard`, `salary-account`,
`wallets`, `wallet-detail`, `wallet-new`, `beneficiaries`, `beneficiary-new`, `rules`, `rule-builder`,
`split-history`, `split-detail`, `transactions`, `transaction-detail`, `settings`, `notifications`, `admin-users`,
`admin-user-detail`, `admin-pay-in`, plus empty/loading/error states if they are separate frames.

## What will be produced once unblocked

Screen inventory · design tokens (colour, type scale, spacing, radii, elevation) · component list mapped to shadcn/ui ·
per-screen states (loading/empty/error/success) and copy · screen → route → FR id mapping · Tailwind/theme variable
overrides in `src/app/globals.css`.

