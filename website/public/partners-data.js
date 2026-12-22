/* ALSO Engineers website: OUR SUPPORTING PARTNERS (footer logo strip).
   This is the ONLY file to edit when adding, removing or reordering partners.

   One entry per company:
     name      Company name. Also used as the logo's alternative text.
     logo      Logo file on this site, under /assets/partners/ (transparent SVG or PNG preferred).
     url       Optional company website, starting with https:// ("" for none).
     order     Display order, lowest first.
     approved  true only when the company has agreed to be shown here.
     active    true to show it now; false to keep the entry but hide it.
     scale     Optional (default 1, range 0.6 to 1.6). Logos are sized automatically so each takes the same
               visual area (a wide logo is shorter, a compact one taller). Use scale only to nudge a logo that
               still looks too big (below 1) or too small (above 1).
     Logo colours are never changed (owner's rule). For the navy footer, use the original logo with a thin white
     boundary around the letters and the mark (files ending in -footer.png; originals kept beside them).
     background  Optional. "light" (default): logo sits on a soft light tile, so dark logos stay readable
                 on the navy footer. "none": no tile, for logos made for dark backgrounds (white versions).

   Only entries with approved: true AND active: true AND a logo are shown.
   When no entry is shown, the whole section stays hidden. */
window.ALSO_PARTNERS = [
  {
    name: "Aksara Konsultan",
    logo: "/assets/partners/aksara-konsultan-footer.png",
    url: "",
    order: 1,
    approved: true,
    active: true,
    background: "none"
  },
  {
    name: "Duo Warna Architect",
    logo: "/assets/partners/duo-warna-architect-footer.png",
    url: "",
    order: 2,
    approved: true,
    active: true,
    scale: 0.8, // owner asked for Duo Warna smaller than the equal-area size
    background: "none"
  }
];
