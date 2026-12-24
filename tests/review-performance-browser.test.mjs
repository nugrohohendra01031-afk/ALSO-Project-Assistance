// Speed of the document review workspace in a real Chromium, on a heavy drawing set, at tablet size with the CPU
// slowed 4x (roughly a mid-range Android tablet). Prints the numbers so two builds can be compared:
//   LABEL=this-PR node tests/review-performance-browser.test.mjs
//   PAGE=_bench_main.html LABEL=main node tests/review-performance-browser.test.mjs   (main's page saved beside it)
// Measured:
// - open: from Open to the page on screen, and to the sharp page; main-thread blocking (long tasks) in the 6 s after;
// - reopen in a new visit (same browser storage): same numbers;
// - page change to the next page and back;
// - a two-finger pinch 0.3 s after opening: the longest gap between screen frames while the fingers move;
// - a 120-point pen stroke: the longest gap between screen frames, and main-thread blocking.
// Checks (this build only, PAGE not set): reopening shows the stored page picture, going back to a page is instant,
// and the page is drawn in PDF.js's renderer worker.
// Needs: npm i --no-save playwright@1 pdf-lib@1.17.1 pdfjs-dist@6.5.438 and a Chromium (npx playwright install chromium).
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
const PAGE = process.env.PAGE || 'project-workspace-prototype.html', LABEL = process.env.LABEL || PAGE, CHECK = !process.env.PAGE;
const THROTTLE = Number(process.env.CPU || 4);
let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- A heavy CAD-like drawing set: 8 A1 sheets, each ~20 000 drawing operations (grid, rooms, hatching, arcs, 1 800 labels).
async function makePdf(pages = 8) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < pages; n++) {
    const W = 2384, H = 1684, p = doc.addPage([W, H]), ops = [], L = (x1, y1, x2, y2) => ops.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l`);
    ops.push('q 0.25 w 0.3 0.3 0.3 RG');
    for (let x = 60; x < W - 60; x += 12) L(x, 60, x, H - 60);
    for (let y = 60; y < H - 60; y += 12) L(60, y, W - 60, y);
    ops.push('S 0.9 w 0 0 0 RG');
    for (let i = 0; i < 2500; i++) ops.push(`${(100 + rnd() * (W - 300)).toFixed(2)} ${(100 + rnd() * (H - 300)).toFixed(2)} ${(20 + rnd() * 160).toFixed(2)} ${(20 + rnd() * 120).toFixed(2)} re`);
    ops.push('S 0.15 w 0.4 0.4 0.4 RG');
    for (let i = 0; i < 400; i++) { const x = 100 + rnd() * (W - 400), y = 100 + rnd() * (H - 400); for (let k = 0; k < 30; k++) L(x + k * 4, y, x + k * 4 + 40, y + 40) }
    ops.push('S 0.5 w 0 0 0.6 RG');
    for (let i = 0; i < 1500; i++) { const x = 100 + rnd() * (W - 300), y = 100 + rnd() * (H - 300), r = 3 + rnd() * 20, c = r * 0.5523; ops.push(`${(x + r).toFixed(2)} ${y.toFixed(2)} m ${(x + r).toFixed(2)} ${(y + c).toFixed(2)} ${(x + c).toFixed(2)} ${(y + r).toFixed(2)} ${x.toFixed(2)} ${(y + r).toFixed(2)} c ${(x - c).toFixed(2)} ${(y + r).toFixed(2)} ${(x - r).toFixed(2)} ${(y + c).toFixed(2)} ${(x - r).toFixed(2)} ${y.toFixed(2)} c`) }
    ops.push('S Q');
    p.node.addContentStream(doc.context.register(doc.context.flateStream(ops.join('\n'))));
    for (let i = 0; i < 1800; i++) p.drawText('D-' + Math.floor(rnd() * 9999) + ' 6000', { x: 100 + rnd() * (W - 300), y: 100 + rnd() * (H - 300), size: 4 + rnd() * 4, font, color: rgb(0, 0, 0) });
    p.drawText(`SHEET S-${String(n + 1).padStart(3, '0')}  STRUCTURAL PLAN`, { x: W - 700, y: 90, size: 28, font });
  }
  return Buffer.from(await doc.save());
}
const pdfBytes = await makePdf();

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const p = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end() }
  try { const b = await readFile(p); res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(b) } catch (e) { res.writeHead(404); res.end() }
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.route('**/*', async route => {
  const u = route.request().url();
  if (u.startsWith(BASE)) return route.continue();
  if (u.startsWith(CDN)) { const f = join(PDFJS_DIR, u.slice(CDN.length).split('?')[0]); try { return route.fulfill({ body: await readFile(f), contentType: f.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream' }) } catch (e) { return route.abort() } }
  return route.abort();
});
await ctx.addInitScript(() => {
  window.alsoProjectMembers = [{ uid: 'uH', name: 'Hendra', email: 'h@x.test', role: 'owner' }];
  window.alsoCurrentUser = { uid: 'uH', name: 'Hendra', email: 'h@x.test' };
  window.alsoCurrentProject = { id: 'P1', name: 'Rusun' };
  window.alsoChat = { canPost: () => true, syncCounts: () => {}, postReviewMention: async () => {} };
  window.confirm = () => true;
  // Main-thread blocking: long tasks (over 50 ms each) and the screen-frame gaps while measuring.
  window.__long = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__long.push({ s: e.startTime, d: e.duration }))).observe({ type: 'longtask', buffered: true }) } catch (e) {}
  window.__frames = null; const tick = ts => { if (window.__frames) window.__frames.push(ts); requestAnimationFrame(tick) }; requestAnimationFrame(tick);
});

async function newPage() {
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`${BASE}/${PAGE}?project=P1`);
  await page.waitForFunction(() => typeof window.ocdaUpload === 'function');
  await page.evaluate(() => { eval('current="documents";activeProject={id:"P1",name:"Rusun",description:"",memberUids:["uH"]};projects=[activeProject];ocdaRole="owner"'); render() });
  await page.evaluate(() => { window.__drawn = []; const f = window.reviewDrawMarkups; window.reviewDrawMarkups = function () { const fr = document.getElementById('reviewPageFrame'); if (fr && !fr.hidden && reviewEditor.pageWidth > 0) window.__drawn.push({ t: performance.now(), page: reviewEditor.page }); return f.apply(this, arguments) } });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  return { page, cdp, errors };
}
const sharpDone = page => page.waitForFunction(() => window.reviewEditor && reviewEditor.pdf && reviewEditor.pageWidth > 0 && !reviewEditor.renderTask && (reviewEditor.sharp === undefined || reviewEditor.sharp === reviewEditor.page), null, { timeout: 120000, polling: 50 });
async function measureOpen(page, id) {
  const t0 = await page.evaluate(id => { window.__drawn = []; window.__long = []; const t = performance.now(); openRegisteredDocument(id); return t }, id);
  await page.waitForFunction(() => window.__drawn.length > 0, null, { timeout: 120000, polling: 20 });
  const visible = await page.evaluate(t0 => window.__drawn[0].t - t0, t0);
  await sharpDone(page);
  const sharp = await page.evaluate(t0 => performance.now() - t0, t0);
  await sleep(6000);
  const blocked = await page.evaluate(t0 => window.__long.filter(e => e.s >= t0).reduce((a, e) => a + e.d, 0), t0);
  const longest = await page.evaluate(t0 => Math.max(0, ...window.__long.filter(e => e.s >= t0).map(e => e.d)), t0);
  return { visible: Math.round(visible), sharp: Math.round(sharp), blocked6s: Math.round(blocked), longestTask: Math.round(longest) };
}
async function measurePage(page, n) {
  const t0 = await page.evaluate(n => { window.__drawn = []; const t = performance.now(); reviewGoPage(n); return t }, n);
  await page.waitForFunction(n => window.__drawn.some(d => d.page === n), n, { timeout: 120000, polling: 20 });
  const visible = await page.evaluate(([t0, n]) => window.__drawn.find(d => d.page === n).t - t0, [t0, n]);
  await sharpDone(page);
  const sharp = await page.evaluate(t0 => performance.now() - t0, t0);
  return { visible: Math.round(visible), sharp: Math.round(sharp) };
}
async function touch(cdp, type, points) { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ x: p[0], y: p[1], id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) }) }
async function frames(page, fn) {
  await page.evaluate(() => { window.__frames = []; window.__long = [] });
  const t0 = await page.evaluate(() => performance.now());
  await fn();
  await sleep(100);
  return page.evaluate(t0 => { const f = window.__frames; window.__frames = null; let gap = 0; const gaps = []; for (let i = 1; i < f.length; i++) { gaps.push(f[i] - f[i - 1]); gap = Math.max(gap, f[i] - f[i - 1]) } gaps.sort((a, b) => a - b); return { longestFrameGap: Math.round(gap), p95FrameGap: Math.round(gaps[Math.floor(gaps.length * 0.95)] || 0), frames: f.length, blocked: Math.round(window.__long.filter(e => e.s >= t0).reduce((a, e) => a + e.d, 0)) } }, t0);
}

const out = { label: LABEL, cpuSlowdown: THROTTLE };
// 1. Register the drawing set (first open), then close.
let { page, cdp, errors } = await newPage();
await page.waitForSelector('#ocdaFile', { state: 'attached' });
await page.setInputFiles('#ocdaFile', { name: 'S-100 Structural drawing set.pdf', mimeType: 'application/pdf', buffer: pdfBytes });
let tReg = await page.evaluate(() => { window.__drawn = []; document.getElementById('ocdaTitle').value = 'S-100 Structural drawing set'; document.getElementById('ocdaRevision').value = 'A'; const t = performance.now(); ocdaUpload(); return t });
await page.waitForFunction(() => window.__drawn.length > 0, null, { timeout: 120000, polling: 20 });
out.firstOpen = { visible: Math.round(await page.evaluate(t => window.__drawn[0].t - t, tReg)) };
await sharpDone(page);
out.firstOpen.sharp = Math.round(await page.evaluate(t => performance.now() - t, tReg));
const id = await page.evaluate(() => reviewEditor.record.id);
out.worker = await page.evaluate(() => { try { return !!(window.ALSO_PDFJS && ALSO_PDFJS.GlobalWorkerOptions.rendererSrc) && typeof OffscreenCanvas !== 'undefined' } catch (e) { return false } });
await sleep(4000); // background pictures and thumbnails
await page.evaluate(() => closeModal());
await sleep(1500);
// 2. Open again in the same visit.
out.openSameVisit = await measureOpen(page, id);
// 3. Page change and back.
out.nextPage = await measurePage(page, 2);
out.backToPage1 = await measurePage(page, 1);
// 4. Pen stroke (120 moves).
await page.evaluate(() => reviewSetTool('pen'));
const fr = await page.evaluate(() => { const b = document.getElementById('reviewPageFrame').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height } });
out.penStroke = await frames(page, async () => {
  const x0 = fr.x + fr.w * 0.2, y0 = fr.y + fr.h * 0.3;
  await touch(cdp, 'touchStart', [[x0, y0]]);
  for (let i = 1; i <= 120; i++) { await touch(cdp, 'touchMove', [[x0 + i * 3, y0 + Math.sin(i / 8) * 40]]); await sleep(8) }
  await touch(cdp, 'touchEnd', []);
});
out.penStroke.saved = await page.evaluate(() => reviewEditor.markups.some(m => m.kind === 'pen' && m.geometry.points.length > 50));
await page.evaluate(() => { reviewSetTool('select'); reviewFlush(); closeModal() });
await sleep(1500);
await page.close();
// 5. A new visit (page loaded again, same browser storage): open, then pinch 0.3 s after the page shows.
({ page, cdp, errors } = await newPage());
await page.waitForFunction(id => ocdaDocs.some(d => d.id === id && d.blob), id, { timeout: 20000 }).catch(() => {});
out.openNewVisit = await measureOpen(page, id);
out.cachedPicture = await page.evaluate(() => reviewEditor.cachedShown || 0);
await page.evaluate(() => closeModal()); await sleep(800);
await page.evaluate(id => { window.__drawn = []; openRegisteredDocument(id) }, id);
await page.waitForFunction(() => window.__drawn.length > 0, null, { timeout: 120000, polling: 20 });
await sleep(300);
const f2 = await page.evaluate(() => { const b = document.getElementById('reviewPageFrame').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height } });
out.pinchWhileLoading = await frames(page, async () => {
  const cx = f2.x + f2.w * 0.4, cy = f2.y + Math.min(f2.h * 0.4, 300), pts = d => [[cx - d / 2, cy], [cx + d / 2, cy]];
  await touch(cdp, 'touchStart', [pts(120)[0]]); await sleep(20); await touch(cdp, 'touchStart', pts(120));
  for (let i = 1; i <= 20; i++) { await touch(cdp, 'touchMove', pts(120 + i * 12)); await sleep(16) }
  await touch(cdp, 'touchEnd', []);
});
out.pinchWhileLoading.viewportScale = await page.evaluate(() => window.visualViewport ? visualViewport.scale : 1);
await sharpDone(page).catch(() => {});
out.pageErrors = errors.slice(0, 3);
console.log('PERF ' + JSON.stringify(out));
console.log(`\nDocument review speed (${LABEL}, CPU ${THROTTLE}x slower, tablet 1280x800 @2x, 8 A1 sheets ~20k drawing operations each), ms:`);
const row = (k, v) => console.log(('  ' + k).padEnd(34) + (typeof v === 'object' ? Object.entries(v).map(([a, b]) => `${a} ${b}`).join(' · ') : v));
for (const k of ['firstOpen', 'openSameVisit', 'openNewVisit', 'nextPage', 'backToPage1', 'pinchWhileLoading', 'penStroke']) row(k, out[k]);
row('page drawn off the main thread', out.worker); row('stored page picture shown on reopen', out.cachedPicture);
if (CHECK) {
  t('the page is drawn in PDF.js\'s renderer worker (OffscreenCanvas), not on the screen\'s thread', out.worker === true);
  t('reopening in a new visit shows the stored page picture first', out.cachedPicture > 0);
  t('going back to a page drawn a moment ago is instant (under 150 ms)', out.backToPage1.visible < 150, `(${out.backToPage1.visible} ms)`);
  t('a pinch while the document loads zooms the drawing, not the screen', Math.abs(out.pinchWhileLoading.viewportScale - 1) < 0.01);
  t('the pen stroke is saved as one markup', out.penStroke.saved);
  t('no page script errors', !out.pageErrors.length, out.pageErrors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
}
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
