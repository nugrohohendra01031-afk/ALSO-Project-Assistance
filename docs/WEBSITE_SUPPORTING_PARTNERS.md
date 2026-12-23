# Website: OUR SUPPORTING PARTNERS (footer logo strip)

A slow, continuous logo strip in the footer on every page of alsoengineers.com: the top of the footer on computer and tablet
(heading above the logo row, left aligned); on phones (650 px and below) a strip across the full width of the footer, between the links and the copyright line.

## Where things are

| What | File |
|---|---|
| Partner list (the only file to edit) | `website/public/partners-data.js` |
| Logo files | `website/public/assets/partners/`: the original-colour logo and a `-footer.png` copy with a thin white boundary around letters and mark, for the navy footer |
| Strip builder (reads the list once) | `website/public/site-partners.js` |
| Look and animation | `website/public/site-partners.css` (loaded only when a partner is shown) |
| Owner's master copy of partner material | `D:\Data Kerja\ALSO\SUPPORTING PARTNER` (owner's computer) |

## Adding a partner

1. Put the partner's official logo in `D:\Data Kerja\ALSO\SUPPORTING PARTNER` (transparent SVG or PNG preferred,
   at least 80 px tall), with the company name and website link if any, and ask for it to be added.
2. The logo is copied to `website/public/assets/partners/` and one entry is added to `partners-data.js`
   with `approved: true` and `active: true`.
3. The change goes through a pull request (preview + checks); it is live only after merge.

Only entries with `approved: true`, `active: true` and a logo are shown. When none is shown, the whole
section is hidden. Do not add a company without its agreement, and do not invent names, logos or links.

## Logo colours

Partner logo colours are never changed (owner's rule: every colour has meaning). On the navy footer, a thin white
boundary is added around the letters and the mark so dark parts stay readable; nothing inside the logo is recoloured.

## Behaviour

- Right to left, seamless loop (the list is repeated so each half of the track is wider than any screen;
  the track moves by exactly one half). Speed is about 40 px per second.
- Logos keep their own proportions (`object-fit: contain`); never stretched or cropped. Sizes are automatic: each logo gets
  the same visual area (height = K / sqrt(width/height)), so a wide logo is shorter and a compact one taller and no partner
  looks bigger than another. K is 68 px in the band and 60 px on phones. An entry's optional `scale` (0.6 to 1.6) nudges one logo.

## Current partners

| Order | Name | Logo | Shown height (band / phone) |
|---|---|---|---|
| 1 | Aksara Konsultan | `aksara-konsultan-footer.png` (from `aksara-konsultan-mark.png`) | 32 / 29 px |
| 2 | Duo Warna Architect | `duo-warna-architect-footer.png` (from `duo-warna-architect.png`) | 36 / 32 px (scale 0.8) |
- Default: each logo sits on a soft light tile so dark logos stay readable on the navy footer.
  `background: "none"` drops the tile for logos made for dark backgrounds.
- Pauses on mouse hover and while a logo link has keyboard focus. With "reduce motion" turned on in the
  device settings (Windows: Animation effects off; Android: Remove animations), the strip does not move and shows
  each partner once, left aligned under the heading.
- Logos load only when the footer comes near the screen; the strip appears once every logo's size is known, so the loop never changes width while moving. Links open in a new tab; repeated copies are hidden from screen readers and the keyboard.
- Heading: OUR SUPPORTING PARTNERS in both English and Indonesian (owner's choice, 2026-12-23); it is deliberately not in the `site-i18n.js` dictionary.
- Champagne gold is used only for the short line beside the heading.

## Checks

- `tests/website-routes.test.mjs`: every page loads the strip; every active partner's logo is served.
- `tests/website-screenshots.mjs`: with clearly labelled sample logos fed in the test browser only, checks the loop
  (no jump, no gap), movement, hover and focus pause, reduced motion, both themes, both languages, tablet both ways,
  phone and computer, and no sideways page scroll. Screenshots named `partners-SAMPLE_*` are uploaded with the PR.
