// ALSO Project Assistant: the approved copy of a document (the Owner's Approved stamp, owner's decision 2026-12-24
// 22:06 Jakarta). Pure logic; `lib` is pdf-lib (https://pdf-lib.js.org), loaded by the page from the CDN, or from
// node_modules in the tests.
//
//   1. The stamps (the Admin's Reviewed stamp, the Owner's Approved stamp) are drawn into the page itself (vector, part
//      of the page; they print).
//   2. The Document Lifecycle Record (every markup and comment of the review, transcribed) is added at the end, at most
//      two pages. It shows on screen and prints blank: the record pages have no printable content of their own; the
//      record is an annotation whose appearance is the record, with the PDF "print" flag off, and it also sits in
//      an optional content layer ("Document Lifecycle Record") that is set to show on screen and hide on print.
//
// Limit (said to the owner): a PDF can't really encrypt single pages against printing. Viewers that follow the PDF
// standard (Adobe Acrobat and Reader, Chrome and Edge, Firefox) leave the record out of a print, but any PDF editor can
// delete the annotation or turn printing on, and a screenshot copies it. The full record is also kept in ALSO.

export const RECORD_PAGES_MAX = 2;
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

const COLORS = { reviewed: [0.10, 0.33, 0.72], approved: [0.04, 0.47, 0.20] };

// Draws one stamp into a page. stamp: {box: {x, y, w, h} (0..1 of the shown page), type: 'reviewed'|'approved', lines}
export function drawStamp(lib, page, fonts, stamp) {
  const { rgb, degrees } = lib;
  const box = page.getCropBox(), rot = (page.getRotation() && page.getRotation().angle) || 0, shown = displaySize(box, rot);
  const b = stamp.box || {}, col = rgb(...(COLORS[stamp.type] || COLORS.reviewed));
  const corners = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([u, v]) => displayToPdf(u, v, box, rot));
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  const rect = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  page.drawRectangle({ ...rect, color: rgb(1, 1, 1), opacity: 0.92, borderColor: col, borderWidth: 1.6 });
  const hPts = b.h * shown.height, wPts = b.w * shown.width, lines = (stamp.lines || []).map(cleanText);
  const n = Math.max(1, lines.length), pad = Math.max(4, hPts * 0.08);
  const size = Math.max(TEXT_MIN, Math.min(14, (hPts - 2 * pad) / (n * 1.18)));
  lines.forEach((t, i) => {
    const big = i === 0, sz = big ? size * 1.15 : size, font = big ? fonts.bold : fonts.regular;
    let txt = t; while (txt.length > 1 && font.widthOfTextAtSize(txt, sz) > wPts - 2 * pad) txt = txt.slice(0, -1);
    const vy = (pad + size * 1.18 * (i + 1) - size * 0.25) / shown.height, ux = (pad / shown.width);
    const at = displayToPdf(b.x + ux, b.y + vy, box, rot);
    page.drawText(txt, { x: at.x, y: at.y, size: sz, font, color: col, rotate: degrees(rot) });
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

// The optional content layer for the record: on screen ON, print OFF. Merged into a PDF that already has layers.
function recordLayer(lib, doc) {
  const { PDFName, PDFString, PDFArray, PDFDict } = lib, ctx = doc.context;
  const ocg = ctx.register(ctx.obj({ Type: "OCG", Name: PDFString.of("Document Lifecycle Record"),
    Usage: { Print: { PrintState: "OFF" }, View: { ViewState: "ON" } } }));
  const cat = doc.catalog, OCP = PDFName.of("OCProperties");
  let props = cat.lookup(OCP);
  if (!(props instanceof PDFDict)) { props = ctx.obj({ OCGs: [], D: { Order: [], ON: [] } }); cat.set(OCP, props) }
  const arr = (dict, key) => { let a = dict.lookup(PDFName.of(key)); if (!(a instanceof PDFArray)) { a = ctx.obj([]); dict.set(PDFName.of(key), a) } return a };
  arr(props, "OCGs").push(ocg);
  let d = props.lookup(PDFName.of("D")); if (!(d instanceof PDFDict)) { d = ctx.obj({}); props.set(PDFName.of("D"), d) }
  arr(d, "ON").push(ocg); arr(d, "Order").push(ocg);
  const as = arr(d, "AS");
  as.push(ctx.obj({ Event: "Print", OCGs: [ocg], Category: ["Print"] }));
  as.push(ctx.obj({ Event: "View", OCGs: [ocg], Category: ["View"] }));
  return ocg;
}

// source: {kind: 'pdf', bytes} or {kind: 'image', png (bytes), width, height (points)}
// stamps: [{pageIndex, box, type, lines}]; record: {title, subtitle, items, more}
// Returns {bytes, recordPages, shown, total, truncated}.
export async function buildApprovedPdf(lib, { source, stamps = [], record }) {
  const { PDFDocument, StandardFonts, PDFName, PDFString, PDFHexString } = lib;
  let doc;
  if (source.kind === "pdf") doc = await PDFDocument.load(source.bytes, { updateMetadata: false });
  else {
    doc = await PDFDocument.create();
    const img = await doc.embedPng(source.png), w = source.width || img.width * 0.75, h = source.height || img.height * 0.75;
    doc.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  const fonts = { regular: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };
  const count = doc.getPageCount();
  for (const s of stamps) drawStamp(lib, doc.getPage(Math.min(Math.max(0, s.pageIndex | 0), count - 1)), fonts, s);

  // The record, drawn in its own small PDF, then used as the look of a non-printing annotation on blank A4 pages.
  const rec = await PDFDocument.create(), rf = { regular: await rec.embedFont(StandardFonts.Helvetica), bold: await rec.embedFont(StandardFonts.HelveticaBold) };
  const lay = layoutRecord(rf, record);
  lay.pages.forEach((lines, pi) => {
    const p = rec.addPage(A4);
    lines.forEach((l, i) => p.drawText(l.text, { x: lay.margin, y: A4[1] - lay.margin - lay.lead * (i + 1) + (lay.lead - l.size), size: l.size, font: l.bold ? rf.bold : rf.regular }));
    p.drawText(cleanText(`Document Lifecycle Record · page ${pi + 1} of ${lay.pages.length}`), { x: lay.margin, y: lay.margin / 2, size: TEXT_MIN, font: rf.regular });
  });
  const looks = await doc.embedPdf(await rec.save(), lay.pages.map((_, i) => i));
  const layer = recordLayer(lib, doc), ctx = doc.context;
  looks.forEach((look, i) => {
    const page = doc.addPage(A4);
    // Flags 64 ReadOnly + 128 Locked + 512 LockedContents; 4 (Print) is off on purpose.
    const annot = ctx.register(ctx.obj({ Type: "Annot", Subtype: "Stamp", Rect: [0, 0, A4[0], A4[1]], F: 704, OC: layer,
      AP: { N: look.ref }, NM: PDFString.of("ALSO-lifecycle-record-" + (i + 1)), Contents: PDFHexString.fromText("Document Lifecycle Record (shown on screen, not printed)") }));
    page.node.set(PDFName.of("Annots"), ctx.obj([annot]));
  });
  const bytes = await doc.save();
  return { bytes, recordPages: looks.length, shown: lay.shown, total: lay.total, truncated: lay.truncated };
}
