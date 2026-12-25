// Real-browser test (Chromium) of three review-workspace features the owner asked for on 2026-12-25:
// - Print gives the document exactly as submitted: each page on its own paper size (A1, A3, A4 here), no margin, no
//   border, no footer, no revision notes, no added words; only the markups on top. Checked by printing to PDF with the
//   page's own print rules (page.pdf, preferCSSPageSize) and reading the result back (pdf-lib, PDF.js).
// - Lasso: a loop drawn with a real finger deletes the markups inside it; one Undo brings them back.
// - Finger / Pen switch: in Pen mode a real stylus (CDP pointerType "pen") draws and one real finger moves the drawing.
// - A stamp is placed where the finger taps (like a rubber stamp), then confirmed or cancelled.
// - One stamp button (an icon) opens the list of stamps, on screen and big enough to tap.
// - Sheet panel: the document name stays inside it, thumbnails use the width, holding a page opens Duplicate etc.
// - Per-sheet review: a decision stamp on one sheet, the open-sheets count, Flatten from the placed stamp's box (finger and Pen).
// At tablet landscape and phone portrait sizes.
// Needs: npm i --no-save playwright-core@1 pdf-lib@1.17.1 pdfjs-dist@6.5.438 @napi-rs/canvas
// and a Chromium: CHROME=/path/to/chrome node tests/review-print-pen-browser.test.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = await import('playwright-core')) } catch (e) { ({ chromium } = await import('playwright')) }
const ROOT = normalize(join(dirname(fileURLToPath(import.meta.url)), '..'));
const PDFJS_DIR = dirname(require.resolve('pdfjs-dist/package.json'));
const CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/';

let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- A real multi-page drawing PDF (A1 landscape sheet + A3 + A4) with fine line work ----------------------
async function makePdf() {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (const sz of [[2384, 1684], [1190.55, 841.89], [595.28, 841.89]]) {
    const p = doc.addPage(sz);
    for (let x = 40; x < sz[0] - 40; x += 40) p.drawLine({ start: { x, y: 40 }, end: { x, y: sz[1] - 40 }, thickness: 0.4, color: rgb(0.2, 0.2, 0.2) });
    for (let y = 40; y < sz[1] - 40; y += 40) p.drawLine({ start: { x: 40, y }, end: { x: sz[0] - 40, y }, thickness: 0.4, color: rgb(0.2, 0.2, 0.2) });
    p.drawRectangle({ x: 60, y: sz[1] - 260, width: 200, height: 200, color: rgb(0, 0, 0) });
    p.drawText('ALSO PRINT TEST SHEET', { x: 80, y: 60, size: 6, font });
  }
  return Buffer.from(await doc.save());
}
const pdfBytes = await makePdf();
const SIZES = [[2384, 1684], [1190.55, 841.89], [595.28, 841.89]];

// ---- Static server for the repo -------------------------------------------------------------------------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const p = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end() }
  try { const b = await readFile(p); res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(b) } catch (e) { res.writeHead(404); res.end() }
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--disable-gpu'] });

// SHOTS=<folder> saves screenshots of each layout (both themes) for a visual check.
const SHOTS = process.env.SHOTS || '';
const shot = async (page, name) => { if (SHOTS) { await (await import('node:fs/promises')).mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, name + '.png') }) } };
async function openReview({ width, height, standalone = false, prefs = null, theme = 'light' }) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  // PDF.js from node_modules in place of the CDN; every other outside request (Firebase, fonts) is refused.
  await page.route('**/*', async route => {
    const u = route.request().url();
    if (u.startsWith(BASE)) return route.continue();
    if (u.startsWith(CDN)) { const f = join(PDFJS_DIR, u.slice(CDN.length).split('?')[0]); try { return route.fulfill({ body: await readFile(f), contentType: 'text/javascript' }) } catch (e) { return route.abort() } }
    return route.abort();
  });
  await page.addInitScript(({ standalone, prefs, theme }) => {
    localStorage.setItem('also.project-assistant.theme', theme);
    if (prefs) localStorage.setItem('also.review.layout', JSON.stringify(prefs));
    if (standalone) { const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q) }
    window.alsoProjectMembers = [{ uid: 'uH', name: 'Hendra', email: 'h@x.test', role: 'owner' }];
    window.alsoCurrentUser = { uid: 'uH', name: 'Hendra', email: 'h@x.test' };
    window.alsoCurrentProject = { id: 'P1', name: 'Rusun' };
    window.alsoChat = { canPost: () => true, syncCounts: () => {}, postReviewMention: async () => {} };
    window.confirm = () => true;
  }, { standalone, prefs, theme });
  await page.goto(BASE + '/project-workspace-prototype.html?project=P1');
  await page.waitForFunction(() => typeof window.ocdaUpload === 'function');
  await page.evaluate(() => { eval('current="documents";activeProject={id:"P1",name:"Rusun",description:"",memberUids:["uH"]};projects=[activeProject];ocdaRole="owner"'); render() });
  await page.waitForSelector('#ocdaFile', { state: 'attached' });
  await page.setInputFiles('#ocdaFile', { name: 'S-101 Site plan.pdf', mimeType: 'application/pdf', buffer: pdfBytes });
  await page.evaluate(() => { document.getElementById('ocdaTitle').value = 'S-101 Site plan'; document.getElementById('ocdaRevision').value = 'A'; ocdaUpload() });
  await page.waitForFunction(() => window.reviewEditor && reviewEditor.pdf && reviewEditor.pageWidth > 0 && !reviewEditor.renderTask, null, { timeout: 30000 });
  await sleep(400);
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, cdp, errors };
}

// Real touch input through the browser (not synthetic DOM events).
async function touch(cdp, type, points) { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ x: p[0], y: p[1], id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) }) }
async function pinch(cdp, cx, cy, d0, d1, { steps = 12, dx = 0, dy = 0 } = {}) {
  const pts = (d, ox, oy) => [[cx + ox - d / 2, cy + oy], [cx + ox + d / 2, cy + oy]];
  await touch(cdp, 'touchStart', [pts(d0, 0, 0)[0]]);
  await sleep(30);
  await touch(cdp, 'touchStart', pts(d0, 0, 0));
  for (let i = 1; i <= steps; i++) { await touch(cdp, 'touchMove', pts(d0 + (d1 - d0) * i / steps, dx * i / steps, dy * i / steps)); await sleep(16) }
  await touch(cdp, 'touchEnd', []);
}
async function swipe(cdp, a, b, steps = 10) {
  await touch(cdp, 'touchStart', [a]);
  for (let i = 1; i <= steps; i++) { await touch(cdp, 'touchMove', [[a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps]]); await sleep(16) }
  await touch(cdp, 'touchEnd', []);
}
const settle = page => page.waitForFunction(() => !reviewEditor.renderTask && !reviewEditor.pinch && !document.getElementById('reviewPageFrame').style.transform, null, { timeout: 20000 }).then(() => sleep(300));
const frame = page => page.evaluate(() => { const b = document.getElementById('reviewPageFrame').getBoundingClientRect(), s = document.getElementById('reviewPageScroll'); return { x: b.left, y: b.top, w: b.width, h: b.height, sl: s.scrollLeft, st: s.scrollTop } });
const at = (f, fx, fy) => [f.x + fx * f.w, f.y + fy * f.h];
const count = page => page.evaluate(() => reviewEditor.markups.length);
async function pen(cdp, pts) {
  const ev = (type, p) => cdp.send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  await ev('mousePressed', pts[0]); for (const p of pts.slice(1)) { await ev('mouseMoved', p); await sleep(16) } await ev('mouseReleased', pts[pts.length - 1]);
}

// ---- 1. Print as submitted -------------------------------------------------------------------------------------
{
  const { ctx, page, errors } = await openReview({ width: 1280, height: 800 });
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++ }; reviewNewMarkup('pin', { x: 0.5, y: 0.5 }); reviewNewMarkup('cloud', { x: 0.6, y: 0.2, x2: 0.8, y2: 0.35 }); reviewDrawMarkups() });
  await page.evaluate(() => reviewPrint());
  await page.waitForFunction(() => window.__printed === 1 && document.getElementById('reviewPrintSheet'), null, { timeout: 60000 });
  const info = await page.evaluate(() => ({ pages: document.querySelectorAll('#reviewPrintSheet .rp-page').length, css: (document.getElementById('reviewPrintPages') || {}).textContent || '', notes: !!document.querySelector('#reviewPrintSheet .rp-notes, #reviewPrintSheet .rp-foot') }));
  t('Print prepares the three pages and nothing else', info.pages === 3 && !info.notes, JSON.stringify(info).slice(0, 300));
  await page.emulateMedia({ media: 'print' });
  const out = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const doc = await PDFDocument.load(out);
  const got = doc.getPages().map(p => [p.getWidth(), p.getHeight()]);
  t('printed: one paper page per drawing page, nothing more', got.length === 3, JSON.stringify(got));
  t('printed: each page on its own paper size (A1, A3, A4)', got.length === 3 && got.every((g, i) => Math.abs(g[0] - SIZES[i][0]) < 2 && Math.abs(g[1] - SIZES[i][1]) < 2), JSON.stringify(got));
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { createCanvas } = await import('@napi-rs/canvas');
  const pd = await pdfjs.getDocument({ data: new Uint8Array(out), standardFontDataUrl: PDFJS_DIR + '/standard_fonts/' }).promise;
  const words = [];
  for (let n = 1; n <= pd.numPages; n++) words.push((await (await pd.getPage(n)).getTextContent()).items.map(x => x.str).join('').trim());
  t('printed: not a single word added (page 1 carries only its pin number; the cloud with no comment gets no "Cloud · Open" label)', words[0] === '1' && words[1] === '' && words[2] === '', JSON.stringify(words));
  const p1 = await pd.getPage(1), v = p1.getViewport({ scale: 0.25 }), c = createCanvas(Math.ceil(v.width), Math.ceil(v.height)), cx = c.getContext('2d');
  cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); await p1.render({ canvasContext: cx, canvas: c, viewport: v }).promise;
  const px = (fx, fy) => cx.getImageData(Math.floor(fx * c.width), Math.floor(fy * c.height), 1, 1).data;
  const blk = px(160 / 2384, 160 / 1684), red = px(0.6, 0.275);
  t('printed: the drawing fills the paper edge to edge, at its place (no margin, no border)', blk[0] < 60 && blk[1] < 60 && blk[2] < 60, JSON.stringify([...blk]));
  const edge = px(10 / 2384, 0.5);
  t('printed: nothing is drawn around the page', edge[0] > 200 && edge[1] > 200 && edge[2] > 200, JSON.stringify([...edge]));
  await pd.loadingTask.destroy();
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await sleep(800);
  t('after printing the print pages are removed', await page.evaluate(() => !document.getElementById('reviewPrintSheet') && !document.getElementById('reviewPrintPages')));
  t('print: no page script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---- 2. Lasso, Finger / Pen, placing a stamp: tablet landscape and phone portrait ----------------------------------
for (const [label, width, height] of [['tablet landscape', 1280, 800], ['phone portrait', 390, 844]]) {
  const { ctx, page, cdp, errors } = await openReview({ width, height });
  await page.evaluate(() => { localStorage.removeItem('also.review.input'); window.__types = []; document.addEventListener('pointerdown', e => window.__types.push(e.pointerType), true) });
  await page.evaluate(() => { reviewNewMarkup('pin', { x: 0.3, y: 0.3 }); reviewNewMarkup('arrow', { x: 0.35, y: 0.35, x2: 0.4, y2: 0.42 }); reviewNewMarkup('cloud', { x: 0.7, y: 0.6, x2: 0.85, y2: 0.75 }); reviewDrawMarkups(); reviewClosePop && reviewClosePop() });
  let f = await frame(page);
  // Lasso with one finger (Finger mode)
  await page.evaluate(() => reviewSetTool('lasso'));
  const ring = [[0.2, 0.2], [0.5, 0.2], [0.5, 0.5], [0.2, 0.5], [0.2, 0.22]].map(p => at(f, ...p));
  await touch(cdp, 'touchStart', [ring[0]]); for (const p of ring.slice(1)) { for (let i = 1; i <= 6; i++) { await touch(cdp, 'touchMove', [p]); } await sleep(20) } await touch(cdp, 'touchEnd', []);
  await sleep(200);
  t(`${label}: a finger lasso deletes the pin and the arrow inside it, not the cloud`, await page.evaluate(() => reviewEditor.markups.map(m => m.kind).join()) === 'cloud', await page.evaluate(() => reviewEditor.markups.map(m => m.kind).join()));
  await page.evaluate(() => reviewUndo());
  t(`${label}: one Undo brings both back`, await count(page) === 3);
  // Pen mode: a finger moves the drawing, the stylus draws
  await page.evaluate(() => { reviewSetInput('pen'); reviewSetTool('pen'); reviewZoom(1); reviewZoom(1); reviewZoom(1) });
  await settle(page);
  f = await frame(page);
  const sc = await frame(page);
  const vw = await page.evaluate(() => { const s = document.getElementById('reviewPageScroll').getBoundingClientRect(); return { x: s.left, y: s.top, w: s.width, h: s.height } });
  const mid = [vw.x + vw.w * 0.5, vw.y + vw.h * 0.5];
  await touch(cdp, 'touchStart', [mid]); for (let i = 1; i <= 10; i++) { await touch(cdp, 'touchMove', [[mid[0] - i * 12, mid[1] - i * 8]]); await sleep(16) } await touch(cdp, 'touchEnd', []);
  await sleep(200);
  const sc2 = await frame(page);
  t(`${label}: in Pen mode one finger moves the drawing and draws nothing`, await count(page) === 3 && (sc2.sl > sc.sl + 40 || sc2.st > sc.st + 30), JSON.stringify({ before: [sc.sl, sc.st], after: [sc2.sl, sc2.st] }));
  f = await frame(page);
  const a = [vw.x + vw.w * 0.4, vw.y + vw.h * 0.4];
  await pen(cdp, Array.from({ length: 8 }, (_, i) => [a[0] + i * 8, a[1] + i * 5]));
  await sleep(200);
  const types = await page.evaluate(() => window.__types);
  t(`${label}: in Pen mode the stylus draws`, await count(page) === 4 && await page.evaluate(() => reviewEditor.markups.at(-1).kind) === 'pen', JSON.stringify(types));
  t(`${label}: the browser reports the stylus as a pen`, types.includes('pen'), JSON.stringify(types));
  await page.evaluate(() => { reviewSetInput('finger'); reviewZoom(0) });
  await settle(page);
  f = await frame(page);
  await touch(cdp, 'touchStart', [at(f, 0.1, 0.8)]); for (let i = 1; i <= 8; i++) { await touch(cdp, 'touchMove', [at(f, 0.1 + i * 0.01, 0.8 + i * 0.005)]); await sleep(16) } await touch(cdp, 'touchEnd', []);
  await sleep(200);
  t(`${label}: back in Finger mode a finger draws`, await count(page) === 5);
  // A placed cloud: a finger tap on its line picks it, one finger drags it (owner, 2026-12-25)
  await page.evaluate(() => reviewSetTool('select'));
  await settle(page);
  const cl = () => page.evaluate(() => { const m = reviewEditor.markups.find(x => x.kind === 'cloud'); return m && { x: m.geometry.x, y: m.geometry.y, sel: reviewEditor.selectedMarkupId === m.id } });
  // A point on the cloud's line in the middle of its top edge, away from the corner handles.
  const onCloud = () => page.evaluate(() => { const m = reviewEditor.markups.find(x => x.kind === 'cloud'), p = document.querySelector(`#reviewOverlay [data-markup-id="${m.id}"] path.review-shape`), L = p.getTotalLength(), g = m.geometry, tx = (g.x + g.x2) / 2 * reviewEditor.pageWidth, ty = Math.min(g.y, g.y2) * reviewEditor.pageHeight; let best = null; for (let i = 0; i <= 400; i++) { const q = p.getPointAtLength(L * i / 400), d = Math.hypot(q.x - tx, q.y - ty); if (!best || d < best.d) best = { d, q } } const q = best.q, c = p.getScreenCTM(); return [c.a * q.x + c.c * q.y + c.e, c.b * q.x + c.d * q.y + c.f] });
  const c0 = await cl(), tapAt = await onCloud();
  await touch(cdp, 'touchStart', [tapAt]); await touch(cdp, 'touchEnd', []); await sleep(350);
  t(`${label}: a finger tap on a cloud's line picks it and shows its handles`, (await cl()).sel && await page.evaluate(() => document.querySelectorAll('#reviewOverlay [data-sel-ui] [data-handle]').length === 5), JSON.stringify(tapAt));
  f = await frame(page);
  const dragAt = await onCloud();
  const hitDesc = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); if (!e) return 'none'; const a = e.closest('[id]'); return e.tagName + '.' + (e.getAttribute('class') || '') + ' in #' + (a && a.id) + ' touchAction=' + document.getElementById('reviewOverlay').style.touchAction }, dragAt);
  await touch(cdp, 'touchStart', [dragAt]); for (let i = 1; i <= 10; i++) { await touch(cdp, 'touchMove', [[dragAt[0] - i * f.w * 0.008, dragAt[1] - i * f.h * 0.004]]); await sleep(16) } await touch(cdp, 'touchEnd', []);
  await sleep(350);
  const c2 = await cl(), f2 = await frame(page);
  t(`${label}: one finger drags the picked cloud, and the page stays put`, Math.abs(c2.x - (c0.x - 0.08)) < 0.012 && Math.abs(c2.y - (c0.y - 0.04)) < 0.012 && f2.sl === f.sl && f2.st === f.st && Math.abs(f2.x - f.x) < 1 && Math.abs(f2.y - f.y) < 1, JSON.stringify({ c0, c2, hitDesc, dragAt, f: [f.x, f.y, f.sl, f.st], f2: [f2.x, f2.y, f2.sl, f2.st] }));
  await page.evaluate(() => { reviewUndo(); reviewClosePop(); reviewSetTool('pin'); reviewSetTool('select') });
  t(`${label}: Undo puts the cloud back`, Math.abs((await cl()).x - c0.x) < 1e-9);
  // The label typing bar stays on screen when zoomed in (owner's tablet screenshot, 2026-12-25)
  const tb = await page.evaluate(async () => { const m = reviewEditor.markups.find(x => x.kind === 'cloud'); Object.assign(m.geometry, { cx: 0.97, cy: 0.12, label: 'Check the column grid at the right edge of the sheet' }); reviewZoom(1); reviewZoom(1); reviewZoom(1); await new Promise(r => setTimeout(r, 900)); reviewSetTool('select'); reviewDrawMarkups(); const sc = document.getElementById('reviewPageScroll'), n = document.querySelector(`#reviewOverlay [data-markup-id="${m.id}"] .review-callout`); if (n) { const r = n.getBoundingClientRect(), v = sc.getBoundingClientRect(); sc.scrollLeft += r.left - v.left - v.width * 0.6 } await new Promise(r => setTimeout(r, 300)); reviewStartTextEdit(m.id); const i = document.getElementById('reviewTextEdit'); if (!i) return null; const b = i.getBoundingClientRect(); return { l: b.left, r: b.right, w: b.width, vw: innerWidth } });
  t(`${label}: the label typing bar stays inside the screen when zoomed in`, tb && tb.l >= 0 && tb.r <= tb.vw && tb.w >= 140, JSON.stringify(tb));
  await page.evaluate(() => { reviewEndTextEdit(false); reviewZoom(0) });
  await settle(page);
  const fold = await page.evaluate(async () => { reviewFavFold(true); await new Promise(r => setTimeout(r, 150)); const el = document.getElementById('reviewFav'), mi = el && el.querySelector('.review-fav-mini'); if (!mi) return null; const a = el.getBoundingClientRect(), b = mi.getBoundingClientRect(), rr = getComputedStyle(mi).borderTopLeftRadius; const out = { box: [Math.round(a.width), Math.round(a.height)], btn: [Math.round(b.width), Math.round(b.height)], radius: rr, inside: b.left >= a.left - 0.5 && b.right <= a.right + 0.5 && b.top >= a.top - 0.5 && b.bottom <= a.bottom + 0.5 }; reviewFavFold(false); return out });
  t(`${label}: the folded tool bar is one full round button, nothing cut off`, fold && fold.box[0] === fold.box[1] && fold.inside && (fold.radius === '50%' || parseFloat(fold.radius) >= fold.btn[0] / 2 - 1), JSON.stringify(fold));
  // A stamp is placed where the finger taps
  await page.evaluate(() => { reviewSetTool('select'); reviewStampStart('approved') });
  await page.waitForSelector('#reviewStampPlace');
  f = await frame(page);
  await touch(cdp, 'touchStart', [at(f, 0.5, 0.6)]); await touch(cdp, 'touchEnd', []);
  await sleep(150);
  const pl = await page.evaluate(() => { const p = reviewEditor.placing; return p && { cx: p.x + p.w / 2, cy: p.y + p.h / 2 } });
  t(`${label}: the stamp goes where the finger taps`, pl && Math.abs(pl.cx - 0.5) < 0.02 && Math.abs(pl.cy - 0.6) < 0.02, JSON.stringify(pl));
  t(`${label}: the place bar is on screen`, await page.evaluate(() => { const b = document.getElementById('reviewStampPlace').getBoundingClientRect(); return b.width > 100 && b.bottom <= innerHeight && b.top >= 0 }));
  await page.evaluate(() => reviewStampCancel());
  t(`${label}: Cancel puts no stamp on the document`, await page.evaluate(() => !reviewEditor.placing && !reviewEditor.markups.some(m => m.kind === 'stamp')));
  // One stamp button with the list of stamps (owner, 2026-12-25), opened with a real finger tap
  await page.evaluate(() => { window.__realDocs = window.alsoDocs; window.alsoDocs = { role: () => 'owner' }; Object.assign(reviewEditor.record, { shared: true, localOnly: false, driveFileId: 'F-TEST', status: 'shared', ownerUid: 'uC' }); reviewRefreshStampBar() });
  const sb = await page.evaluate(() => { const b = document.getElementById('reviewStampBtn'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, text: b.textContent.trim(), other: document.querySelectorAll('#reviewStampBar button').length } });
  t(`${label}: one stamp button, an icon only, in the header`, sb && sb.w > 20 && sb.w <= 48 && sb.text === '' && sb.other === 1, JSON.stringify(sb));
  if (sb) { await touch(cdp, 'touchStart', [[sb.x, sb.y]]); await touch(cdp, 'touchEnd', []) }
  await sleep(250);
  const menu = await page.evaluate(() => { const m = document.getElementById('reviewStampMenu'); if (!m) return null; const r = m.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, items: [...m.querySelectorAll('[data-review-stamp]')].map(b => b.dataset.reviewStamp), vw: innerWidth, vh: innerHeight } });
  t(`${label}: a tap opens the list of stamps, fully on screen`, menu && menu.left >= 0 && menu.right <= menu.vw && menu.top >= 0 && menu.bottom <= menu.vh, JSON.stringify(menu));
  const look = await page.evaluate(() => { const hs = [...document.querySelectorAll('#reviewStampMenu .review-stamp-menu-head')].map(h => { const c = getComputedStyle(h); return { w: Number(c.fontWeight), fs: parseFloat(c.fontSize) } }), r = document.querySelector('#reviewStampMenu [data-stamp-remaining]'), rc = r && getComputedStyle(r), hd = document.querySelector('.review-head').getBoundingClientRect(), m = document.getElementById('reviewStampMenu').getBoundingClientRect(); return { hs, rem: r && { border: parseFloat(rc.borderTopWidth), h: r.getBoundingClientRect().height }, below: m.top >= hd.bottom } });
  t(`${label}: the stamp list's section headings are bold and readable (12 px or more)`, look.hs.length >= 2 && look.hs.every(h => h.w >= 700 && h.fs >= 12), JSON.stringify(look.hs));
  t(`${label}: "Stamp remaining sheets" is a real button (bordered, 44 px or taller)`, look.rem && look.rem.border >= 1 && look.rem.h >= 44, JSON.stringify(look.rem));
  t(`${label}: the stamp list opens below the header bar, not under it`, look.below);
  t(`${label}: the Owner's list: four sheet decisions, then four document marks`, menu && menu.items.join() === 'approved,approved_as_noted,revise_resubmit,rejected,draft,for_review,under_review,for_construction', menu && menu.items.join());
  const item = await page.evaluate(() => { const b = document.querySelector('#reviewStampMenu [data-review-stamp="for_construction"]'); if (!b) return null; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height } });
  t(`${label}: each stamp in the list is big enough to tap (40 px or more)`, item && item.h >= 40, JSON.stringify(item));
  if (item) { await touch(cdp, 'touchStart', [[item.x, item.y]]); await touch(cdp, 'touchEnd', []) }
  await sleep(250);
  t(`${label}: tapping FOR CONSTRUCTION closes the list and starts placing that stamp`, await page.evaluate(() => !document.getElementById('reviewStampMenu') && reviewEditor.placing && reviewEditor.placing.type === 'for_construction' && /FOR CONSTRUCTION/.test(document.getElementById('reviewStampPlace').textContent)));
  await page.evaluate(() => reviewStampCancel());
  // Per-sheet review (owner's plan, 2026-12-25): a decision goes on one sheet; the header counts the open sheets;
  // a tap on the placed stamp opens its box with Delete and Flatten; a flattened stamp shows the Flatten mark and can't be moved.
  const bar0 = await page.evaluate(() => { const b = document.getElementById('reviewCloseBar'), c = b && b.querySelector('.review-sheet-chip'); if (!c) return null; const r = c.getBoundingClientRect(); return { text: c.textContent.trim(), fs: parseFloat(getComputedStyle(c).fontSize), l: r.left, r: r.right, vw: innerWidth } });
  t(`${label}: the header counts the sheets still open, readable and on screen`, bar0 && /^3 \/ 3 open$/.test(bar0.text) && bar0.fs >= 11 && bar0.l >= 0 && bar0.r <= bar0.vw, JSON.stringify(bar0));
  await page.evaluate(() => { reviewGoPage(1); reviewStampStart('approved') });
  await page.waitForSelector('#reviewStampPlace');
  f = await frame(page);
  await touch(cdp, 'touchStart', [at(f, 0.5, 0.5)]); await touch(cdp, 'touchEnd', []); await sleep(150);
  await page.evaluate(() => document.querySelector('#reviewStampPlace [data-stamp-confirm]').click());
  await sleep(300);
  const st = await page.evaluate(() => { const m = reviewEditor.markups.find(x => x.kind === 'stamp'); return m && { id: m.id, page: m.pageIndex, sheet: m.geometry.sheet, stage: m.geometry.stage, chip: (document.querySelector('#reviewCloseBar .review-sheet-chip') || {}).textContent || '', badge: !!document.querySelector('#reviewThumbs .review-thumb-dec') } });
  t(`${label}: APPROVED goes on sheet 1 only, as the Owner's decision; the count drops`, st && st.page === 0 && st.sheet && st.stage === 'owner' && /2 \/ 3 open/.test(st.chip), JSON.stringify(st));
  await page.evaluate(() => reviewSetTool('select'));
  await settle(page);
  const sc0 = await page.evaluate(id => { const r = document.querySelector(`#reviewOverlay [data-markup-id="${id}"] rect.review-stamp`).getBoundingClientRect(); return [r.left + r.width * 0.5, r.top + r.height * 0.5] }, st.id);
  await touch(cdp, 'touchStart', [sc0]); await touch(cdp, 'touchEnd', []); await sleep(350);
  const pop = await page.evaluate(() => { const p = document.getElementById('reviewPop'); if (!p) return null; const f = p.querySelector('[data-pop-act="flatten"]'), d = p.querySelector('[data-pop-act="delete"]'), r = p.getBoundingClientRect(), fr = f && f.getBoundingClientRect(); return { flatten: !!f, del: !!d, l: r.left, r: r.right, t: r.top, b: r.bottom, fw: fr && fr.width, fh: fr && fr.height, fx: fr && fr.left + fr.width / 2, fy: fr && fr.top + fr.height / 2, vw: innerWidth, vh: innerHeight } });
  t(`${label}: a finger tap on the placed stamp opens its box with Delete and Flatten, on screen`, pop && pop.flatten && pop.del && pop.l >= 0 && pop.r <= pop.vw && pop.t >= 0 && pop.b <= pop.vh, JSON.stringify(pop));
  t(`${label}: the Flatten button is big enough to tap (32 px or more)`, pop && pop.fw >= 32 && pop.fh >= 32, JSON.stringify(pop && [pop.fw, pop.fh]));
  if (pop) { await touch(cdp, 'touchStart', [[pop.fx, pop.fy]]); await touch(cdp, 'touchEnd', []) }
  await sleep(300);
  const fl = await page.evaluate(id => { const m = reviewEditor.markups.find(x => x.id === id); return { flat: !!(m && m.geometry.flat), lock: !!document.querySelector(`#reviewOverlay [data-markup-id="${id}"] [data-flat]`), x: m && m.geometry.x } }, st.id);
  t(`${label}: after the confirmation the stamp is flattened and shows the Flatten mark`, fl.flat && fl.lock, JSON.stringify(fl));
  await touch(cdp, 'touchStart', [sc0]); for (let i = 1; i <= 8; i++) { await touch(cdp, 'touchMove', [[sc0[0] - i * 6, sc0[1] - i * 4]]); await sleep(16) } await touch(cdp, 'touchEnd', []); await sleep(300);
  t(`${label}: a flattened stamp can't be dragged`, await page.evaluate(([id, x]) => reviewEditor.markups.find(m => m.id === id).geometry.x === x, [st.id, fl.x]));
  await page.evaluate(() => { reviewSetInput('pen'); reviewClosePop() });
  const tick = await page.evaluate(() => { const r = document.querySelector('#reviewOverlay [data-flat]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] });
  await pen(cdp, [tick, tick]); await sleep(300);
  t(`${label}: in Pen mode a stylus tap on the flattened stamp opens its box: no Delete, no Flatten`, await page.evaluate(() => { const p = document.getElementById('reviewPop'); return !!p && !p.querySelector('[data-pop-act="delete"]') && !p.querySelector('[data-pop-act="flatten"]') }));
  await page.evaluate(() => { reviewSetInput('finger'); reviewClosePop(); reviewGoPage(1); window.alsoDocs = window.__realDocs; Object.assign(reviewEditor.record, { shared: false, localOnly: true }); reviewRefreshStampBar() });
  // Sheet panel: clean thumbnails, one panel-level Duplicate action, touch drag reordering.
  await page.evaluate(() => reviewTogglePanel('left', true));
  await sleep(500);
  const sp = await page.evaluate(() => { const r = e => { const b = (typeof e === 'string' ? document.querySelector(e) : e).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width } };
    const th = [...document.querySelectorAll('#reviewThumbs .review-thumb')]; const cs = getComputedStyle(document.getElementById('reviewDocSelect'));
    return { css: [cs.width, cs.maxWidth, cs.minWidth, cs.boxSizing].join(' '), panel: r('#reviewSheetsPanel'), sel: r('#reviewDocSelect'), wrap: r('.review-docwrap'), cards: th.map(r), images: th.map(x=>r(x.querySelector('canvas,.review-thumb-blank'))), menus: th.map(x=>!!x.querySelector('button,[data-page-menu],[data-page-act]')), duplicate: !!document.querySelector('.review-duplicate-sheet svg'), remove: !!document.querySelector('.review-delete-sheet svg'), vw: innerWidth } });
  t(`${label}: the document name box stays inside the page panel`, sp.sel.r <= sp.panel.r + 0.5 && sp.sel.l >= sp.panel.l - 0.5, JSON.stringify([sp.sel, sp.wrap, sp.panel, sp.css]));
  t(`${label}: page thumbnails use the card width`, sp.images.every((img,i)=>img.w >= sp.cards[i].w * 0.85), JSON.stringify([sp.images, sp.cards]));
  t(`${label}: thumbnails have no per-page menus or action buttons`, sp.menus.length === 3 && sp.menus.every(x=>!x));
  t(`${label}: compact Duplicate Page and Delete Page icons are available in the panel header`, sp.duplicate && sp.remove);
  if (width < 760) t(`${label}: on a phone the panel takes about half the screen at most`, sp.panel.w <= sp.vw * 0.52 + 1, JSON.stringify([sp.panel.w, sp.vw]));
  const before = await page.evaluate(() => reviewPageCountNow());
  await page.evaluate(() => document.querySelector('.review-duplicate-sheet').click());
  await sleep(500);
  t(`${label}: the panel Duplicate action adds a copy of the current page`, await page.evaluate(() => reviewPageCountNow()) === before + 1 && await page.evaluate(() => !!document.querySelector('#reviewThumbs .review-thumb-copy')));
  t(`${label}: delete icon is enabled for the selected duplicate`, await page.evaluate(() => !document.querySelector('.review-delete-sheet').disabled));
  await page.evaluate(() => document.querySelector('.review-delete-sheet').click()); await sleep(300);
  t(`${label}: delete icon removes the selected duplicate`, await page.evaluate(() => reviewPageCountNow()) === before);
  await page.evaluate(() => reviewUndo()); await sleep(300);
  t(`${label}: Undo restores the deleted duplicate`, await page.evaluate(() => reviewPageCountNow()) === before + 1);
  await page.evaluate(() => document.querySelector('.review-delete-sheet').click());
  await sleep(300);
  t(`${label}: cleanup removes the restored test copy`, await page.evaluate(() => reviewPageCountNow()) === before);
  await sleep(350);
  const cards = await page.evaluate(() => [...document.querySelectorAll('#reviewThumbs .review-thumb')].map(x=>{const r=x.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}));
  await touch(cdp, 'touchStart', [cards[2]]); await sleep(300);
  await swipe(cdp, cards[2], cards[0], 12); await sleep(700);
  t(`${label}: long-press and drag reorders a page on touch`, await page.evaluate(() => [...document.querySelectorAll('#reviewThumbs .review-thumb')].map(x=>x.dataset.page).join() === '3,1,2'), JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('#reviewThumbs .review-thumb')].map(x=>x.dataset.page))));
  t(`${label}: no page script errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

await browser.close();
server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
