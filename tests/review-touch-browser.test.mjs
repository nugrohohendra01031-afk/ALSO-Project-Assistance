// Real-browser touch test for the document review workspace (project-workspace-prototype.html).
// Runs Chromium with a touch screen at tablet size (landscape and portrait, deviceScaleFactor 2, isMobile) and
// sends real two-finger pinch and drag gestures through the browser's input pipeline (CDP Input.dispatchTouchEvent),
// the same path a finger on an Android tablet takes. It checks:
// - a pinch on the drawing zooms only the drawing, never the whole screen (visualViewport.scale stays 1),
//   in a normal browser tab and in the installed app (display-mode: standalone emulated);
// - the drawing zooms around the point between the fingers, and a two-finger drag pans it;
// - the tool rail and the comment panel keep their size;
// - markups (normalized 0-1 page coordinates) stay on the same spot of the drawing at every zoom;
// - one finger still draws with a markup tool, and a pinch that starts on a markup tool draws nothing;
// - the page is re-rendered sharp after the pinch (canvas pixels follow the zoom, capped, with a sharp detail layer);
// - panels: show/hide, pin (beside the drawing) or unpin (over the drawing), focus mode, remembered on the device.
// Needs: npm i --no-save playwright-core@1 pdf-lib@1.17.1 pdfjs-dist@6.5.438
// and a Chromium: CHROME=/path/to/chrome node tests/review-touch-browser.test.mjs
// (or `npx playwright install chromium` and leave CHROME unset).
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
    p.drawText('ALSO PINCH TEST SHEET', { x: 80, y: 60, size: 6, font });
  }
  return Buffer.from(await doc.save());
}
const pdfBytes = await makePdf();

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
const state = page => page.evaluate(() => {
  const r = el => { const e = typeof el === 'string' ? document.querySelector(el) : el; if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height } };
  const c = document.getElementById('reviewPdfCanvas');
  return { scale: window.visualViewport ? visualViewport.scale : 1, zoom: reviewEditor.zoom, frame: r('#reviewPageFrame'), panel: r('.review-canvas-panel'), tools: r('#reviewToolbox'), right: r('.review-right'), head: r('.review-head'), canvasPx: c ? c.width * c.height : 0, canvasW: c ? c.width : 0, cssW: c ? parseFloat(c.style.width) : 0, detail: (() => { const d = document.getElementById('reviewDetailCanvas'); return d && !d.hidden ? { w: d.width, cssW: parseFloat(d.style.width) } : null })(), markups: reviewEditor.markups.length };
});
// Where a page fraction is on screen now.
const at = (s, fx, fy) => [s.frame.x + fx * s.frame.w, s.frame.y + fy * s.frame.h];

for (const [label, width, height, standalone, theme] of [['tablet landscape, browser tab', 1280, 800, false, 'light'], ['tablet portrait, installed app', 800, 1280, true, 'dark']]) {
  const { ctx, page, cdp, errors } = await openReview({ width, height, standalone, theme });
  const tag = (width > height ? 'landscape-' : 'portrait-') + theme;
  await shot(page, tag + '-1-open');
  let s0 = await state(page);
  t(`${label}: review open, page drawn`, s0.frame && s0.frame.w > 200, JSON.stringify(s0.frame));
  // A pin at a known spot of the drawing, to check alignment after zooming.
  await page.evaluate(() => { reviewNewMarkup('pin', { x: 0.30, y: 0.40 }); reviewDrawMarkups() });
  const pinAt = () => page.evaluate(() => { const c = document.querySelector('#reviewOverlay [data-markup-id] circle'); const b = c.getBoundingClientRect(), f = document.getElementById('reviewPageFrame').getBoundingClientRect(); return { fx: (b.left + b.width / 2 - f.left) / f.width, fy: (b.top + b.height / 2 - f.top) / f.height } });

  // 1. Pinch out on the drawing.
  // Fingers over the drawing itself (left-centre of the sheet), so the zoomed page can be scrolled to keep that point still.
  const P = s0.panel, cx = s0.frame.x + s0.frame.w * 0.4, cy = Math.min(s0.frame.y + s0.frame.h * 0.4, P.y + P.h * 0.5);
  const fBefore = { fx: (cx - s0.frame.x) / s0.frame.w, fy: (cy - s0.frame.y) / s0.frame.h };
  await pinch(cdp, cx, cy, 120, 360);
  await settle(page);
  let s1 = await state(page);
  await shot(page, tag + '-2-pinched');
  t(`${label}: pinch does not zoom the whole screen`, Math.abs(s1.scale - 1) < 0.01, `(visualViewport.scale ${s1.scale})`);
  t(`${label}: pinch zooms the drawing`, s1.zoom > 2 && s1.frame.w > s0.frame.w * 2, `(zoom ${s0.zoom.toFixed(2)} -> ${s1.zoom.toFixed(2)}, width ${s0.frame.w.toFixed(0)} -> ${s1.frame.w.toFixed(0)})`);
  t(`${label}: tool rail keeps its size`, s1.tools && Math.abs(s1.tools.w - s0.tools.w) < 1 && Math.abs(s1.tools.x - s0.tools.x) < 1, JSON.stringify([s0.tools, s1.tools]));
  t(`${label}: review header keeps its size`, Math.abs(s1.head.h - s0.head.h) < 1 && Math.abs(s1.head.w - s0.head.w) < 1);
  const fAfter = { fx: (cx - s1.frame.x) / s1.frame.w, fy: (cy - s1.frame.y) / s1.frame.h };
  t(`${label}: zoom stays centred on the point between the fingers`, Math.abs(fAfter.fx - fBefore.fx) < 0.02 && Math.abs(fAfter.fy - fBefore.fy) < 0.02, JSON.stringify([fBefore, fAfter]));
  const pin1 = await pinAt();
  t(`${label}: pin stays on its spot of the drawing after zooming`, Math.abs(pin1.fx - 0.30) < 0.004 && Math.abs(pin1.fy - 0.40) < 0.004, JSON.stringify(pin1));
  t(`${label}: page re-rendered for the new zoom (sharp)`, s1.cssW > s0.cssW * 2 && (s1.canvasW >= s1.cssW * 1.5 || (s1.detail && s1.detail.w >= s1.detail.cssW * 1.9)), JSON.stringify({ before: [s0.canvasW, s0.cssW], after: [s1.canvasW, s1.cssW], detail: s1.detail }));
  t(`${label}: canvas memory capped`, s1.canvasPx <= 12.6e6, `(${(s1.canvasPx / 1e6).toFixed(1)} M px)`);

  // 2. Two-finger drag pans without zooming.
  await pinch(cdp, cx, cy, 200, 200, { dx: -150, dy: -100 });
  await settle(page);
  let s2 = await state(page);
  t(`${label}: two-finger drag pans the drawing`, Math.abs((s2.frame.x - s1.frame.x) + 150) < 12 && Math.abs((s2.frame.y - s1.frame.y) + 100) < 12 && Math.abs(s2.zoom - s1.zoom) < 0.02, JSON.stringify({ dx: s2.frame.x - s1.frame.x, dy: s2.frame.y - s1.frame.y, zoom: [s1.zoom, s2.zoom] }));

  // 3. Pinch in again.
  await pinch(cdp, cx, cy, 360, 120);
  await settle(page);
  let s3 = await state(page);
  t(`${label}: pinch in zooms the drawing back out`, s3.zoom < s2.zoom / 2 && Math.abs(s3.scale - 1) < 0.01, `(zoom ${s3.zoom.toFixed(2)})`);

  // 3b. Far zoom on a big sheet: the whole-page canvas stays within memory and a detail layer keeps the visible part sharp.
  await pinch(cdp, cx, cy, 80, 400);
  await settle(page);
  await page.waitForFunction(() => { const d = document.getElementById('reviewDetailCanvas'); return reviewEditor.capped && d && !d.hidden }, null, { timeout: 15000 }).catch(() => {});
  const sFar = await state(page);
  await shot(page, tag + '-3-far-zoom');
  t(`${label}: far zoom keeps the canvas within memory and the visible part sharp`, sFar.zoom > 4 && sFar.canvasPx <= 12.6e6 && sFar.detail && sFar.detail.w >= sFar.detail.cssW * 1.9 && Math.abs(sFar.scale - 1) < 0.01, JSON.stringify({ zoom: sFar.zoom, px: sFar.canvasPx, detail: sFar.detail }));
  const pinFar = await pinAt();
  t(`${label}: pin still on its spot at far zoom`, Math.abs(pinFar.fx - 0.30) < 0.002 && Math.abs(pinFar.fy - 0.40) < 0.002, JSON.stringify(pinFar));
  await page.evaluate(() => reviewZoom(0));
  await settle(page);
  s3 = await state(page);

  // 4. One finger still draws with a markup tool; a pinch that starts on the pen draws nothing.
  await page.evaluate(() => reviewSetTool('pen'));
  const before = (await state(page)).markups;
  await swipe(cdp, at(s3, 0.2, 0.3), at(s3, 0.35, 0.45));
  await sleep(200);
  t(`${label}: one finger draws a pen markup`, (await state(page)).markups === before + 1);
  await pinch(cdp, cx, cy, 150, 300);
  await settle(page);
  let s4 = await state(page);
  t(`${label}: pinch with the pen selected zooms and draws nothing`, s4.markups === before + 1 && s4.zoom > s3.zoom * 1.5 && Math.abs(s4.scale - 1) < 0.01, `(markups ${s4.markups}, zoom ${s4.zoom.toFixed(2)})`);
  await page.evaluate(() => reviewSetTool('pin'));
  await pinch(cdp, cx, cy, 300, 150);
  await settle(page);
  t(`${label}: pinch with the comment pin selected places no pin`, (await state(page)).markups === before + 1);
  const s5 = await state(page);
  await touch(cdp, 'touchStart', [at(s5, 0.5, 0.5)]); await touch(cdp, 'touchEnd', []);
  await sleep(200);
  t(`${label}: a one-finger tap still places a pin`, (await state(page)).markups === before + 2);
  await page.evaluate(() => reviewSetTool('select'));

  // 5. Pinch on the tool rail does not zoom the screen either.
  const tr = (await state(page)).tools;
  await pinch(cdp, tr.x + tr.w / 2, tr.y + tr.h / 2, 30, 80);
  await sleep(300);
  t(`${label}: pinch on the tool rail leaves the screen at normal size`, Math.abs((await state(page)).scale - 1) < 0.01);

  t(`${label}: no page script errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---- Panels: show/hide, pin/unpin, focus, remembered on the device ----------------------------------------
{
  const { ctx, page, errors } = await openReview({ width: 1280, height: 800 });
  const sh = () => page.evaluate(() => { const s = document.getElementById('reviewShell').classList; return { pages: s.contains('show-pages'), tools: s.contains('show-tools'), right: s.contains('show-right'), fPages: s.contains('float-pages'), fTools: s.contains('float-tools'), fRight: s.contains('float-right'), focus: s.contains('review-focus') } });
  let st = await state(page);
  const w0 = st.panel.w;
  await page.evaluate(() => reviewTogglePanel('right', true));
  await sleep(300);
  st = await state(page);
  const wDocked = st.panel.w;
  t('panels: a pinned comment panel sits beside the drawing (drawing narrower)', (await sh()).right && !(await sh()).fRight && wDocked < w0 + 1 && st.right.x >= st.panel.x + st.panel.w - 1, JSON.stringify({ w0, wDocked }));
  await page.evaluate(() => reviewTogglePin('right'));
  await sleep(300);
  st = await state(page);
  t('panels: unpinned comment panel floats over the drawing (drawing gets the full width)', (await sh()).fRight && st.panel.w > wDocked + 200 && st.right.x < st.panel.x + st.panel.w, JSON.stringify({ wDocked, now: st.panel.w }));
  await page.evaluate(() => { reviewTogglePanel('tools', false); reviewTogglePanel('left', false) });
  await sleep(300);
  st = await state(page);
  t('panels: tool rail and sheet list can be hidden', !(await sh()).tools && !(await sh()).pages && (!st.tools || st.tools.w === 0));
  await page.evaluate(() => reviewTogglePanel('tools', true));
  await page.evaluate(() => reviewTogglePin('tools'));
  await sleep(300);
  st = await state(page);
  await shot(page, 'panels-floating-tools-and-comments');
  t('panels: unpinned tool rail floats over the drawing', (await sh()).fTools && st.tools.x >= st.panel.x - 1 && st.tools.w > 0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('also.review.layout')));
  t('panels: choices remembered on this device', saved && saved.tools === true && saved.pages === false && saved.pinTools === false && saved.pinRight === false, JSON.stringify(saved));
  await page.evaluate(() => reviewToggleFocus(true));
  await sleep(300);
  st = await state(page);
  await shot(page, 'panels-focus');
  const exitBtn = await page.evaluate(() => { const b = document.getElementById('reviewFocusExit'); return b && !b.hidden && b.getBoundingClientRect().width > 0 });
  t('focus mode: only the drawing and one button to bring the panels back', (await sh()).focus && (!st.head || st.head.h === 0) && (!st.tools || st.tools.w === 0) && (!st.right || st.right.w === 0) && exitBtn && Math.abs(st.panel.w - 1280) < 2, JSON.stringify(st.panel));
  await page.evaluate(() => document.getElementById('reviewFocusExit').click());
  await sleep(300);
  t('focus mode: the button brings the panels back as they were', !(await sh()).focus && (await sh()).tools && (await sh()).fTools);
  t('panels: no page script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
  // Same device, next visit: the saved layout is used.
  const again = await openReview({ width: 1280, height: 800, prefs: saved });
  const s2 = await again.page.evaluate(() => { const s = document.getElementById('reviewShell').classList; return { pages: s.contains('show-pages'), tools: s.contains('show-tools'), fTools: s.contains('float-tools'), right: s.contains('show-right'), fRight: s.contains('float-right') } });
  t('panels: the next visit opens with the remembered layout', !s2.pages && s2.tools && s2.fTools && s2.fRight, JSON.stringify(s2));
  await again.ctx.close();
}

// ---- Phone: tool rail is the bottom row, pinch still zooms only the drawing ------------------------------
{
  const { ctx, page, cdp, errors } = await openReview({ width: 390, height: 844 });
  await shot(page, 'phone-open');
  const s0 = await state(page);
  const sw = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth));
  t('phone: nothing wider than the screen', sw <= 391, `(${sw} px)`);
  t('phone: the full tool row starts hidden (the favourite tools bar is there instead)', (!s0.tools || s0.tools.h === 0) && await page.evaluate(() => { const b = document.getElementById('reviewFav').getBoundingClientRect(); return b.width > 0 && b.height > 0 }), JSON.stringify(s0.tools));
  await page.evaluate(() => reviewTogglePanel('tools', true)); await sleep(150);
  const sT = await state(page);
  // Phones have no bottom tool row since d9c3f37 (2026-12-26, mobile simplification): the favourite tools bar and the ⋯ menu carry the tools.
  t('phone: the full tool row stays off on a phone; the favourite tools bar and the ⋯ menu are there instead', (!sT.tools || sT.tools.h === 0) && await page.evaluate(() => !!document.getElementById('reviewMoreBtn') && document.getElementById('reviewFav').getBoundingClientRect().width > 0), JSON.stringify([sT.tools, sT.panel]));
  await page.evaluate(() => reviewTogglePanel('tools', false)); await sleep(150);
  await pinch(cdp, s0.frame.x + s0.frame.w * 0.5, s0.frame.y + s0.frame.h * 0.5, 60, 180);
  await settle(page);
  const s1 = await state(page);
  t('phone: pinch zooms the drawing only', Math.abs(s1.scale - 1) < 0.01 && s1.zoom > 2, `(scale ${s1.scale}, zoom ${s1.zoom.toFixed(2)})`);
  t('phone: no page script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

await browser.close();
server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
