# PaySplit design notes

> **STATUS: UNBLOCKED (2026-12-13).** The Figma MCP can read the duplicated file
> `9dxSwOFhMrXuIUYfnTmG1X` (“PaySplit (Copy)”). The original `lvhOGOmnrBQYJDRNdbIP9D` remains
> view-only in a team the MCP account is not in.
>
> Captured reference frames are in `docs/design/frames/`. The Figma MCP hit the Starter-plan
> tool-call limit after the initial inventory, so a few secondary frames (beneficiary list,
> receipt modal, notification panel, empty/error states) still need a capture pass once the limit
> resets or the plan is upgraded. Do not invent those screens from memory.

Source of truth:
- MCP file: https://www.figma.com/design/9dxSwOFhMrXuIUYfnTmG1X/PaySplit--Copy-?node-id=0-1
- Pages: `Web App design` (1:8), `Landing Page` (1:2), `Style Guide / Design system` (1:5),
  `Icons` (1:7), `App Design` (1:9, mobile parity reference), `Design Walkthrough` (1:10).

## 1. Product shell

Desktop-first web app, 1440 px design width. Two shells:

- **User app** — top bar (logo, primary nav, search, notifications, avatar), page title +
  breadcrumb, content on a near-white canvas. Primary nav: `Dashboard`, `Transactions`,
  `Destination` (wallets + beneficiaries), `Split Rules`.
- **Admin app** — same visual language; nav: `Overview`, `Manage Users`, `Settings`.

Marketing landing page uses the same brand but a display-scale hero and the black/white
pay-card artwork. Auth is shown both as a centered page and as a modal over a dimmed page.

## 2. Screen inventory

Frame ids are in `lvhOGOmnrBQYJDRNdbIP9D`/the copy unless stated. Duplicate frames are visual
states of the same screen.

| # | Screen | Frame(s) | Route (planned) | FR | Captured |
|---|--------|----------|-----------------|----|----------|
| 1 | Landing | 6012:24297 | `/` | — | `landing.png` |
| 2 | Login (modal) | 6016:25416 | `/login` | FR-01 | `auth-modal.png` |
| 3 | Create account (modal) | 6016:25789 | `/register` | FR-01 | `auth-register.png` |
| 4 | Verify email / reset | 6016:26064 (376h), 6026:26835 (803×638) | `/verify-email`, `/reset-password` | FR-01 | — |
| 5 | Onboarding — Profile Basics | 6096:31261 | `/onboarding` | FR-02, FR-03 | `kyc.png` |
| 6 | Onboarding — Identity Verification | 6517:12778, 6101:32131 | `/onboarding` | FR-04, FR-05 | `kyc-identity.png` |
| 7 | Onboarding — Biometrics Liveness | 6101:32605, 6101:32361, 6412:10465 | `/onboarding` | FR-04, FR-05 | `kyc-biometrics.png` |
| 8 | Dashboard | 6003:23263, 6170:43282, 6170:43778, 6517:11974, 6510:11399 | `/dashboard` | FR-21 | `dashboard.png` |
| 9 | Dashboard — setup checklist | 6113:34494, 6138:36796, 6142:38264, 6148:38951, 6156:39916, 6142:37575 | `/dashboard` | FR-02, FR-21 | — |
| 10 | Salary account / VA details | 6170:43191 (400×418), 6170:44337 (400×225) | `/dashboard` (card/modal) | FR-07, FR-08 | — |
| 11 | Destinations — Wallets | 6049:28190, 6451:13405 | `/destinations` | FR-09, FR-10 | `destinations.png` |
| 12 | Destinations — Beneficiaries | 6451:14445, 6239:54200, 6245:55273 | `/destinations?tab=beneficiaries` | FR-12, FR-13 | — |
| 13 | Create / edit wallet | 6170:44876, 6245:55671 (678×577) | `/destinations/wallets/new` | FR-09 | — |
| 14 | Wallet detail + activity | variants of 6049:28190 / 6451:13405 | `/destinations/wallets/:id` | FR-10, FR-11 | — |
| 15 | Split Rules list | 6057:29667, 6170:42046 | `/rules` | FR-14, FR-17 | `split-rules.png` |
| 16 | Create / edit split rule | 6170:42536, 6170:42779 (678×736) | `/rules/new`, `/rules/:id/edit` | FR-14, FR-16 | `rule-builder.png` |
| 17 | Rule preview side panel | 6170:43021 (454×759) | `/rules` (drawer) | FR-15, FR-16 | — |
| 18 | Transactions | 6049:27749 | `/transactions` | FR-22 | `transactions.png` |
| 19 | Transaction detail + receipt | 6170:44388, modal 6517:13016 (480×567) | `/transactions/:id` | FR-23 | `receipt.png` (blurred backdrop only) |
| 20 | Split history / detail | inside dashboard + transactions | `/splits`, `/splits/:id` | FR-20 | — |
| 21 | Profile & Settings | 6187:45479 | `/settings` | FR-25 | `profile-settings.png` |
| 22 | Analytics | 6211:49392 | `/analytics` (optional) | — | — |
| 23 | Admin login | 6640:7833 | `/admin/login` | FR-29 | `admin-login.png` |
| 24 | Admin overview | 6464:17770 | `/admin` | FR-30 | `admin-overview.png` |
| 25 | Manage users | 6464:19586, 6497:6526, 6560:14249, 6560:15035, 6560:16571, 6634:6464, 6640:8085 | `/admin/users`, `/admin/users/:id` | FR-30, FR-31, FR-32 | `admin-users.png` |
| 26 | Admin settings | 6464:20118 | `/admin/settings` | FR-33 | — |

**Missing states:** the file mainly shows populated/success states. Empty, loading, error and
partial-failure states must be composed from the same tokens/components (skeleton blocks, empty
cards with one primary action, inline error text `#e65d48`, toast/banner). Capture any dedicated
frames once the MCP quota allows; until then treat these as system-derived states, not new visuals.

## 3. Design tokens

### Colour (from Style Guide 1:5 + values used in the app frames)

| Token | Hex | Use |
|-------|-----|-----|
| Ink / Gray 900 | `#171918` | Primary text, dark buttons, hero |
| Gray 850 | `#323232` | Headings on light |
| Gray 800 | `#414141` | Strong body |
| Gray 700 | `#5f5f5f` | Body |
| Gray 600 | `#7c7c7c` | Muted text |
| Gray 500 | `#9a9a9a` | Placeholder |
| Gray 400 | `#aeaeae` | Disabled text |
| Gray 300 | `#c2c2c2` | Strong border |
| Gray 200 | `#d7d7d7` | Border |
| Gray 150 | `#e1e1e1` | Divider |
| Gray 100 | `#ebebeb` | Subtle surface |
| Gray 50 | `#f5f5f5` | Page/section surface |
| Surface | `#f9f9f9` | Card section surface |
| Border | `#e4e4e4` | Inputs, tables, cards |
| Secondary text | `#555653` | Subtitles, table headers |
| Blue 850 | `#0F324A` | Dark hero gradient start |
| Blue 800 | `#144362` | Hero gradient |
| Blue 700 | `#1F6493` | Hover/pressed primary |
| Blue 600 | `#2986C4` | Primary hover |
| **Blue 500** | **`#33A7F5`** | **Primary brand / CTA** |
| Blue 400 | `#5CB9F7` | Chart / secondary accent |
| Blue 300 | `#85CAF9` | Chart tint |
| Blue 200 | `#ADDCFB` | Tint background |
| Blue 150 | `#C2E5FC` | Tint background |
| Blue 100 | `#D6EDFD` | Info surface |
| Blue 50 | `#EBF6FE` | Info surface |
| Success | `#11b01e` (tokens: `#34C759`) | Positive amounts, success pills |
| Danger | `#e65d48` (tokens: `#FF383C`) | Negative amounts, destructive |
| Warning | `#FF9538` | Warning states |
| Wallet — green | `#0f9523` on `#e9f8ec` | Savings/Vacation category |
| Wallet — orange | `#fc4f24` on `#fff0ea` | Emergency category |
| Wallet — purple | `#8a38f5` on `#f3ebff` | Investment category |
| White | `#ffffff` | Cards, nav |
| Off-white | `#F7F7F7` / `#fbfbfb` | Page background |

Additional token families in the Style Guide: Black `#000000`, Red `#FF383C`, Green `#34C759`,
Orange `#FF9538`. Use the app-frame values above for components; the pure palette values are for
illustration/brand.

### Typography

- **UI font:** `Inter` (Regular / Medium / Semi Bold). Sizes observed: 10, 11, 12, 13, 14, 16,
  18, 22, 32 px. Body 14 px; table 12–13 px; page title 22–24 px; hero metric 32 px.
- **Accent font:** `Switzer` Medium at 12 px for small green/success labels. Use sparingly.
- **Landing display:** a light geometric sans (visually Switzer/Inter Display class). Not yet
  confirmed because the MCP quota was reached; do **not** ship a substitute display face until
  the text layer is read. Use Inter with weight 300 as a temporary stand-in in the marketing page.
- Numerals are tabular in tables and money summaries (use `font-variant-numeric: tabular-nums`).

### Spacing, radius, elevation

- Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 px (4 px base).
- Page padding: 32 px desktop; content max width 1400 px inside a 1440 px frame.
- Card radius: 12–16 px; inputs/buttons 8 px; pills 999 px; modals 16 px.
- Card border: 1 px `#e4e4e4`; shadow: very soft (`0 1px 2px rgba(0,0,0,.04)`); dark hero uses
  a blue-black gradient (`#0F324A` → `#171918`) with a white-to-transparent overlay.
- Table rows: 56–64 px tall, 1 px dividers, 16 px horizontal padding.
- Nav bar: 64 px tall, white, 1 px bottom border; active item has a 2 px blue underline.

## 4. Component inventory (map to shadcn/ui)

| Design component | shadcn/base | Notes |
|---|---|---|
| Top navigation | custom `AppShell` | brand + primary nav + search + notification + avatar; admin variant |
| Page header + breadcrumb | custom | title 22–24 px, breadcrumb `Dashboard / X` in blue/gray |
| Button | `Button` | primary blue, outline, text link, destructive, sizes 48/56 px |
| Input / select / phone input | `Input`, `Select`, custom phone | 8 px radius, `#e4e4e4` border, label above |
| Card | `Card` | white, radius 12–16, border, inner section surfaces `#f9f9f9` |
| Tabs / segmented control | `Tabs` or custom | page tabs and inline toggles (`All`/`Wallet`/`Beneficiary`, `Fix Amount`/`Percentage`) |
| Data table | `Table` | checkbox column, header 12 px gray, row actions, status pills |
| Status pill | `Badge` | success (`#11b01e` on `#e9f8ec`), pending/warning, failed/danger |
| Category chip | `Badge` outline | Savings, Emergency, Investment, Family Support, Food & Drinks, Salary |
| Wallet card | custom | category icon tile, name/category, balance, target progress, created date, view link |
| Progress bar | custom | 8 px track, dark hatched fill / percentage label |
| Onboarding stepper | custom | vertical 3-step: done (black check), current (blue), future (gray) |
| Allocation progress bar | custom | multi-segment colors per destination + remainder gray, legend |
| Cash-flow chart | Recharts (client) | grouped bars + zero line + tooltip; wallet vs beneficiary series |
| Donut | Recharts (client) | salary portion: remaining blue arc, allocated black arc |
| Modal / dialog | `Dialog` | auth, create wallet, rule builder, confirmation |
| Drawer / side panel | `Sheet` | rule preview, mobile nav |
| Toast | `sonner` | success/error/info |
| Pagination | custom | `Showing X of Y`, page chips, prev/next |
| Skeleton | `Skeleton` | table/card loading |
| Empty state | custom | icon + one sentence + primary action |
| Avatar | `Avatar` | initials fallback |
| Toggle / switch | `Switch` | notification preferences |
| File upload / camera | custom | KYC drag-drop; liveness camera frame/oval |
| Chart legend | custom | dot + label |
| Receipt / statement | print stylesheet + pdf-lib | on-screen detail matches the PDF content |

## 5. Per-screen composition notes

**Dashboard (`dashboard.png`)** — dark hero with greeting (`Good Afternoon, {first name}!`),
current date, notification card (`View` link), `Export` outline button, `+ Create Wallet`
primary. Overlapping stat cards: Salary Account Balance (masked account `****2345`, `View Account
Details`), Split Allocation (`6 Split running`, `72% of Salary`), Total in Wallets (`Active
wallets`, `4 Target wallets`), Expected Next Split Run (date + fund status). Cash-flow card with
period selector, legend, tooltip; Salary Partition donut with `See rules`; Recent Activity table
with search + `All Transactions`/`Wallets`/`Beneficiaries`; Wallets list with category colors.

**Split Rules (`split-rules.png`)** — page title + `+ Add New Rule`; blue-tinted summary card
(monthly salary baseline, total allocated, spend-account remainder, allocation progress bar with
destination legend, unallocated amount); `All Salary Rules` table with search, All/Active/Paused
filter, rule name/destination/method (`₦50,000` or `15%`)/date created/allocated this month and
row actions (pause/edit/delete).

**Rule builder (`rule-builder.png`)** — modal: rule name, priority (1–10 select), destination
type (Move to Wallet / Send to Beneficiary), wallet/beneficiary select, method toggle (Fix Amount
/ Percentage), value input, `Activate Split Rule`. Validation errors inline; activation is
KYC-gated server-side.

**Transactions (`transactions.png`)** — `Export Statement CSV`; unified table with reference,
destination (category icon), category chip, date, status pill, signed amount (blue for wallet
movement, red for external, green for income), row chevron; search + All/Wallet/Beneficiary;
pagination.

**Destinations (`destinations.png`)** — tabs `Wallets` / `Beneficiary`, `+ Create Wallet`;
three wallet cards with colored category tiles, balances, target progress, created date, view
link; All Wallet Activity table (reference, destination, category, date, status, amount,
chevron) with search and All/Money in/Money out.

**Onboarding (`kyc*.png`)** — left blue panel with document illustration, vertical stepper
(Profile Basics, Identity Verification, Biometrics Liveness) and privacy copy; right card with
`Previous` / `Skip step`, step title + description, inputs, primary action. Identity step:
Nigeria Identity (BVN+NIN) vs International ID (Passport/Driver's License), method pills, drag-drop
upload. Liveness: camera preview with circular mask, `Position your face inside the oval`,
`Take shot`.

**Profile & Settings (`profile-settings.png`)** — left column: avatar, name, tier, account ID
(copy), member since, change photo, account details (number, name, bank), wallets list, support
card. Right: Personal details (first/last/email/phone), Salary Income Source (employer, salary
amount with NGN prefix, expected payday), Notifications tabs (Push/SMS/Email) with switches,
Security (password + change).

**Admin overview/users (`admin-*.png`)** — greeting + date; four stat cards (Total Users,
Verified Users, Pending Verification, Total Salary Paid); Recent Users and Recent Salary payment
tables. Users page: stat cards, All Employee table with country, joined, KYC verification
(method), salary account masked, total paid, pay date, salary amount, Paid badge / `Pay salary`
action, pagination.

**Auth (`auth-*.png`)** — centered card/modal, logo, `Welcome back!` / `Create an account`,
email/password or first/last/email, remember 30 days, forgot password, primary Confirm, switch
link. Show inline validation and a verified-email confirmation screen.

## 6. Copy and formatting conventions

- Currency: `₦` + thousands separators, no decimals in display (`₦850,000`); store kobo as BigInt.
- Dates: `Nov 25, 2025 | 12:00PM`; greeting date `Saturday, December 25th, 2025`.
- Percent: whole numbers (`72%`, `15%`).
- Masked identifiers: `****2345`, `******6373 NGN`.
- Statuses: `Success`, `Completed`, `Active`, `Paused`, `Pending`, `Unavailable`, `Paid`.
- Empty/error copy is not in the file; use direct, specific sentences (e.g. “No transactions
  yet. Your salary splits will appear here.”) and one primary action.
- Accessibility: labelled fields, visible focus ring, 44×44 px hit targets, WCAG 2.2 AA contrast
  (`#555653` on white is the minimum secondary; do not use `#9a9a9a` for essential text).

## 7. Implementation plan

1. Add Inter via `next/font/google`; expose design tokens as CSS variables in `globals.css`
   (brand, status, surface, border, chart colours) and map them in `@theme inline`.
2. Build `AppShell` (user + admin variants), `PageHeader`, `DataTable`, `StatusPill`, `WalletCard`,
   `Money` formatter component, `EmptyState`, `SkeletonTable`, `ProgressBar`, `Stepper`.
3. Build onboarding → dashboard → destinations → rules → transactions → settings, wiring the
   existing Phase 2–6 APIs. Admin screens follow Phase 7.
4. Every screen: loading (skeleton), empty, error, success; server-side authZ; no client-side
   money math; all money rendered from integer minor units via `src/core/money`.
5. Capture the remaining frames (beneficiaries, receipt, notifications, statement, empty states)
   when the MCP quota resets; update this file and `docs/design/frames/` before building them.
