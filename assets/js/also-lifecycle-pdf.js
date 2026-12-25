// ALSO Project Assistant: the files the Owner's Approved stamp writes (owner's decisions, 2026-12-24 22:06 and 01:32
// Jakarta). Pure logic; `lib` is pdf-lib (https://pdf-lib.js.org), loaded by the page from the CDN, or from node_modules
// in the tests.
//
//   1. The approved copy, A1_<name>.pdf: clean drawing with review markups and Admin stamps wiped out, keeping ONLY
//      the Owner's Approved / Approved As Noted stamp as a locked, read-only, non-printing PDF Stamp Annotation
//      (View-ON / Print-OFF via /F Print=0 and an Optional Content Group with /PrintState /OFF).
//   2. The Document Lifecycle Record, a separate PDF ("A1_<name>_C01 - Lifecycle Record.pdf"): the decision on
//      each sheet, then every markup and comment of the review, transcribed (owner: "we need to treat the document revision
//      notes as separated files from the reviewed document"). A long set simply runs to more pages (per-sheet review plan:
//      the two-page limit was for the appended pages dropped in PR #78), text never under 9 pt.
//   3. A partial sign-off (B1) keeps all stamps, markups (as a see-through picture over their sheet) and a red
//      "NOT APPROVED" band on each sheet that is not approved. A superseded copy in 04 ARCHIVE gets a grey SUPERSEDED
//      stamp on page 1 (buildSupersededPdf).

export const RECORD_PAGES_MAX = 60;
export const A4 = [595.28, 841.89];
export const TEXT_MIN = 9; // owner's rule: no text under 9 pt in a generated PDF

// Standard PDF fonts (Helvetica) encode WinAnsi only: anything else becomes "?" instead of breaking the PDF.
const WIN_ANSI_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
export function cleanText(v) {
  return Array.from(String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/\t/g, "  ")).map(ch => {
    const c = ch.codePointAt(0);
    if (ch === "\n" || (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.includes(ch)) return ch;
    return "?";
  }).join("");
}

// Breaks text into lines no wider than `width` (points) at `size`.
export function wrapLines(font, text, size, width) {
  const out = [];
  for (const para of cleanText(text).split("\n")) {
    const words = para.split(/ +/);
    let line = "";
    for (let w of words) {
      while (font.widthOfTextAtSize(w, size) > width && w.length > 1) { // a very long word: cut it
        let k = w.length - 1; while (k > 1 && font.widthOfTextAtSize(w.slice(0, k), size) > width) k--;
        if (line) { out.push(line); line = "" }
        out.push(w.slice(0, k)); w = w.slice(k);
      }
      const t = line ? line + " " + w : w;
      if (font.widthOfTextAtSize(t, size) <= width) line = t; else { if (line) out.push(line); line = w }
    }
    out.push(line);
  }
  return out;
}

// A point on the page as the viewer shows it (u, v from 0 to 1, from the top left, after the page's rotation) to PDF
// user space. box = the page's CropBox {x, y, width, height}; rotation in degrees (0, 90, 180, 270), as PDF.js shows it.
export function displayToPdf(u, v, box, rotation = 0) {
  const x0 = box.x, y0 = box.y, x1 = box.x + box.width, y1 = box.y + box.height, W = box.width, H = box.height;
  switch (((rotation % 360) + 360) % 360) {
    case 90: return { x: x0 + v * W, y: y0 + u * H };
    case 180: return { x: x1 - u * W, y: y0 + v * H };
    case 270: return { x: x1 - v * W, y: y1 - u * H };
    default: return { x: x0 + u * W, y: y1 - v * H };
  }
}
// The page's size as the viewer shows it (width and height swap on a quarter turn).
export function displaySize(box, rotation = 0) {
  const r = ((rotation % 360) + 360) % 360;
  return r === 90 || r === 270 ? { width: box.height, height: box.width } : { width: box.width, height: box.height };
}

const COLORS = { reviewed: [0.10, 0.33, 0.72], approved: [0.04, 0.47, 0.20], rejected: [0.725, 0.294, 0.314],
  blue: [0.10, 0.33, 0.72], green: [0.04, 0.47, 0.20], red: [0.725, 0.294, 0.314], grey: [0.38, 0.443, 0.49] };
// A stamp is drawn like a rubber stamp on the sheet (owner, 2026-12-25: "it works like a watermark"): double border, see-through, no white box.
const STAMP_OPACITY = 0.85;

// Draws one stamp into a page. stamp: {box: {x, y, w, h} (0..1 of the shown page), type: 'reviewed'|'approved', lines}
export function drawStamp(lib, page, fonts, stamp) {
  const { rgb, degrees } = lib;
  const box = page.getCropBox(), rot = (page.getRotation() && page.getRotation().angle) || 0, shown = displaySize(box, rot);
  const b = stamp.box || {}, col = rgb(...(COLORS[stamp.color] || COLORS[stamp.type] || COLORS.reviewed));
  const rectOf = (x, y, w, h) => {
    const corners = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([u, v]) => displayToPdf(u, v, box, rot));
    const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  };
  const hPts = b.h * shown.height, wPts = b.w * shown.width, lines = (stamp.lines || []).map(cleanText);
  const line = Math.max(1, hPts * 0.035), ins = hPts * 0.07, iu = ins / shown.width, iv = ins / shown.height;
  page.drawRectangle({ ...rectOf(b.x, b.y, b.w, b.h), borderColor: col, borderWidth: line, borderOpacity: STAMP_OPACITY });
  page.drawRectangle({ ...rectOf(b.x + iu, b.y + iv, Math.max(0, b.w - 2 * iu), Math.max(0, b.h - 2 * iv)), borderColor: col, borderWidth: line * 0.5, borderOpacity: STAMP_OPACITY });
  const n = Math.max(1, lines.length), pad = ins + Math.max(3, hPts * 0.05);
  const size = Math.max(TEXT_MIN, Math.min(14, (hPts - 2 * pad) / (n * 1.18)));
  lines.forEach((t, i) => {
    const big = i === 0, sz = big ? size * 1.15 : size, font = big ? fonts.bold : fonts.regular;
    let txt = t; while (txt.length > 1 && font.widthOfTextAtSize(txt, sz) > wPts - 2 * pad) txt = txt.slice(0, -1);
    const vy = (pad + size * 1.18 * (i + 1) - size * 0.25) / shown.height, ux = (pad / shown.width);
    const at = displayToPdf(b.x + ux, b.y + vy, box, rot);
    page.drawText(txt, { x: at.x, y: at.y, size: sz, font, color: col, opacity: STAMP_OPACITY, rotate: degrees(rot) });
  });
}

// Lays the record out on A4 pages, at most RECORD_PAGES_MAX. items: [{text, bold}] (an entry may wrap over lines).
// Returns {pages: [[{text, bold, size}]], shown, total, truncated}.
export function layoutRecord(fonts, { title, subtitle = "", items = [], more = n => `${n} more entries are kept in ALSO.` }, { size = TEXT_MIN, margin = 40, pages = RECORD_PAGES_MAX } = {}) {
  const width = A4[0] - 2 * margin, lead = size * 1.3, perPage = Math.floor((A4[1] - 2 * margin) / lead);
  const head = [{ text: cleanText(title), bold: true, size: 12 }].concat(subtitle ? wrapLines(fonts.regular, subtitle, size, width).map(t => ({ text: t, size })) : [], [{ text: "", size }]);
  const capacity = perPage * pages - head.length - 1; // one line kept for "N more entries"
  const out = [];
  let shown = 0;
  for (const it of items) {
    const ls = wrapLines(it.bold ? fonts.bold : fonts.regular, it.text, size, width).map(t => ({ text: t, bold: !!it.bold, size }));
    if (out.length + ls.length > capacity) break;
    out.push(...ls); shown++;
  }
  const truncated = shown < items.length;
  if (truncated) out.push({ text: cleanText(more(items.length - shown)), bold: true, size });
  const all = head.concat(out), res = [];
  for (let i = 0; i < all.length; i += perPage) res.push(all.slice(i, i + perPage));
  return { pages: res.slice(0, pages), shown, total: items.length, truncated, lead, margin };
}

// A see-through picture laid over the whole sheet, as the sheet is shown (rotation included). png: PNG bytes.
export async function drawOverlay(lib, doc, page, png) {
  const { degrees } = lib, img = await doc.embedPng(png);
  const box = page.getCropBox(), rot = (page.getRotation() && page.getRotation().angle) || 0, shown = displaySize(box, rot);
  const at = displayToPdf(0, 1, box, rot); // the picture's bottom-left corner as shown
  page.drawImage(img, { x: at.x, y: at.y, width: shown.width, height: shown.height, rotate: degrees(rot) });
}
// A red band across the top of a sheet that a B1 (partial sign-off) does not approve.
export function drawBand(lib, page, fonts, text) {
  const { rgb, degrees } = lib, col = rgb(...COLORS.red);
  const box = page.getCropBox(), rot = (page.getRotation() && page.getRotation().angle) || 0, shown = displaySize(box, rot);
  const hPts = Math.max(22, Math.min(40, shown.height * 0.04)), v = hPts / shown.height;
  const corners = [[0, 0], [1, 0], [1, v], [0, v]].map(([u, w]) => displayToPdf(u, w, box, rot));
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  page.drawRectangle({ x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys), color: col, opacity: 0.14, borderColor: col, borderWidth: 1.2, borderOpacity: 0.85 });
  const size = Math.max(TEXT_MIN, Math.min(16, hPts * 0.5)), t = cleanText(text), tw = fonts.bold.widthOfTextAtSize(t, size);
  const ux = Math.max(0.01, (shown.width - tw) / 2 / shown.width), at = displayToPdf(ux, (hPts * 0.5 + size * 0.35) / shown.height, box, rot);
  page.drawText(t, { x: at.x, y: at.y, size, font: fonts.bold, color: col, opacity: 0.9, rotate: degrees(rot) });
}

// Creates (or returns) a PDF Optional Content Group (layer) configured for View=ON, Print=OFF.
function ensureScreenOnlyOcg(lib, doc) {
  const { PDFName, PDFString, PDFArray } = lib;
  const ctx = doc.context;
  const ocgDict = ctx.obj({
    Type: "OCG",
    Name: PDFString.of("ALSO Approval Stamp (Screen Only)"),
    Usage: {
      View: { ViewState: "ON" },
      Print: { PrintState: "OFF" }
    }
  });
  const ocgRef = ctx.register(ocgDict);
  const existing = doc.catalog.lookup(PDFName.of("OCProperties"));
  if (!existing) {
    const ocProps = ctx.obj({
      OCGs: [ocgRef],
      D: {
        BaseState: "ON",
        ON: [ocgRef],
        AS: [
          { Event: "View", OCGs: [ocgRef], Category: ["View"] },
          { Event: "Print", OCGs: [ocgRef], Category: ["Print"] }
        ]
      }
    });
    doc.catalog.set(PDFName.of("OCProperties"), ocProps);
  } else {
    const ocgs = existing.lookup(PDFName.of("OCGs"));
    if (ocgs instanceof PDFArray) ocgs.push(ocgRef);
  }
  return ocgRef;
}

// Draws one stamp as a locked, read-only, non-printing PDF Stamp Annotation (View-ON / Print-OFF).
// Uses BOTH Annotation Flags /F 192 (ReadOnly=64 | Locked=128, Print=0) AND an OCG (/PrintState /OFF)
// so PDF.js, Adobe Acrobat, Chrome/Edge PDFium, Preview, and Foxit show the stamp on screen and omit it on print.
export function drawScreenOnlyStamp(lib, doc, page, fonts, stamp, ocgRef) {
  const { PDFName, PDFArray, PDFNumber, PDFString } = lib;
  const ctx = doc.context;
  const box = page.getCropBox(), rot = (((page.getRotation() && page.getRotation().angle) || 0) % 360 + 360) % 360;
  const shown = displaySize(box, rot), b = stamp.box || {};
  const rgbArr = COLORS[stamp.color] || COLORS[stamp.type] || COLORS.approved;
  const [r, g, bl] = rgbArr.map(v => Number(v.toFixed(4)));
  const corners = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([u, v]) => displayToPdf(u, v, box, rot));
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  const rx1 = Math.min(...xs), ry1 = Math.min(...ys), rx2 = Math.max(...xs), ry2 = Math.max(...ys);

  const wPts = Math.max(10, b.w * shown.width), hPts = Math.max(10, b.h * shown.height);
  const lines = (stamp.lines || []).map(cleanText);
  const lw = Math.max(1, hPts * 0.035), ins = hPts * 0.07;
  const n = Math.max(1, lines.length), pad = ins + Math.max(3, hPts * 0.05);
  const size = Math.max(TEXT_MIN, Math.min(14, (hPts - 2 * pad) / (n * 1.18)));

  const ops = [
    "q",
    "/GS1 gs",
    `${r} ${g} ${bl} RG`,
    `${r} ${g} ${bl} rg`,
    `${lw.toFixed(3)} w`,
    `${(lw / 2).toFixed(3)} ${(lw / 2).toFixed(3)} ${Math.max(0, wPts - lw).toFixed(3)} ${Math.max(0, hPts - lw).toFixed(3)} re S`,
    `${(lw * 0.5).toFixed(3)} w`,
    `${ins.toFixed(3)} ${ins.toFixed(3)} ${Math.max(0, wPts - 2 * ins).toFixed(3)} ${Math.max(0, hPts - 2 * ins).toFixed(3)} re S`
  ];
  lines.forEach((t, i) => {
    const big = i === 0, sz = big ? size * 1.15 : size, font = big ? fonts.bold : fonts.regular;
    let txt = t;
    while (txt.length > 1 && font.widthOfTextAtSize(txt, sz) > wPts - 2 * pad) txt = txt.slice(0, -1);
    const ty = hPts - (pad + size * 1.18 * (i + 1) - size * 0.25);
    const hex = font.encodeText(txt).toString();
    ops.push(`BT /${big ? "F2" : "F1"} ${sz.toFixed(2)} Tf ${pad.toFixed(2)} ${ty.toFixed(2)} Td ${hex} Tj ET`);
  });
  ops.push("Q");

  const matrix = rot === 90 ? [0, 1, -1, 0, hPts, 0]
    : rot === 180 ? [-1, 0, 0, -1, wPts, hPts]
    : rot === 270 ? [0, -1, 1, 0, 0, wPts]
    : [1, 0, 0, 1, 0, 0];

  const gsRef = ctx.register(ctx.obj({ Type: "ExtGState", ca: STAMP_OPACITY, CA: STAMP_OPACITY }));
  const streamBytes = new TextEncoder().encode(ops.join("\n"));
  const apStream = ctx.stream(streamBytes, {
    Type: "XObject",
    Subtype: "Form",
    FormType: 1,
    BBox: [0, 0, Number(wPts.toFixed(3)), Number(hPts.toFixed(3))],
    Matrix: matrix.map(v => Number(v.toFixed(3))),
    Resources: {
      Font: { F1: fonts.regular.ref, F2: fonts.bold.ref },
      ExtGState: { GS1: gsRef }
    }
  });
  const apRef = ctx.register(apStream);

  // /F 192 = ReadOnly (64) + Locked (128), Print bit (4) = 0, Hidden (2) = 0, NoView (32) = 0.
  const annotDict = ctx.obj({
    Type: "Annot",
    Subtype: "Stamp",
    Rect: [Number(rx1.toFixed(3)), Number(ry1.toFixed(3)), Number(rx2.toFixed(3)), Number(ry2.toFixed(3))],
    F: PDFNumber.of(192),
    Name: PDFName.of("Approved"),
    Contents: PDFString.of(lines.join(" · ")),
    T: PDFString.of("ALSO Project Assistant"),
    AP: { N: apRef },
    OC: ocgRef
  });
  const annotRef = ctx.register(annotDict);
  let annots = page.node.lookup(PDFName.of("Annots"));
  if (!(annots instanceof PDFArray)) {
    annots = ctx.obj([]);
    page.node.set(PDFName.of("Annots"), annots);
  }
  annots.push(annotRef);
}

// source: {kind: 'pdf', bytes} or {kind: 'image', png (bytes), width, height (points)}; stamps: [{pageIndex, box, type, lines}];
// overlays: [{pageIndex, png}] (the other markups); bands: [{pageIndex, text}] (B1 sheets not approved);
// screenOnlyStamps: when true (finalized A1), stamps are embedded as View-ON / Print-OFF non-printing PDF annotations.
// Returns {bytes}: the copy with the marks drawn in, nothing appended.
export async function buildApprovedPdf(lib, { source, stamps = [], overlays = [], bands = [], screenOnlyStamps = false }) {
  const { PDFDocument, StandardFonts } = lib;
  let doc;
  if (source.kind === "pdf") doc = await PDFDocument.load(source.bytes, { updateMetadata: false });
  else {
    doc = await PDFDocument.create();
    const img = await doc.embedPng(source.png), w = source.width || img.width * 0.75, h = source.height || img.height * 0.75;
    doc.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  const fonts = { regular: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };
  const count = doc.getPageCount(), pageOf = i => doc.getPage(Math.min(Math.max(0, i | 0), count - 1));
  for (const o of overlays) if (o && o.png && (o.pageIndex | 0) < count) await drawOverlay(lib, doc, pageOf(o.pageIndex), o.png);
  for (const b of bands) if (b && (b.pageIndex | 0) < count) drawBand(lib, pageOf(b.pageIndex), fonts, b.text || "NOT APPROVED");
  if (screenOnlyStamps && stamps.length) {
    const ocgRef = ensureScreenOnlyOcg(lib, doc);
    for (const s of stamps) drawScreenOnlyStamp(lib, doc, pageOf(s.pageIndex), fonts, s, ocgRef);
  } else {
    for (const s of stamps) drawStamp(lib, pageOf(s.pageIndex), fonts, s);
  }
  return { bytes: await doc.save() };
}

// The superseded copy in 04 ARCHIVE: a grey SUPERSEDED stamp top right of page 1 ("by C02, date"). lines: the stamp's text.
export async function buildSupersededPdf(lib, bytes, { lines = ["SUPERSEDED"] } = {}) {
  const { PDFDocument, StandardFonts } = lib;
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const fonts = { regular: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };
  const page = doc.getPage(0), box = page.getCropBox(), rot = (page.getRotation() && page.getRotation().angle) || 0, shown = displaySize(box, rot);
  const bw = Math.min(220, shown.width * 0.5), bh = Math.min(76, shown.height * 0.3), m = 18;
  drawStamp(lib, page, fonts, { box: { x: (shown.width - bw - m) / shown.width, y: (m + Math.min(76, shown.height * 0.3) + 10) / shown.height, w: bw / shown.width, h: bh / shown.height }, type: "superseded", color: "grey", lines });
  return doc.save();
}

// The Document Lifecycle Record as its own PDF, A4, at most RECORD_PAGES_MAX pages (the rest is counted).
// record: {title, subtitle, items, more, docTitle}. Returns {bytes, pages, shown, total, truncated}.
export async function buildRecordPdf(lib, record) {
  const { PDFDocument, StandardFonts } = lib;
  const rec = await PDFDocument.create(), rf = { regular: await rec.embedFont(StandardFonts.Helvetica), bold: await rec.embedFont(StandardFonts.HelveticaBold) };
  rec.setTitle(cleanText(record.docTitle ? record.title + " · " + record.docTitle : record.title));
  rec.setProducer("ALSO Project Assistant"); rec.setCreator("ALSO Project Assistant");
  const lay = layoutRecord(rf, record);
  lay.pages.forEach((lines, pi) => {
    const p = rec.addPage(A4);
    lines.forEach((l, i) => p.drawText(l.text, { x: lay.margin, y: A4[1] - lay.margin - lay.lead * (i + 1) + (lay.lead - l.size), size: l.size, font: l.bold ? rf.bold : rf.regular }));
    p.drawText(cleanText(`Document Lifecycle Record · page ${pi + 1} of ${lay.pages.length}`), { x: lay.margin, y: lay.margin / 2, size: TEXT_MIN, font: rf.regular });
  });
  return { bytes: await rec.save(), pages: lay.pages.length, shown: lay.shown, total: lay.total, truncated: lay.truncated };
}
