/* ALSO Engineers website: OUR SUPPORTING PARTNERS (footer logo strip).
   This is the ONLY file to edit when adding, removing or reordering partners.

   One entry per company:
     name      Company name. Also used as the logo's alternative text.
     logo      Logo file on this site, under /assets/partners/ (transparent SVG or PNG preferred).
     url       Optional company website, starting with https:// ("" for none).
     order     Display order, lowest first.
     approved  true only when the company has agreed to be shown here.
     active    true to show it now; false to keep the entry but hide it.
     height    Optional. Logo height in px on a computer screen (24 to 80, default 40; phones use 85%).
               Give a logo with small lettering more height so its text stays readable.
     background  Optional. "light" (default): logo sits on a soft light tile, so dark logos stay readable
                 on the navy footer. "none": no tile, for logos made for dark backgrounds (white versions).

   Only entries with approved: true AND active: true AND a logo are shown.
   When no entry is shown, the whole section stays hidden. */
window.ALSO_PARTNERS = [
  {
    name: "Aksara Konsultan",
    logo: "/assets/partners/aksara-konsultan-mark-light.png",
    url: "",
    order: 1,
    approved: true,
    active: true,
    height: 44,
    background: "none"
  },
  {
    name: "Duo Warna Architect",
    logo: "/assets/partners/duo-warna-architect-light.png",
    url: "",
    order: 2,
    approved: true,
    active: true,
    height: 76, // its name lettering is small in the artwork, so it needs more height to read
    background: "none"
  }
];
