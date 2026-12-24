// The approved copy of a document (assets/js/also-lifecycle-pdf.js, owner's decision 2026-12-24 22:06 Jakarta):
// the Reviewed and Approved stamps are drawn into the page (and print), and the Document Lifecycle Record is added at
// the end, at most two pages, shown on screen and printed blank. Checked with pdf-lib (reading the file back) and with
// PDF.js 6.5.438 rendering on a real canvas, once as on screen and once as for printing.
// Needs: npm i --no-save pdf-lib@1.17.1 pdfjs-dist@6.5.438 @napi-rs/canvas
// Run: node tests/lifecycle-pdf.test.mjs
import * as lib from 'pdf-lib';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildApprovedPdf, displayToPdf, displaySize, cleanText, layoutRecord, RECORD_PAGES_MAX } from '../assets/js/also-lifecycle-pdf.js';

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
const out = await buildApprovedPdf(lib, { source: { kind: 'pdf', bytes: srcBytes }, stamps: [reviewed, approved], record: { title: 'DOCUMENT LIFECYCLE RECORD', subtitle: 'Shown on screen only; it prints blank.', items } });
const back = await lib.PDFDocument.load(out.bytes);
t('the approved copy keeps both sheets and adds one record page', back.getPageCount() === 3 && out.recordPages === 1 && out.shown === items.length && !out.truncated);
const last = back.getPage(2), annots = last.node.lookup(lib.PDFName.of('Annots'));
const annot = annots && annots.lookup(0);
t('the record is a locked, read-only annotation whose print flag is off', annot && (annot.lookup(lib.PDFName.of('F')).asNumber() & 4) === 0 && (annot.lookup(lib.PDFName.of('F')).asNumber() & 128) === 128);
const ocp = back.catalog.lookup(lib.PDFName.of('OCProperties'));
const ocg = ocp && ocp.lookup(lib.PDFName.of('OCGs')).lookup(0);
t('the record also sits in the layer "Document Lifecycle Record": on screen ON, print OFF', ocg && String(ocg.lookup(lib.PDFName.of('Name'))).includes('Document Lifecycle Record') && String(ocg.lookup(lib.PDFName.of('Usage'))).includes('/PrintState /OFF') && annot.get(lib.PDFName.of('OC')) !== undefined);

// ---- render with PDF.js: on screen and as for printing ----
const pdf = await pdfjs.getDocument({ data: new Uint8Array(out.bytes), standardFontDataUrl: PDFJS_DIR + 'standard_fonts/' }).promise;
async function ink(n, intent, region) {
  const page = await pdf.getPage(n), v = page.getViewport({ scale: 1 });
  const c = createCanvas(Math.ceil(v.width), Math.ceil(v.height)), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, canvas: c, viewport: v, intent, annotationMode: pdfjs.AnnotationMode.ENABLE }).promise;
  const [x, y, w, h] = region ? region(v) : [0, 0, c.width, c.height], d = ctx.getImageData(x, y, w, h).data;
  let dark = 0, color = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] + d[i + 1] + d[i + 2] < 600) dark++; if (d[i + 1] > d[i] + 40 || d[i + 2] > d[i] + 40) color++ }
  return { dark, color, w: v.width, h: v.height };
}
const stampArea = v => [Math.floor(v.width * 0.6), Math.floor(v.height * 0.03), Math.floor(v.width * 0.35), Math.floor(v.height * 0.19)];
const s1 = await ink(1, 'display', stampArea), s1p = await ink(1, 'print', stampArea);
t('sheet 1 (turned a quarter) shows upright, 595 wide', s1.w === 595 && s1.h === 842);
t('both stamps are drawn top right of the first sheet, in colour', s1.color > 300, `(${s1.color} coloured pixels)`);
t('the stamps are part of the page: they print', s1p.color > 300, `(${s1p.color} coloured pixels)`);
const r = await ink(3, 'display'), rp = await ink(3, 'print');
t('the record shows on screen', r.dark > 500, `(${r.dark} dark pixels)`);
t('the record prints blank', rp.dark === 0, `(${rp.dark} dark pixels)`);
await pdf.loadingTask.destroy();

// ---- a long review: at most two pages, the rest named ----
const many = Array.from({ length: 300 }, (_, i) => ({ text: `24 Dec 2026 21:${String(i % 60).padStart(2, '0')} WIB · Elfaza Athika (Admin) · Cloud ${i + 1} · page 1: please check the rebar spacing at grid A–C` }));
const long = await buildApprovedPdf(lib, { source: { kind: 'pdf', bytes: srcBytes }, stamps: [approved], record: { title: 'DOCUMENT LIFECYCLE RECORD', items: many, more: n => n + ' more entries are kept in ALSO.' } });
const lb = await lib.PDFDocument.load(long.bytes);
t('a long record stops at two pages', long.recordPages === RECORD_PAGES_MAX && lb.getPageCount() === 2 + RECORD_PAGES_MAX);
t('and says how many entries are kept in ALSO instead', long.truncated && long.shown < 300 && long.total === 300);
const lay = layoutRecord({ regular: await lb.embedFont(lib.StandardFonts.Helvetica), bold: await lb.embedFont(lib.StandardFonts.HelveticaBold) }, { title: 'X', items: many, more: n => n + ' more' });
t('no text in the record is under 9 pt (owner\'s rule)', lay.pages.flat().every(l => l.size >= 9) && lay.pages[lay.pages.length - 1].slice(-1)[0].text === (300 - lay.shown) + ' more');

// ---- a picture (JPG/PNG submission) becomes a one-page PDF with the stamp ----
const png = await (async () => { const c = createCanvas(400, 300), x = c.getContext('2d'); x.fillStyle = '#ccc'; x.fillRect(0, 0, 400, 300); return new Uint8Array(c.toBuffer('image/png')) })();
const img = await buildApprovedPdf(lib, { source: { kind: 'image', png, width: 300, height: 225 }, stamps: [{ ...approved, box: { x: 0.2, y: 0.05, w: 0.75, h: 0.35 } }], record: { title: 'DOCUMENT LIFECYCLE RECORD', items } });
const ib = await lib.PDFDocument.load(img.bytes);
t('a picture becomes a PDF page of its own size, then the record', ib.getPageCount() === 2 && Math.round(ib.getPage(0).getWidth()) === 300);

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
