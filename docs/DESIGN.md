# DukaPay – DeFi Gamification Dashboard

## Project Overview

DukaPay transforms traditional lending and borrowing into an immersive, quest-driven experience. The goal is to bridge the gap between complex Web3 financial data and a high-engagement RPG-style interface, making DeFi accessible, rewarding, and sticky.

**Related documentation:**
- [Lender Dashboard Design](../LENDERS_DASHBOARD_DESIGN.md)

---

## Key Design Contributions

### Credit Visualisation

Designed the **Reliability Score** engine, a central data visualization hub that translates on-chain creditworthiness into a dynamic circular progress metric with real-time growth indicators. Users can immediately understand their standing without needing to parse raw chain data.

### Gamified Retention

Built the **Quest Log** and **Kingdom Tier Roadmap** systems to incentivize timely loan repayments through:

- XP progression tied to on-chain repayment behavior
- Rank-based feature unlocking
- Achievement badges for milestones (first deposit, streak repayments, etc.)

### Complex Financial States

Streamlined the **Expansion Loan** interface to present critical data (repayment deadlines, USDC amounts, interest rates) within a clean, high-contrast dark mode layout. Reduced cognitive load by grouping related financial states into scannable card components.

### System Design

Developed a cohesive visual language built around:

- A calm ivory and deep teal base, with one coral accent for the next step
- Status colors that only ever carry state (see Color)
- A premium "Exalted" brand feel that signals trust and sophistication

---

## Design Principles

- Clarity over complexity: financial data should never feel overwhelming
- Progression as motivation: every interaction should feel like it moves the user forward
- Dark mode first: optimized for extended sessions and Web3 aesthetics
- Consistency: shared component language across all dashboard views

---

## Brand identity

Logo files live in `frontend/public/brand/`. Use them as-is; never redraw or add effects. Recolour only together with the app palette in `globals.css`.

### The mark

A D whose top and bottom walls are cut by one vertical currency stroke. The silhouette stays a clean D at every size, so it can't read as P or b.

| Spec | Value |
|---|---|
| Grid | 64 units, mark 50 × 50 |
| Wall weight | 11 units on stem, top, bottom and bowl |
| Bowl | Outer radius 25, counter radius 14, one shared centre |
| Cut stroke | 4 units wide, on the counter's vertical axis |
| Corners | 2-unit radius on the two stem corners only |
| Clear space | 14 units (one counter radius) on every side |
| Minimum size | 16px digital, 6mm print |

The wordmark is Sora Bold with the same slit cut into the D of "Duka". It is outlined in the SVGs, so no font is needed to display it.

### Logo system

| Tier | Version | Use |
|---|---|---|
| Primary | Flat: ink `#1B2B2A` on light, white on dark | Documents, partners, print, receipts, anything formal |
| App light | `dukapay-logo-ivory.svg`: mark and "Pay" deep teal `#234E4B`, "Duka" ink | Header, sidebar, landing on the Ivory theme |
| App dark | `dukapay-logo-deep-teal.svg`: mark and "Pay" teal `#7FB5AF`, "Duka" ivory `#F3ECE9` | Same places on the Deep Teal theme |
| Digital | Gradient, teal `#7FB5AF` to deep teal `#234E4B` (lighter teal ramp on dark) | Website, social, campaigns |

Flat is the master. The gradient is an expression, never a requirement. The logo never uses the coral accent: coral is reserved for the main action.

### Brand palette

The logo uses the app palette's 30% support teals (see Color), so there are no separate brand color tokens. Never use the logo gradient for buttons, links or text.

### Hero illustration

The landing hero is a 3D clay shop in `frontend/public/hero/` (`shop-1280.webp`, `shop-720.webp`, about 101 KB and 21 KB, transparent), rendered straight-on with Higgsfield (GPT Image 2.6) in the support teals and ivory, never coral. It is drawn with its shutter up; the shutter is CSS in `LandingHero.module.css`, placed by percentages measured off the image, and rolls up on scroll. Behind it, `wall.webp` is a greyscale plaster wall with leaf shadows, multiplied onto the theme colour.

The "How it works" diagram uses five 3D clay icons in `frontend/public/hero/` (`phone`, `store`, `home`, `piggy`, `wallet`, 128px transparent WebP, about 28 KB in total). They were rendered with Higgsfield (GPT Image 2.6, transparent background) in the support teals and ivory only, so they read on both themes. Regenerate them as one sprite sheet so lighting and style stay consistent; never add coral to them.

### Typography

- Brand and marketing headlines: Sora 700 / 600 / 500.
- Product UI: Geist, with Geist Mono for addresses and hashes. `body` uses `--font-geist-sans`.

---

## Color

Tokens live in `frontend/src/app/[locale]/globals.css`: light ("Ivory") in `:root`, dark ("Deep Teal") in `.dark`. Use the Tailwind classes (`bg-canvas`, `text-fg`, `bg-support`, `bg-primary` ...), never raw hex or Tailwind palette classes.

### 60-30-10: one accent, one job

| Share | Role | Tokens | Light | Dark |
|---|---|---|---|---|
| 60% calm | Backgrounds and surfaces | `canvas`, `surface`, `subtle` | `#F3ECE9`, `#FBF7F5`, `#ECE3DF` | `#0F1F1E`, `#16302E`, `#1B3836` |
| 30% support | Text, lines, active nav, progress, switches, chart lines, links | `fg`, `fg-muted`, `line`, `support`, `link` | `#1B2B2A`, `#55625F`, `#234E4B` | `#F3ECE9`, `#A9BDBA`, `#7FB5AF` |
| 10% accent | The main action on a screen, nothing else | `primary`, `on-primary` | `#EC6745` with `#1A1A1A` text | same |

Rules:

- **One primary action per view.** Only that button uses `bg-primary`. Secondary actions use a bordered or neutral button. Progress bars, switches, selected states, dots, avatars and charts use `support`, never `primary`.
- **Header Connect Wallet is neutral** (outlined) in the app shell, so the page's own main action stays the only coral on screen.
- **Landing hero exception.** One headline word or phrase may use `text-accent-text` (`#C4472B` light, `#F08A6E` dark), only when the hero has a single primary button. It is 4.2:1 on ivory, so it is for large headline text only.
- **Links** use `link` (the support teal), not the accent.
- **Focus ring** is deep teal on light (coral on ivory is under 3:1) and coral on dark.
- **Coral needs dark text.** White on `#EC6745` is 3.2:1 and fails AA.

### Status colors sit outside the rule

`ok`, `warning`, `danger` carry state only (paid, due soon, overdue), never decoration and never actions. `danger` is crimson `#9F1239` (dark `#FDA4AF`) so it stays clear of the coral accent; always pair it with an icon or a label. `gold` is reserved for gamification rewards (crowns, tiers). Charts use `support` and the status colors, not the accent.

### Contrast verification (WCAG 2.1, normal text AA ≥ 4.5:1)

| Pair | Ratio | Verdict |
|---|---|---|
| `fg` `#1B2B2A` on canvas `#F3ECE9` | 12.62:1 | AAA |
| `fg-muted` `#55625F` on subtle `#ECE3DF` | 5.04:1 | AA |
| `link` `#234E4B` on canvas | 7.95:1 | AAA |
| `#1A1A1A` on primary `#EC6745` | 5.46:1 | AA |
| `#1A1A1A` on primary-hover `#E4532F` | 4.62:1 | AA |
| `accent-text` `#C4472B` on canvas | 4.20:1 | Large text only |
| `danger` `#9F1239` on canvas | 6.87:1 | AA |
| `ok` `#15803D` / `warning` `#B45309` on surface | 4.71 / 4.72:1 | AA |
| Dark `fg-muted` `#A9BDBA` on subtle `#1B3836` | 6.41:1 | AA |
| Dark `link` `#7FB5AF` on surface `#16302E` | 6.10:1 | AA |
| Dark focus `#EC6745` on canvas `#0F1F1E` | 5.34:1 | Pass (3:1 needed) |
| Dark `danger` `#FDA4AF` on surface | 7.42:1 | AAA |

---

## Core UI Modules

### Reliability Score Widget
- Circular progress ring showing score out of 1000
- Real-time delta indicator (e.g. +12 this week)
- Tier label (e.g. "Exalted", "Sovereign", "Apprentice")

### Quest Log
- Active quests with progress bars
- XP reward previews
- Completion animations on repayment events

### Kingdom Tier Roadmap
- Horizontal tier progression (Apprentice → Sovereign → Exalted)
- Locked/unlocked state per tier
- Tooltip previews of unlockable features

### Expansion Loan Card
- Loan amount in USDC with large typographic treatment
- Repayment deadline with countdown
- Interest rate and health factor at a glance
- CTA buttons: Repay, Top Up Collateral

---

## Design Goals for Future Iterations

- Mobile-responsive layout for on-the-go portfolio monitoring
- Animated XP gain feedback on successful repayments
- Notification system tied to Quest Log completions
- Onboarding flow that introduces the tier system to new users
