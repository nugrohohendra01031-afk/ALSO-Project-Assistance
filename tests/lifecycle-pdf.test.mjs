// The files the Owner's Approved stamp writes (assets/js/also-lifecycle-pdf.js, owner's decisions 2026-12-24 22:06 and
// 2026-12-25 01:32 Jakarta): the approved copy with the Reviewed and Approved stamps drawn into the page (nothing else
// added), and the Document Lifecycle Record as its own PDF (per-sheet review: as many pages as it needs). Checked with pdf-lib (reading the files
// back) and with PDF.js 6.5.438 rendering on a real canvas.
// Needs: npm i --no-save pdf-lib@1.17.1 pdfjs-dist@6.5.438 @napi-rs/canvas
// Run: node tests/lifecycle-pdf.test.mjs
import * as lib from 'pdf-lib';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildApprovedPdf, buildRecordPdf, buildSupersededPdf, displayToPdf, displaySize, cleanText, layoutRecord, RECORD_PAGES_MAX } from '../assets/js/also-lifecycle-pdf.js';

let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const PDFJS_DIR = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')) + '/';

// ---- page geometry: the box as the viewer shows it lands where it should for every page rotation ----
const box = { x: 10, y: 20, width: 842, height: 595 };
t('rotation 0: top left on screen is the top left of the page', JSON.stringify(displayToPdf(0, 0, box, 0)) === JSON.stringify({ x: 10, y: 615 }));
t('rotation 90: top left on screen is the bottom left of the page', JSON.stringify(displayToPdf(0, 0, box, 90)) === JSON.stringify({ x: 10, y: 20 }));
t('rotation 180 and 270 map the corners too', JSON.stringify(displayToPdf(0, 0, box, 180)) === JSON.stringify({ x: 852, y: 20 }) && JSON.stringify(displayToPdf(0, 0, box, 270)) === JSON.stringify({ x: 852, y: 615 }));
t('a quarter turn swaps the shown width and height', displaySize(box, 90).width === 595 && displaySize(box, 0).width === 842);
t('text a standard PDF font can\'t write becomes "?" (no broken PDF)', cleanText('Rebar ✓ 😀 Ø16 – OK') === 'Rebar ? ? Ø16 – OK');

// ---- a two-page drawing, the first page turned a quarter (as many scanned A3 sheets are) ----
const src = await lib.PDFDocument.create(), font = await src.embedFont(lib.StandardFonts.Helvetica);
const p1 = src.addPage([842, 595]); p1.setRotation(lib.degrees(90)); p1.drawText('SHEET 1', { x: 40, y: 40, size: 20, font });
src.addPage([595, 842]).drawText('SHEET 2', { x: 40, y: 40, size: 20, font });
const srcBytes = await src.save();
const reviewed = { pageIndex: 0, box: { x: 0.6, y: 0.03, w: 0.35, h: 0.09 }, type: 'reviewed', lines: ['REVIEWED  S4-EA', 'Elfaza Athika (Admin)', '24 Dec 2026 21:40 WIB', 'ISO 19650 · ALSO Project Assistant'] };
const approved = { pageIndex: 0, box: { x: 0.6, y: 0.13, w: 0.35, h: 0.09 }, type: 'approved', lines: ['APPROVED  A1', 'Hendra Nugroho (Owner)', '24 Dec 2026 22:10 WIB', 'ISO 19650 · ALSO Project Assistant'] };
const items = [{ text: 'Document: Foundation plan · DED-STR-01.pdf · Rev. 00', bold: true }, { text: 'MARKUPS (1)', bold: true }, { text: 'Cloud 1 · page 1 · Resolved · Elfaza Athika' }, { text: 'COMMENTS (1)', bold: true }, { text: '24 Dec 2026 21:30 WIB · Elfaza Athika (Admin) · Cloud 1 · page 1: check the rebar spacing at grid A–C ✓' }];
const out = await buildApprovedPdf(lib, { source: { kind: 'pdf', bytes: srcBytes }, stamps: [reviewed, approved] });
const back = await lib.PDFDocument.load(out.bytes);
t('the approved copy keeps exactly its two sheets: nothing is appended', back.getPageCount() === 2);
const annotCount = pg => { const a = pg.node.lookup(lib.PDFName.of('Annots')); return a ? a.size() : 0 };
t('it carries no annotation layer or annotations (only the drawing and the stamps)', !back.catalog.lookup(lib.PDFName.of('OCProperties')) && back.getPages().every(pg => annotCount(pg) === 0));
const recOut = await buildRecordPdf(lib, { title: 'DOCUMENT LIFECYCLE RECORD', docTitle: 'Foundation plan · Rev. 00', subtitle: 'A file of its own, kept next to the approved document.', items });
const recBack = await lib.PDFDocument.load(recOut.bytes);
t('the Document Lifecycle Record is its own PDF: one A4 page here, every entry shown', recBack.getPageCount() === 1 && recOut.pages === 1 && recOut.shown === items.length && !recOut.truncated && Math.round(recBack.getPage(0).getWidth()) === 595);
t('the record file is titled with the document it belongs to', /DOCUMENT LIFECYCLE RECORD · Foundation plan · Rev\. 00/.test(recBack.getTitle() || ''));

// ---- render with PDF.js ----
const pdf = await pdfjs.getDocument({ data: new Uint8Array(out.bytes), standardFontDataUrl: PDFJS_DIR + 'standard_fonts/' }).promise;
async function ink(doc, n, intent, region) {
  const page = await doc.getPage(n), v = page.getViewport({ scale: 1 });
  const c = createCanvas(Math.ceil(v.width), Math.ceil(v.height)), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, canvas: c, viewport: v, intent, annotationMode: pdfjs.AnnotationMode.ENABLE }).promise;
  const [x, y, w, h] = region ? region(v) : [0, 0, c.width, c.height], d = ctx.getImageData(x, y, w, h).data;
  let dark = 0, color = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] + d[i + 1] + d[i + 2] < 600) dark++; if (d[i + 1] > d[i] + 40 || d[i + 2] > d[i] + 40) color++ }
  return { dark, color, w: v.width, h: v.height };
}
const stampArea = v => [Math.floor(v.width * 0.6), Math.floor(v.height * 0.03), Math.floor(v.width * 0.35), Math.floor(v.height * 0.19)];
const s1 = await ink(pdf, 1, 'display', stampArea), s1p = await ink(pdf, 1, 'print', stampArea);
t('sheet 1 (turned a quarter) shows upright, 595 wide', s1.w === 595 && s1.h === 842);
t('both stamps are drawn top right of the first sheet, in colour', s1.color > 300, `(${s1.color} coloured pixels)`);
t('the stamps are part of the page: they print', s1p.color > 300, `(${s1p.color} coloured pixels)`);
await pdf.loadingTask.destroy();
const rpdf = await pdfjs.getDocument({ data: new Uint8Array(recOut.bytes), standardFontDataUrl: PDFJS_DIR + 'standard_fonts/' }).promise;
t('the record file is an ordinary PDF: it shows and prints like any document', (await ink(rpdf, 1, 'display')).dark > 500 && (await ink(rpdf, 1, 'print')).dark > 500);
await rpdf.loadingTask.destroy();

// ---- a long review runs to more pages (per-sheet review plan: the two-page limit was for the appended pages dropped in PR #78) ----
const many = Array.from({ length: 300 }, (_, i) => ({ text: `24 Dec 2026 21:${String(i % 60).padStart(2, '0')} WIB · Elfaza Athika (Admin) · Cloud ${i + 1} · page 1: please check the rebar spacing at grid A–C` }));
const long = await buildRecordPdf(lib, { title: 'DOCUMENT LIFECYCLE RECORD', items: many, more: n => n + ' more entries are kept in ALSO.' });
const lb = await lib.PDFDocument.load(long.bytes);
t('a long record keeps every entry and simply runs to more pages', !long.truncated && long.shown === 300 && lb.getPageCount() > 2 && lb.getPageCount() === long.pages);
const huge = Array.from({ length: 4000 }, (_, i) => ({ text: 'entry ' + i }));
const capped = await buildRecordPdf(lib, { title: 'X', items: huge, more: n => n + ' more entries are kept in ALSO.' });
t('only an extreme record stops at ' + RECORD_PAGES_MAX + ' pages and says how many entries are kept in ALSO', capped.pages === RECORD_PAGES_MAX && capped.truncated && capped.total === 4000);
const lay = layoutRecord({ regular: await lb.embedFont(lib.StandardFonts.Helvetica), bold: await lb.embedFont(lib.StandardFonts.HelveticaBold) }, { title: 'X', items: many, more: n => n + ' more' });
t('no text in the record is under 9 pt (owner\'s rule)', lay.pages.flat().every(l => l.size >= 9));

// ---- per-sheet review: markups as a see-through picture over their sheet, the B1 band, SUPERSEDED on the archived copy ----
{
  const ov = (() => { const c = createCanvas(842, 595), x = c.getContext('2d'); x.clearRect(0, 0, 842, 595); x.fillStyle = 'rgba(185,75,80,1)'; x.fillRect(600, 50, 120, 80); return new Uint8Array(c.toBuffer('image/png')) })();
  const two = await lib.PDFDocument.create(); two.addPage([842, 595]); two.addPage([595, 842]);
  const twoBytes = await two.save();
  const outB = await buildApprovedPdf(lib, { source: { kind: 'pdf', bytes: twoBytes }, stamps: [], overlays: [{ pageIndex: 0, png: ov }], bands: [{ pageIndex: 1, text: 'NOT APPROVED — REVISE AND RESUBMIT' }] });
  const bk = await lib.PDFDocument.load(outB.bytes);
  t('the B1 copy keeps its two sheets: nothing appended', bk.getPageCount() === 2);
  const pdfB = await pdfjs.getDocument({ data: new Uint8Array(outB.bytes), standardFontDataUrl: PDFJS_DIR + 'standard_fonts/' }).promise;
  const px = async (pg, u, v) => { const page = await pdfB.getPage(pg), vp = page.getViewport({ scale: 1 }), c = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height)), x = c.getContext('2d'); await page.render({ canvasContext: x, viewport: vp, canvas: c }).promise; const d = x.getImageData(Math.round(u * vp.width), Math.round(v * vp.height), 1, 1).data; return [d[0], d[1], d[2]] };
  const red = await px(1, 660 / 842, 90 / 595), blank = await px(1, 100 / 842, 400 / 595);
  t('a markup is flattened into its sheet where it was drawn', red[0] > 150 && red[1] < 120 && red[2] < 120, JSON.stringify(red));
  t('the rest of the sheet is untouched (the picture is see-through)', blank.every(v => v > 240), JSON.stringify(blank));
  const band = await px(2, 0.5, 0.012);
  t('a sheet a B1 does not approve carries a red band at the top', band[0] > band[2] + 10, JSON.stringify(band));
  t('the band reads NOT APPROVED — REVISE AND RESUBMIT', /NOT APPROVED/.test((await (await pdfB.getPage(2)).getTextContent()).items.map(i => i.str).join(' ')));
  await pdfB.loadingTask.destroy();
  const rot = await lib.PDFDocument.create(); const rp = rot.addPage([842, 595]); rp.setRotation(lib.degrees(90));
  const outR = await buildApprovedPdf(lib, { source: { kind: 'pdf', bytes: await rot.save() }, overlays: [{ pageIndex: 0, png: (() => { const c = createCanvas(595, 842), x = c.getContext('2d'); x.fillStyle = 'rgba(185,75,80,1)'; x.fillRect(20, 20, 100, 100); return new Uint8Array(c.toBuffer('image/png')) })() }] });
  const pdfR = await pdfjs.getDocument({ data: new Uint8Array(outR.bytes), standardFontDataUrl: PDFJS_DIR + 'standard_fonts/' }).promise;
  const pR = await pdfR.getPage(1), vR = pR.getViewport({ scale: 1 }), cR = createCanvas(Math.ceil(vR.width), Math.ceil(vR.height)), xR = cR.getContext('2d'); await pR.render({ canvasContext: xR, viewport: vR, canvas: cR }).promise;
  const tl = xR.getImageData(70, 70, 1, 1).data, br = xR.getImageData(Math.round(vR.width) - 70, Math.round(vR.height) - 70, 1, 1).data;
  t('on a sheet turned a quarter, the markup picture lands where it was drawn as shown', tl[0] > 150 && tl[1] < 120 && br[0] > 240 && br[1] > 240, JSON.stringify([...tl, ...br]));
  await pdfR.loadingTask.destroy();
  const sup = await buildSupersededPdf(lib, twoBytes, { lines: ['SUPERSEDED', 'by C02', '27 Dec 2026'] });
  const ps = await pdfjs.getDocument({ data: new Uint8Array(sup), standardFontDataUrl: PDFJS_DIR + 'standard_fonts/' }).promise;
  const st = (await (await ps.getPage(1)).getTextContent()).items.map(i => i.str).join(' ');
  t('the archived copy gets a SUPERSEDED stamp with the revision that replaced it on page 1', /SUPERSEDED/.test(st) && /by C02/.test(st) && (await lib.PDFDocument.load(sup)).getPageCount() === 2);
  await ps.loadingTask.destroy();
}

// ---- a picture (JPG/PNG submission) becomes a one-page PDF with the stamp ----
const png = await (async () => { const c = createCanvas(400, 300), x = c.getContext('2d'); x.fillStyle = '#ccc'; x.fillRect(0, 0, 400, 300); return new Uint8Array(c.toBuffer('image/png')) })();
const img = await buildApprovedPdf(lib, { source: { kind: 'image', png, width: 300, height: 225 }, stamps: [{ ...approved, box: { x: 0.2, y: 0.05, w: 0.75, h: 0.35 } }] });
const ib = await lib.PDFDocument.load(img.bytes);
t('a picture becomes a one-page PDF of its own size, with the stamp', ib.getPageCount() === 1 && Math.round(ib.getPage(0).getWidth()) === 300);

// ---- a stamp works like a rubber stamp (owner, 2026-12-25): the drawing under it still shows; Rejected is red ----
{
  const d = await lib.PDFDocument.create(), pg = d.addPage([595, 842]);
  pg.drawRectangle({ x: 0, y: 842 - 400, width: 595, height: 400, color: lib.rgb(0, 0, 0) }); // black top half
  const bytes = await d.save();
  const rej = { pageIndex: 0, box: { x: 0.3, y: 0.1, w: 0.4, h: 0.1 }, type: 'rejected', lines: ['REJECTED', 'Hendra Nugroho (Owner)', '25 Dec 2026 03:10 WIB', 'ISO 19650 · ALSO Project Assistant'] };
  const o = await buildApprovedPdf(lib, { source: { kind: 'pdf', bytes }, stamps: [rej] });
  const doc = await pdfjs.getDocument({ data: new Uint8Array(o.bytes), standardFontDataUrl: PDFJS_DIR + 'standard_fonts/' }).promise;
  const page = await doc.getPage(1), v = page.getViewport({ scale: 1 }), c = createCanvas(595, 842), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 595, 842); await page.render({ canvasContext: ctx, canvas: c, viewport: v }).promise;
  const px = ctx.getImageData(Math.floor(595 * 0.3), Math.floor(842 * 0.1), Math.floor(595 * 0.4), Math.floor(842 * 0.1)).data;
  let black = 0, red = 0, white = 0; for (let i = 0; i < px.length; i += 4) { if (px[i] + px[i + 1] + px[i + 2] < 60) black++; if (px[i] > px[i + 1] + 50 && px[i] > px[i + 2] + 50) red++; if (px[i] + px[i + 1] + px[i + 2] > 720) white++ }
  const n = px.length / 4;
  t('the stamp is see-through: the drawing under it still shows (no white box)', black > n * 0.6 && white < n * 0.02, `(${black} black, ${white} white of ${n})`);
  t('the Rejected stamp is red', red > 200, `(${red} red pixels)`);
  await doc.loadingTask.destroy();
}

// ---- Finalized A1 View-ON / Print-OFF approval stamp (owner's decision, 2026-12-26) ----
{
  const a1Doc = await lib.PDFDocument.create(), a1Font = await a1Doc.embedFont(lib.StandardFonts.Helvetica);
  const ap1 = a1Doc.addPage([842, 595]); ap1.setRotation(lib.degrees(90)); ap1.drawText('STRUCTURAL PLAN', { x: 40, y: 40, size: 20, font: a1Font });
  const ap2 = a1Doc.addPage([595, 842]); ap2.drawText('SECTION A-A', { x: 40, y: 40, size: 20, font: a1Font });
  const a1Src = await a1Doc.save();
  const sA1_1 = { pageIndex: 0, box: { x: 0.55, y: 0.05, w: 0.38, h: 0.1 }, type: 'approved', color: 'green', lines: ['APPROVED  C01', 'Hendra Nugroho (Owner)', '26 Dec 2026 02:30 WIB', 'ISO 19650 · ALSO Project Assistant'] };
  const sA1_2 = { pageIndex: 1, box: { x: 0.55, y: 0.05, w: 0.38, h: 0.1 }, type: 'approved', color: 'green', lines: ['APPROVED  C01', 'Hendra Nugroho (Owner)', '26 Dec 2026 02:30 WIB', 'ISO 19650 · ALSO Project Assistant'] };
  const outA1 = await buildApprovedPdf(lib, { source: { kind: 'pdf', bytes: a1Src }, stamps: [sA1_1, sA1_2], overlays: [], bands: [], screenOnlyStamps: true });
  const backA1 = await lib.PDFDocument.load(outA1.bytes);
  t('A1 screen-only PDF defines OCProperties layer for View=ON / Print=OFF', !!backA1.catalog.lookup(lib.PDFName.of('OCProperties')));
  const flagsOk = backA1.getPages().every(pg => {
    const arr = pg.node.lookup(lib.PDFName.of('Annots'));
    if (!arr || arr.size() !== 1) return false;
    const annot = arr.lookup(0);
    const f = annot.lookup(lib.PDFName.of('F'));
    const val = f && typeof f.asNumber === 'function' ? f.asNumber() : 0;
    return val === 192 && (val & 4) === 0; // Print bit = 0, ReadOnly (64) + Locked (128)
  });
  t('each A1 page carries a locked non-printing Stamp annotation (/F 192, Print bit = 0)', flagsOk);
  const pdfA1 = await pdfjs.getDocument({ data: new Uint8Array(outA1.bytes), standardFontDataUrl: PDFJS_DIR + 'standard_fonts/' }).promise;
  const areaA1 = v => [Math.floor(v.width * 0.55), Math.floor(v.height * 0.05), Math.floor(v.width * 0.38), Math.floor(v.height * 0.1)];
  const p1Disp = await ink(pdfA1, 1, 'display', areaA1), p1Prt = await ink(pdfA1, 1, 'print', areaA1);
  const p2Disp = await ink(pdfA1, 2, 'display', areaA1), p2Prt = await ink(pdfA1, 2, 'print', areaA1);
  t('A1 rotated sheet 1: approval stamp is visible on screen (green pixels)', p1Disp.color > 300, `(display=${p1Disp.color})`);
  t('A1 rotated sheet 1: approval stamp is hidden when printed (0 green pixels)', p1Prt.color === 0, `(print=${p1Prt.color})`);
  t('A1 upright sheet 2: approval stamp is visible on screen and hidden when printed', p2Disp.color > 300 && p2Prt.color === 0, `(display=${p2Disp.color}, print=${p2Prt.color})`);
  t('A1 underlying drawing ink still prints cleanly', (await ink(pdfA1, 2, 'print')).dark > 200);
  await pdfA1.loadingTask.destroy();
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
