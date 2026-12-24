# ALSO Brand Identity & UI Design Standard

**Status:** CANONICAL DESIGN STANDARD  
**Applies to:** ALSO Engineers public website, ALSO Project Assistant, and every future page, feature, component, document, and user-facing product surface maintained in this repository.  
**Priority:** Mandatory for all contributors, including human developers and AI coding agents.

## 1. Brand direction

ALSO must present one coherent identity across every product and theme:

**Professional, confident, sophisticated, and understated.**

The visual language is clean, structured, engineering-led, and restrained. It must communicate technical competence and reliability without looking decorative, noisy, futuristic for its own sake, or visually inconsistent.

The approved palette combines:
- **Blue** as the primary brand and interaction colour.
- **White and cool greys** for the light theme's surfaces and structure.
- **Charcoal and slate** for the dark theme's surfaces and structure.
- **Champagne gold** as a refined secondary accent, used sparingly at approximately five percent of the visual emphasis.

The five-percent figure is a design-balance guideline, not a requirement to calculate the exact pixel area of every screen. Blue remains the dominant brand accent. Champagne gold must never compete with blue.

### Mandatory visual proportion guide

Every new screen and every visual refinement must follow this explicit brand-colour allocation:

| Colour role | Target proportion | Implementation rule |
|---|---:|---|
| Neutral foundation | **80%** | White/cool-grey in light mode; charcoal/slate in dark mode. This is the dominant visual field: page backgrounds, cards, panels, and content surfaces. |
| ALSO blue | **15%** | Brand and interaction emphasis: primary actions, links, active navigation, selected states, and restrained blue-tinted details. Do not turn large areas into saturated blue. |
| Champagne gold | **Up to 5%** | Small decorative details only: fine separators, tiny indicators, or occasional icon accents. Five percent is a ceiling, not a target that must be filled. |

These proportions describe the **overall visual balance and emphasis**, not a literal pixel-by-pixel measurement. Neutral surfaces must remain visually dominant. The 15% blue allocation is a guide across brand and interactive emphasis, not permission to use blue as a large background. Gold must never displace neutral space or become a primary control colour.

Functional status colours (success, warning, error, and information) are semantic exceptions: use them only when their meaning is needed, keep them restrained, and do not treat them as additional brand accents. Never recolour status indicators gold merely to satisfy the brand palette.

Apply this same proportion guide to **both light and dark themes**. Only the neutral surface values change between themes; the brand balance and restraint remain consistent. If a screen feels busy, reduce accent coverage and restore neutral space rather than adding more colours.

## 2. Canonical colour tokens

The following values establish the initial shared implementation palette. Use these tokens rather than introducing unrelated one-off colours. If a future change is needed, update this document first and propagate the approved change consistently.

### Shared brand accents

| Token | Value | Use |
|---|---|---|
| Brand blue | `#176B9A` | Primary brand colour, links, active navigation, primary controls |
| Deep blue | `#0C496F` | Strong emphasis, hover/pressed states where contrast permits |
| Champagne gold | `#C6A76A` | Restrained decorative accent only |

### Light theme

| Token | Value | Use |
|---|---|---|
| Background | `#F7F8F7` | Main page background |
| Surface | `#FFFFFF` | Cards, panels, menus, input surfaces |
| Subtle surface | `#EAF1F5` | Quiet section contrast and selected neutral surfaces |
| Primary text | `#172B3A` | Headings and body text |
| Secondary text | `#61717D` | Supporting text and metadata |
| Border | `#DCE3E7` | Dividers, outlines, card boundaries |

### Dark theme

| Token | Value | Use |
|---|---|---|
| Background | `#111820` | Main page background |
| Surface | `#1A242D` | Cards, panels, menus, input surfaces |
| Elevated surface | `#202E38` | Raised panels and restrained section contrast |
| Primary text | `#E7EDF2` | Headings and body text |
| Secondary text | `#A8B6C1` | Supporting text and metadata |
| Border | `#30434F` | Dividers, outlines, card boundaries |
| Muted blue | `#78AFCB` | Dark-theme links, focus and interactive emphasis |

The dark theme uses the same brand identity, not a separate visual brand. Champagne gold remains the same champagne-gold tone in both themes.

## 3. Champagne-gold usage rules

Gold is a **small decorative accent**, not a primary interface colour.

Approved uses:
- Thin separator lines or short edge details.
- Small status or notification indicators when meaning is appropriate.
- Tiny icon details or restrained icon highlights.
- Fine borders, subtle markers, and selected micro-details.
- Occasional small decorative emphasis that does not carry essential meaning.

Do not use gold for:
- Paragraphs, long-form text, or large headings.
- Primary buttons or large interactive surfaces.
- Large background panels, page backgrounds, or broad gradients.
- Large icons, extensive borders, or repeated decoration that makes gold dominant.
- Essential status communication on its own; always pair colour with text, shape, or another accessible cue.

If a screen feels gold-dominant, reduce gold usage. The intended balance is blue-led, with gold appearing as a refined detail.

## 4. Light and dark theme requirements

Both themes are first-class supported modes.

- The theme switcher must remain available and functional wherever the application provides theme switching.
- Never remove, hide permanently, or break one theme while refining the other.
- A user's explicit theme choice must persist according to the existing application preference mechanism.
- System preference may be used as the initial default where supported, but it must not override a saved user choice.
- Switching themes must not change page structure, content, navigation, component behaviour, or feature availability.
- Both themes must receive equivalent design and quality assurance.
- Use semantic design tokens or CSS variables so colours can be changed centrally.
- Avoid hard-coded theme-specific colours inside individual components when a shared token exists.
- Theme-specific logo variants may be used only when they preserve the official logo artwork and proportions exactly.

## 5. Layout, typography, and component language

- Preserve a clear hierarchy, generous but efficient spacing, consistent alignment, and predictable navigation.
- Use restrained typography with strong readability. Headings should be clear, not oversized for decoration.
- Prefer clean surfaces, subtle borders, controlled shadows, and purposeful contrast.
- Use blue consistently for primary actions, links, active states, and meaningful interaction feedback.
- Keep component geometry, spacing, radii, and interaction states consistent across pages.
- Avoid unnecessary gradients, glow effects, neon colours, visual clutter, and decorative animation.
- Responsive layouts must preserve the same visual hierarchy and usability on desktop, tablet, and mobile.

### 5.1 Text sizes by role (ALSO Project Assistant)

The benchmark is the project chat message (owner, 2026-12-25: "the benchmark is the text height in regular chat"). Every role keeps the chat's proportions (message, sender name, time) and was raised one small step for tablet legibility. The values live in `assets/css/also-type-scale.css` as `--fs-read`, `--fs-meta` and `--fs-label`; page styles use those variables. Change a size there, never in a single page.

| Role | Size | Use for |
|---|---|---|
| Reading text (`--fs-read`) | 13 px, line height 1.5 | Chat messages, descriptions, help notes, empty states ("No comments yet"), comment text, notices, toasts, "No scale on this page" |
| Names and controls (`--fs-meta`) | 12 px | Sender and author names, list item titles, small buttons, tabs, field labels, chips, file name and revision lines |
| Labels and badges (`--fs-label`) | 11 px, the floor | Timestamps, badges, counters, uppercase section labels, dense table headers |

Rules:

- No visible text below 11 px. Larger sizes (headings, buttons at 12 px or more, the 15–16 px text boxes on tablets and phones) stay as they are.
- Anything a person has to read to understand or decide is reading text, even when it sits in a small panel. Small sizes are only for short labels, badges and dense data tables.
- `p.tiny` paragraphs are help notes and use the reading size.
- References: Apple Human Interface Guidelines, Typography (iOS and iPadOS default 17 pt, minimum 11 pt; Caption 2 is 11 pt at the default setting); Material Design 3 type scale (Body small 12, Label small 11, Body medium 14); WCAG 2.2 SC 1.4.4 Resize Text (text must still work at 200 % zoom; WCAG sets no minimum size). ALSO sits between the Material body sizes because the app is a dense engineering tool used mostly on tablets.
- `tests/type-scale-browser.test.mjs` checks these sizes in a real browser at tablet, phone and desktop widths.

## 6. Accessibility and engineering quality

Visual identity never overrides usability.

- Meet WCAG 2.2 AA contrast requirements for text and essential interface controls wherever applicable.
- Do not rely on colour alone to communicate status, errors, selection, or permissions.
- Provide visible keyboard focus, meaningful accessible names, and usable keyboard interaction.
- Respect reduced-motion preferences.
- Check disabled, hover, focus, active, error, warning, and success states in both themes.
- Verify text, icons, borders, charts, forms, dialogs, and overlays in both themes.

## 7. Mandatory workflow for every new feature or change

Every contributor must apply this standard before creating or modifying any user-facing feature, page, component, illustration, icon, notification, form, chart, empty state, help text, or product description.

1. **PRESERVE** — Identify existing behaviour, layout, brand assets, theme support, and user preferences that must not regress.
2. **INSPECT** — Read this standard and inspect the actual target page/component, shared tokens, and current light/dark implementations.
3. **MAP** — Identify the correct semantic tokens and define how the change behaves in both themes and at supported screen sizes.
4. **MODIFY** — Make the smallest coherent change. Reuse shared components, tokens, typography, spacing, and approved brand assets. Do not introduce an isolated palette.
5. **VERIFY** — Test the feature in light and dark themes, desktop and mobile layouts, keyboard/focus states, and relevant accessibility states. Confirm the theme switch still works and the other theme has not regressed.

A feature is not complete merely because it looks correct in one screenshot or one theme.

## 8. Brand asset protection

- The official ALSO logo is a controlled brand asset.
- Do not redraw, approximate, stretch, distort, recolour, crop, or replace the logo without explicit approval.
- Use only approved light/dark logo variants where available.
- Keep logo clear space, aspect ratio, and legibility intact.
- Do not create a new logo or brand mark as part of an unrelated feature.

## 9. Content and product-description style

User-facing copy must be clear, precise, professional, and concise. Avoid exaggerated claims, unnecessary jargon, and inconsistent naming. Descriptions must reflect actual implemented capabilities; do not describe prototypes or planned integrations as live functionality.

## 10. Change control

This document is the canonical source for ALSO's shared visual identity in this repository.

- A proposed palette or identity change must be reviewed as a brand-level change, not slipped into an individual feature.
- Update this document before changing shared tokens.
- Explain the reason, affected themes and components, accessibility impact, and migration scope.
- Do not silently introduce a new accent colour or allow local styles to drift from these standards.
- If an existing screen conflicts with this standard, record it as a known deviation and address it through a scoped, tested change. Do not perform unrelated redesigns while implementing another feature.

**Acceptance principle:** Every new ALSO experience must look and behave as part of the same product family — professional, confident, sophisticated, and understated — in both light and dark themes.
