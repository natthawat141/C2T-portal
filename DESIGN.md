# ChinThai Exclusive Member Portal — Design System Standard (`DESIGN.md`)

> Authoritative design tokens, surface rules, matte mineral action controls, editorial typography, and Web Chat architecture for `/portal`. Every screen and component must conform to this document so UI remains cohesive across desktop, tablet, and mobile.

---

## 1. Visual Direction & Color System

The portal balances **architectural quiet luxury** (porcelain paper grounds, fine hairlines, restrained Prussian blue ink) with crisp mobile-first executive legibility.

[Shared tokens](src/shared/ui/tokens.ts) supply the Tamagui controls and the CSS variables installed by `src/main.tsx`. The shared button has a 48 px minimum height (44 px compact), with a 16 px label and 24 px line height. Pass a unitless line-height ratio on web and a numeric height on native.

| Role                | Token                     | Hex       | Usage                                                                       |
| :------------------ | :------------------------ | :-------- | :-------------------------------------------------------------------------- |
| Canvas              | `--surface-canvas`        | `#F7F9FB` | Application shell background                                                |
| Elevated Card       | `--surface-card`          | `#FFFFFF` | Cards, inbox pane, drawers, sheets                                          |
| Subtle Surface      | `--surface-subtle`        | `#F2F5F9` | Inset panels, thread pills, secondary chips                                 |
| Primary Ink         | `--ink-primary`           | `#111C2E` | Headings, executive names, primary body                                     |
| Secondary Ink       | `--ink-secondary`         | `#526174` | Subtitles, timestamps, field help                                           |
| Muted Ink           | `--ink-muted`             | `#687689` | Captions, read receipts, placeholders                                       |
| Primary Action Fill | `--action-primary-bg`     | `#1B2E4B` | **Matte Mineral Prussian Blue** for primary CTAs, active nav, unread badges |
| Primary Hover Fill  | `--action-primary-hover`  | `#243D63` | Primary action hover                                                        |
| Primary Active Fill | `--action-primary-active` | `#14233A` | Tactile press detent                                                        |
| Primary Border      | `--action-primary-border` | `#162640` | Crisp outer edge (`1px`)                                                    |
| Brand Accent        | `--brand-accent`          | `#1D3A63` | Active tab rings, focus indicators, editorial accents                       |
| Brand Accent Soft   | `--brand-accent-soft`     | `#EEF3F9` | Selected thread wash, soft badge tint                                       |
| Hairline Border     | `--border-hairline`       | `#E2E8F0` | Cards, pane dividers, message bubbles                                       |
| Control Border      | `--border-control`        | `#D5DDE7` | Inputs, outline buttons, search bars                                        |
| Control Surface     | `--control-surface`       | `#F8FAFC` | Input, select, textarea, and verification code surfaces                     |
| Control Edge        | `--control-edge`          | `#8291A6` | Form control baseline and hover border                                      |
| Control Focus       | `--control-focus`         | `#36577D` | Focus outline for buttons and forms                                         |

---

## 2. Typography

- **Editorial Brand & Language Voice:** `Cormorant Editorial` (for `ENG` / `TH` / `中文` codes, monogram marks, and ceremonial headers) paired with `Noto Serif Thai Editorial` when Thai serif accents appear.
- **UI & Executive Readability:** `Inter` + `Noto Sans Thai` + `Noto Sans SC` (tabular numerals, generous Thai tone-mark leading `>= 1.55`, zero overlapping vowel/diacritic clipping).
- **Scale & Weight:**
  - Page Titles (`20px–26px`, `font-semibold`, tight `-0.015em` tracking)
  - Section Headings (`16px–18px`, `font-semibold`)
  - Body & Chat Bubbles (`14px–15px`, `leading-[1.6]`)
  - Micro Labels / Timestamps (`11px–12px`, `tabular-nums`)

---

## 3. Matte Mineral Action Controls (`.cuw-btn-primary`, `.cuw-btn-outline`, `.cuw-btn-link`)

- **Primary surface** uses solid Prussian blue, a single dark edge, and 6 px corners. Hover and press change the fill.
- **Welcome action** places the arrow in a trailing column with a fine divider. The arrow moves 2 px on hover when motion is enabled.
- **Outline buttons** use a white surface and a fine blue-gray edge. Text actions underline on hover and keyboard focus.
- **Keyboard focus** uses a 2 px Prussian outline with an offset around the control.

---

## 4. Luxury Editorial Language Switcher (`LuxuryLanguageSwitcher`)

Modeled after the brand's editorial landing navigation:

- **Trigger:** Bare, borderless circular Globe icon button (`size-9 rounded-full`, zero boxed outline, zero text code or chevron) with subtle Prussian hover tint.
- **Desktop (`>= 768px`):** Anchored `Popover` (`w-[264px]`, hairline border, refined drop shadow).
- **Mobile (`< 768px`):** Bottom `Drawer` with comfortable touch rows (`min-h-12`).
- **Selection Motion:** Active & hovered language items reveal a center-out expanding hairline underline (`.cuw-lang-choice-text::after`, `scaleX(0) -> scaleX(1)`, `360ms`) in Prussian ink (`#1B2E4B`).

---

## 5. Onboarding Shell & Form Controls

- **Single-Row Navbar (`AdaptivePortalLayout`):** The C2T bar pairs a compact language switcher with a distinct “Finish later” button on all four steps. At 640–767 px Back sits on the left and C2T is centred. Narrower step screens omit the logo to keep the full Back label. At 768 px and above Back moves into the step row. Confirmation names the step to resume and makes sign-out explicit. Cancelling keeps the current form open. The local development build may also show the QA navigator. No center pill clusters, green checkmarks, or redundant second hero strip.
- **Ambient Workspace & Utility Row:** Atmospheric Sino-Thai watercolor horizon wash behind a rounded porcelain workspace card (`rounded-[16px]`), paired above with a sculpted pill/circle Back button (`ChevronLeft`) and quiet Prussian underline editorial step rail (`01`–`04`).
- **Form surfaces** share a cool porcelain fill, 6 px corners, and a defined baseline. Active fields turn white and gain a single 2 px focus edge. Invalid fields use the danger border and fill. Full-size text fields use 16 px input text on mobile.
- **Live Member Preview Card:** Top member badge backed by gentle architectural arrival silk wash (`sino-thai-welcome-arrival.png`) cleanly anchored inside the desktop right rail.

---

- **Single-choice menus** use [ChoiceSelect](src/components/ui/select.tsx) for labelled options. Use the compact filter variant to refine lists and the field variant inside forms. The selected row keeps its checkmark as focus moves. Menu rows are at least 48 px high and wrap long labels. On narrow screens the background dims while the menu is open. Respect reduced motion when opening, closing and changing the filtered list.

## 6. Member Shell, Programme & Messages

- **Navigation** keeps Home, Schedule, Community, Chats and Me at the top on desktop and at the bottom below 1024 px. On small screens, only Home carries the brand bar, alerts and language control. A focused chat hides the bottom navigation.
- **Home** leads with the next appointment, preparation and member services.
- **Programme and Community** use the same three-part Konsta segmented control. The selected label is bold on a sliding white background. Hide icons when space is tight and keep every label visible. Agenda, Events and Learning cover planning and preparation. Feed, Members and My group cover social tasks. Chats remains a primary destination and opens directly from a member or team. On phones the new post editor occupies the full screen. Group standings show the top three scores with the winner in the middle when names fit and ranks are distinct. For ties and longer names, use the ranked list. Below 768 px, score history, teammates and extra services open in a bottom sheet. Members can drag down or use the close button. Closing restores focus to the trigger.
- **Me** starts with the profile cover. Language, notification settings, visibility and help are direct actions. The student card shows the name and issued ID, with the cohort and registration order explained outside the card when expanded.
- **Messages** fill the width directly beneath the desktop navbar, with separate scroll areas for the Inbox and message history. Below 1024 px the focused room occupies the full available screen. The room header and composer frame the scrollable history. Text uses 16 px with generous line spacing and a wide bubble. The composer includes file upload and the ChinThai Essentials sticker picker.

The two three-way menus use the same visual treatment and selection cue. This applies [W3C guidance on consistent navigation for older users](https://www.w3.org/WAI/older-users/developing/) to the portal. The choice of three destinations is a product decision. We target [44 × 44 CSS pixels for primary touch controls](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html) and [reflow at 320 CSS pixels](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).

For a moderated walkthrough, ask members to locate the next session, retrieve its files, accept a friend request, share a photo only with friends and find the score difference before opening team chat. Record the first tap, wrong turns, completion without hints and whether the chosen audience is understood. Browser tests cannot establish how actual members perform these tasks.

---

## 7. Explicit Anti-Patterns (Prohibited)

1. **No glossy/plastic gradients or specular glare sweeps:** Never use vertical lighter-to-darker glossy button gradients, white top inset bevel highlights (`inset 0 1px 0 rgba(255,255,255,0.2+)`), or diagonal specular shine animations on controls.
2. **No default black fills (`#000` / `#09090b`) on primary buttons** and **no default neon HTML blue (`#2563EB`) focus/hover states**.
3. **No unrequested decorative eyebrows/kickers** above headings (`<badge>WELCOME</badge>` above `สวัสดีครับ`) — begin directly with the real heading and factual metadata.
4. **No default-UI centered floating card traps** — use generous split architectural panels on desktop and full-width padded mobile surfaces.
