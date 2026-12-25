// Real-browser test of the review workspace on a phone and a tablet, by finger (2026-12-24, owner's phone screenshot):
// - phone: the comment control is a bottom sheet under the drawing (peek / half / full, tap or drag its top bar), so the
//   drawing stays visible; the helper sentences are behind an (i) button; the text box is one row;
// - a floating bar of favourite tools: shown by default, works by touch, tools can be added, removed and reordered,
//   it can be dragged and folded into one round button, everything is remembered on the device, and it stays usable in
//   "Drawing only" (full screen);
// - one view button (Normal -> Full screen -> Drawing only -> Normal), also in the phone's ⋯ menu;
// - polyline and area: press-drag-lift locks each point, a magnet on the first point closes the region, pinch adds nothing;
// - a comment box opens on the drawing where a pin or a revision cloud is placed, and when a markup is tapped; its
//   comment (with @mention) is saved on that markup, goes to the project chat, and shows in the panel's thread.
// Same setup as review-touch-browser.test.mjs (Chromium with a touch screen, isMobile, deviceScaleFactor 2).
// Needs: npm i --no-save playwright@1 pdf-lib@1.17.1 pdfjs-dist@6.5.438 ; CHROME=/path/to/chrome (optional), SHOTS=folder (optional).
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
async function openReview({ width, height, standalone = false, prefs = null, theme = 'light', fav = null }) {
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
  await page.addInitScript(({ standalone, prefs, theme, fav }) => {
    if (fav) localStorage.setItem('also.review.favbar', JSON.stringify(fav));
    localStorage.setItem('also.project-assistant.theme', theme);
    if (prefs) localStorage.setItem('also.review.layout', JSON.stringify(prefs));
    if (standalone) { const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q) }
    window.alsoProjectMembers = [{ uid: 'uH', name: 'Hendra', email: 'h@x.test', role: 'owner' }, { uid: 'uA', name: 'Andi Saputra', email: 'a@x.test', role: 'member' }];
    window.alsoCurrentUser = { uid: 'uH', name: 'Hendra', email: 'h@x.test' };
    window.alsoCurrentProject = { id: 'P1', name: 'Rusun' };
    window.__chat = []; window.alsoChat = { canPost: () => true, syncCounts: () => {}, postReviewMention: async t => { window.__chat.push(t) } };
    window.confirm = () => true;
  }, { standalone, prefs, theme, fav });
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


let tap;
const box = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: b.left, y: b.top, w: b.width, h: b.height, cx: b.left + b.width / 2, cy: b.top + b.height / 2, shown: b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' } }, sel);
const visibleText = (page, re) => page.evaluate(src => { const r = new RegExp(src); const w = document.createTreeWalker(document.querySelector('#reviewShell'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (r.test(n.textContent)) { const e = n.parentElement; const b = e.getBoundingClientRect(); if (b.width > 0 && b.height > 0 && e.closest('[hidden]') === null) return true } } return false }, re.source);
const frameAt = async (page, fx, fy) => { const f = await box(page, '#reviewPageFrame'); return [f.x + fx * f.w, f.y + fy * f.h] };
const within = (a, b, m = 1) => a && b && a.x >= b.x - m && a.y >= b.y - m && a.x + a.w <= b.x + b.w + m && a.y + a.h <= b.y + b.h + m;
async function fingerTap(page, x, y) { await page.touchscreen.tap(x, y); await sleep(120) }
async function fingerDrag(cdp, a, b, steps = 10) {
  const send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1, radiusX: 4, radiusY: 4, force: 1 }] : [] });
  await send('touchStart', a); await sleep(40);
  for (let i = 1; i <= steps; i++) { await send('touchMove', [a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps]); await sleep(20) }
  await send('touchEnd'); await sleep(150);
}
const favIds = page => page.evaluate(() => [...document.querySelectorAll('#reviewFav .review-fav-tools button')].map(b => b.getAttribute('data-review-tool') || b.getAttribute('data-fav-act')));

// ---- Phone portrait ---------------------------------------------------------------------------------------
let savedFav = null, savedLayout = null;
for (const theme of ['light', 'dark']) {
  const { ctx, page, cdp, errors } = await openReview({ width: 390, height: 844, theme });
  const L = `phone portrait (${theme})`;
  await page.evaluate(() => { const o = window.reviewStartReply; window.__replies = []; window.reviewStartReply = function (id) { window.__replies.push((window.event ? window.event.type + '@' + (window.event.target && (window.event.target.className || window.event.target.tagName)) : 'no event') + ' ' + String(new Error().stack).split('\n').slice(1, 4).join(' / ')); return o.apply(this, arguments) } });
  const sw = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth));
  t(`${L}: nothing wider than the screen`, sw <= 391, `(${sw} px)`);

  // Favourite tools bar
  const fav0 = await box(page, '#reviewFav'), panel0 = await box(page, '.review-canvas-panel');
  t(`${L}: favourite tools bar floats over the drawing, inside it`, fav0.shown && within(fav0, panel0), JSON.stringify([fav0, panel0]));
  t(`${L}: favourite tools start as Select, Pin, Pen, Cloud, Undo`, (await favIds(page)).join() === 'select,pin,pen,cloud,undo', (await favIds(page)).join());
  const sizes = await page.evaluate(() => [...document.querySelectorAll('#reviewFav .review-fav-tools button')].map(b => Math.round(b.getBoundingClientRect().width)));
  t(`${L}: bar buttons are thumb-size (44 px)`, sizes.every(s => s >= 44), sizes.join());
  t(`${L}: the whole bar fits on the phone without scrolling`, await page.evaluate(() => { const e = document.querySelector('#reviewFav .review-fav-tools'); return e.scrollWidth <= e.clientWidth + 1 }), await page.evaluate(() => { const e = document.querySelector('#reviewFav .review-fav-tools'); return JSON.stringify([e.scrollWidth, e.clientWidth, document.getElementById('reviewFav').offsetWidth]) }));
  await shot(page, `phone-${theme}-1-open`);
  const penBtn = await box(page, '#reviewFav [data-review-tool="pen"]');
  await fingerTap(page, penBtn.cx, penBtn.cy);
  t(`${L}: a finger tap on a bar tool selects it`, await page.evaluate(() => reviewEditor.tool === 'pen' && document.querySelector('#reviewFav [data-review-tool="pen"]').getAttribute('aria-pressed') === 'true'));

  // Comment box at a new pin
  const pinBtn = await box(page, '#reviewFav [data-review-tool="pin"]');
  await fingerTap(page, pinBtn.cx, pinBtn.cy);
  const pinPt = await frameAt(page, 0.4, 0.3);
  await fingerTap(page, ...pinPt);
  await sleep(250);
  const pop = await box(page, '#reviewPop'), panel1 = await box(page, '.review-canvas-panel');
  const st1 = await page.evaluate(() => ({ n: reviewEditor.markups.length, kind: reviewEditor.markups[0] && reviewEditor.markups[0].kind, pop: reviewEditor.popId === (reviewEditor.markups[0] || {}).id, focus: document.activeElement && document.activeElement.id, right: reviewEditor.showRight }));
  t(`${L}: a finger tap with the pin tool places a pin and opens its comment box on the drawing`, st1.n === 1 && st1.kind === 'pin' && st1.pop && pop.shown, JSON.stringify(st1));
  t(`${L}: the comment box is ready to type (no trip to the comment panel)`, st1.focus === 'reviewPopInput' && !st1.right, JSON.stringify(st1));
  t(`${L}: the comment box sits inside the drawing area, next to the pin`, within(pop, panel1) && Math.min(Math.abs(pop.y - pinPt[1]), Math.abs(pop.y + pop.h - pinPt[1])) < 60, JSON.stringify({ pop, pin: pinPt }));
  await page.fill('#reviewPopInput', 'Check the lap length @And');
  await page.evaluate(() => { const e = document.getElementById('reviewPopInput'); e.selectionStart = e.selectionEnd = e.value.length; reviewMentionSuggest(e) });
  const sug = await box(page, '#reviewPopMentions button');
  t(`${L}: @ in the comment box suggests project members`, sug && sug.shown && /Andi Saputra/.test(await page.textContent('#reviewPopMentions')));
  await fingerTap(page, sug.cx, sug.cy);
  await page.evaluate(() => { const e = document.getElementById('reviewPopInput'); e.value += 'please confirm.' });
  await shot(page, `phone-${theme}-2-pin-comment-box`);
  const send = await box(page, '#reviewPop .review-send');
  await fingerTap(page, send.cx, send.cy);
  await sleep(300);
  const st2 = await page.evaluate(() => { const m = reviewEditor.markups[0]; return { n: m.comments.length, text: m.comments[0] && m.comments[0].text, mentions: (m.comments[0] || {}).mentions, list: document.querySelector('#reviewPop .review-pop-list').textContent, thread: document.getElementById('reviewThreadList').textContent, chat: window.__chat.length, input: document.getElementById('reviewPopInput').value } });
  t(`${L}: Send saves the comment on that pin, with the @mention`, st2.n === 1 && st2.text === 'Check the lap length @Andi Saputra please confirm.' && (st2.mentions || []).join() === 'uA', JSON.stringify(st2));
  t(`${L}: the comment shows in the box and in the comment panel's thread`, /lap length/.test(st2.list) && /lap length/.test(st2.thread) && st2.input === '');
  t(`${L}: the @mention is posted to the project chat`, await page.waitForFunction(() => window.__chat.length === 1, null, { timeout: 5000 }).then(() => true, () => false));

  // Tap an existing pin (Select) opens its box with the conversation
  const close = await box(page, '#reviewPop [aria-label="Close"]');
  await fingerTap(page, close.cx, close.cy);
  t(`${L}: ✕ closes the comment box`, await page.evaluate(() => document.getElementById('reviewPop').hidden && !reviewEditor.popId));
  const sel = await box(page, '#reviewFav [data-review-tool="select"]');
  await fingerTap(page, sel.cx, sel.cy);
  const pinNow = await page.evaluate(() => { const b = document.querySelector('#reviewOverlay [data-markup-id] circle').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] });
  await fingerTap(page, ...pinNow); await sleep(200);
  t(`${L}: tapping a pin opens its comment box with its comments`, await page.evaluate(() => !document.getElementById('reviewPop').hidden && /lap length/.test(document.querySelector('#reviewPop .review-pop-list').textContent) && !reviewEditor.showRight));
  await fingerTap(page, ...(await frameAt(page, 0.8, 0.12))); await sleep(150);
  t(`${L}: tapping the drawing elsewhere closes the comment box`, await page.evaluate(() => document.getElementById('reviewPop').hidden));

  // Revision cloud: comment box when the cloud is finished
  const cloudBtn = await box(page, '#reviewFav [data-review-tool="cloud"]');
  await fingerTap(page, cloudBtn.cx, cloudBtn.cy);
  await fingerDrag(cdp, await frameAt(page, 0.15, 0.55), await frameAt(page, 0.5, 0.7));
  await sleep(250);
  const st3 = await page.evaluate(() => { const m = reviewEditor.markups[reviewEditor.markups.length - 1]; return { kind: m.kind, pop: reviewEditor.popId === m.id, shown: !document.getElementById('reviewPop').hidden, focus: document.activeElement && document.activeElement.id, head: document.querySelector('#reviewPop .review-pop-head b').textContent } });
  const cb = await page.evaluate(() => { const g = document.querySelector('#reviewOverlay [data-markup-id="' + reviewEditor.popId + '"]').getBoundingClientRect(), p = document.getElementById('reviewPop').getBoundingClientRect(); return { cloud: [g.top, g.bottom], pop: [p.top, p.bottom] } });
  t(`${L}: the cloud's comment box does not cover the cloud`, cb.pop[0] >= cb.cloud[1] - 1 || cb.pop[1] <= cb.cloud[0] + 1, JSON.stringify(cb));
  t(`${L}: finishing a revision cloud opens its comment box, ready to type`, st3.kind === 'cloud' && st3.pop && st3.shown && st3.focus === 'reviewPopInput' && /Cloud 2/.test(st3.head), JSON.stringify(st3));
  await page.fill('#reviewPopInput', 'Revise the stair landing level.');
  await page.keyboard.press('Control+Enter'); await sleep(200);
  t(`${L}: the cloud's comment is saved on the cloud`, await page.evaluate(() => { const m = reviewEditor.markups.find(x => x.kind === 'cloud'); return m && m.comments.length === 1 && m.comments[0].text === 'Revise the stair landing level.' }));
  await shot(page, `phone-${theme}-3-cloud-comment-box`);
  await page.evaluate(() => reviewClosePop());

  // Bottom sheet
  await page.evaluate(() => reviewOpenComments('thread')); await sleep(250);
  const sheet = await box(page, '.review-right'), panel2 = await box(page, '.review-canvas-panel');
  t(`${L}: comments open as a sheet under the drawing, as wide as the drawing`, sheet.shown && sheet.y >= panel2.y + panel2.h - 1 && Math.abs(sheet.w - panel2.w) < 1, JSON.stringify([sheet, panel2]));
  t(`${L}: the drawing keeps more than half of the screen with the comments open`, panel2.h >= 844 * 0.4, JSON.stringify(panel2));
  t(`${L}: helper sentences are not on screen (behind the (i) button)`, !(await visibleText(page, /@mentions are posted/)) && !(await visibleText(page, /Original file is not modified/)) && !(await page.$('.review-pane-note')));
  await shot(page, `phone-${theme}-4-sheet-half`);
  const info = await box(page, '#reviewInfoBtn');
  await fingerTap(page, info.cx, info.cy);
  t(`${L}: the (i) button shows them`, await visibleText(page, /@mentions are posted/) && await visibleText(page, /Original file is not modified/));
  await fingerTap(page, info.cx, info.cy);
  const comp = await box(page, '#reviewCommentInput');
  t(`${L}: the text box is one compact row`, comp.shown && comp.h <= 46, JSON.stringify(comp));
  const headB = async () => { const h = await box(page, '.review-right .review-panel-head'); return [h.x + 60, h.y + 14] };
  await fingerTap(page, ...(await headB())); await sleep(200);
  const full = await box(page, '.review-right');
  t(`${L}: a tap on the sheet's top bar makes it full`, await page.evaluate(() => reviewEditor.sheet === 'full') && full.h > sheet.h + 100, JSON.stringify(full));
  await fingerTap(page, ...(await headB())); await sleep(200);
  const peek = await box(page, '.review-right'), panelP = await box(page, '.review-canvas-panel'), compP = await box(page, '#reviewCommentInput');
  const parts = await page.evaluate(() => [...document.querySelectorAll('.review-right *')].filter(e => e.getBoundingClientRect().height > 0 && e.children.length < 4).slice(0, 14).map(e => (e.id || e.className.baseVal === undefined && e.className || e.tagName) + ':' + Math.round(e.getBoundingClientRect().height)).join(' '));
  t(`${L}: tapping the sheet's top bar never presses what slides under the finger (no stray Reply)`, await page.evaluate(() => !window.__replies.length && document.getElementById('reviewReplyChip').hidden), JSON.stringify(await page.evaluate(() => window.__replies)));
  t(`${L}: another tap folds it to the text box only (peek)`, await page.evaluate(() => reviewEditor.sheet === 'peek') && peek.h < 140 && compP.shown && panelP.h > 844 * 0.7, JSON.stringify({ peek, panelP, compP, parts, replies: await page.evaluate(() => window.__replies) }));
  await shot(page, `phone-${theme}-5-sheet-peek`);
  const hb = await headB();
  await fingerDrag(cdp, hb, [hb[0], 844 * 0.45]);
  t(`${L}: dragging the top bar up opens it to half`, await page.evaluate(() => reviewEditor.sheet === 'half'), await page.evaluate(() => reviewEditor.sheet));
  t(`${L}: the sheet height is remembered on the device`, await page.evaluate(() => JSON.parse(localStorage.getItem('also.review.layout')).sheet === 'half'));
  const hb2 = await headB();
  await fingerDrag(cdp, hb2, [hb2[0], 843]);
  t(`${L}: dragging the top bar right down closes the comments`, await page.evaluate(() => !reviewEditor.showRight));

  // Choose favourites
  const star = await box(page, '#reviewFav [data-fav-ui="edit"]');
  await fingerTap(page, star.cx, star.cy);
  t(`${L}: the star opens the list of tools to pick`, await page.evaluate(() => !document.getElementById('reviewFavEdit').hidden && document.querySelectorAll('#reviewFavEdit .review-fav-row').length === 25));
  await shot(page, `phone-${theme}-6-choose-favourites`);
  const addM = await box(page, '#reviewFavEdit [data-fav-row="measure"] .review-fav-star');
  await fingerTap(page, addM.cx, addM.cy);
  const upM = await box(page, '#reviewFavEdit [data-fav-row="measure"] [aria-label="Move up"]');
  await fingerTap(page, upM.cx, upM.cy);
  const rmU = await box(page, '#reviewFavEdit [data-fav-row="undo"] .review-fav-star');
  await fingerTap(page, rmU.cx, rmU.cy);
  const done = await box(page, '#reviewFavEdit .review-fav-done');
  await fingerTap(page, done.cx, done.cy);
  t(`${L}: tools can be added, moved and removed`, (await favIds(page)).join() === 'select,pin,pen,cloud,measure', (await favIds(page)).join());
  // Drag by the grip
  const grip = await box(page, '#reviewFav .review-fav-grip'), favA = await box(page, '#reviewFav');
  await fingerDrag(cdp, [grip.cx, grip.cy], [grip.cx + 10, grip.cy - 400]);
  const favB = await box(page, '#reviewFav'), panel3 = await box(page, '.review-canvas-panel');
  t(`${L}: the bar moves by its grip and stays inside the drawing area`, favB.y < favA.y - 300 && within(favB, panel3), JSON.stringify([favA, favB]));
  // Fold into one button and open again
  const fold = await box(page, '#reviewFav [data-fav-ui="fold"]');
  await fingerTap(page, fold.cx, fold.cy);
  const mini = await box(page, '#reviewFav .review-fav-mini');
  t(`${L}: the bar folds into one round button`, mini && mini.shown && mini.w >= 48 && mini.w <= 56 && !(await page.$('#reviewFav .review-fav-tools')), JSON.stringify(mini));
  await fingerTap(page, mini.cx, mini.cy);
  t(`${L}: a tap on that button opens the bar again`, (await favIds(page)).length === 5);
  // Drawing only (full screen): the bar stays and works
  await page.evaluate(() => reviewToggleFocus(true)); await sleep(250);
  const favF = await box(page, '#reviewFav'), headF = await box(page, '.review-head');
  t(`${L}: in "Drawing only" the bar is still there`, favF.shown && (!headF.shown));
  const penF = await box(page, '#reviewFav [data-review-tool="pen"]');
  await fingerTap(page, penF.cx, penF.cy);
  t(`${L}: …and its tools work there`, await page.evaluate(() => reviewEditor.tool === 'pen'));
  await shot(page, `phone-${theme}-7-drawing-only`);
  await page.evaluate(() => reviewToggleFocus(false));
  savedFav = await page.evaluate(() => JSON.parse(localStorage.getItem('also.review.favbar')));
  savedLayout = await page.evaluate(() => JSON.parse(localStorage.getItem('also.review.layout')));
  t(`${L}: no page script errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---- Next visit on the same phone: favourites and position remembered --------------------------------------
{
  const { ctx, page, errors } = await openReview({ width: 390, height: 844, fav: savedFav, prefs: savedLayout });
  const ids = await favIds(page), f = await box(page, '#reviewFav'), p = await box(page, '.review-canvas-panel');
  t('phone, next visit: favourite tools and their order are remembered', ids.join() === 'select,pin,pen,cloud,measure', ids.join());
  t('phone, next visit: the bar is where it was left', f.y < p.y + p.h / 2, JSON.stringify([f, p]));
  t('phone, next visit: no page script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---- Phone landscape and tablets -----------------------------------------------------------------------------
for (const [L, width, height, standalone, theme] of [['phone landscape', 844, 390, false, 'light'], ['tablet portrait, installed app', 800, 1280, true, 'dark'], ['tablet landscape', 1280, 800, false, 'light']]) {
  const { ctx, page, errors } = await openReview({ width, height, standalone, theme });
  const sw = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth));
  t(`${L}: nothing wider than the screen`, sw <= width + 1, `(${sw} px)`);
  const fav = await box(page, '#reviewFav'), panel = await box(page, '.review-canvas-panel');
  t(`${L}: favourite tools bar inside the drawing area`, fav.shown && within(fav, panel), JSON.stringify([fav, panel]));
  await page.evaluate(() => reviewSetTool('pin'));
  const pt = await frameAt(page, 0.5, 0.35);
  await fingerTap(page, ...pt); await sleep(250);
  const pop = await box(page, '#reviewPop'), panel2 = await box(page, '.review-canvas-panel');
  t(`${L}: placing a pin opens its comment box inside the drawing area`, pop && pop.shown && within(pop, panel2) && await page.evaluate(() => document.activeElement && document.activeElement.id === 'reviewPopInput'), JSON.stringify([pop, panel2]));
  const favNow = await box(page, '#reviewFav');
  t(`${L}: the comment box does not sit under the tool bar`, pop.y + pop.h <= favNow.y + 1 || pop.y >= favNow.y + favNow.h - 1 || pop.x + pop.w <= favNow.x || pop.x >= favNow.x + favNow.w, JSON.stringify([pop, favNow]));
  await page.fill('#reviewPopInput', 'Tablet comment on the pin.');
  const send = await box(page, '#reviewPop .review-send');
  await fingerTap(page, send.cx, send.cy);
  t(`${L}: its comment is saved and shown in the panel's thread`, await page.evaluate(() => reviewEditor.markups[0].comments.length === 1 && /Tablet comment/.test(document.getElementById('reviewThreadList').textContent)));
  await shot(page, `${L.replace(/[^a-z]+/g, '-')}-${theme}`);
  t(`${L}: no page script errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---- One view button (owner 2026-12-26: the Drawing only and Full screen buttons become one button, tapped again
// for the next view): Normal -> Full screen -> Drawing only -> Normal. Tablet in a tab, tablet as the installed app, phone.
const viewState = page => page.evaluate(() => ({ v: reviewViewState(), fs: !!document.fullscreenElement, focus: !!reviewEditor.focus, btn: (document.getElementById('reviewViewBtn') || {}).dataset ? document.getElementById('reviewViewBtn').dataset.view : null, label: (document.getElementById('reviewViewBtn') || {}).title || '', dots: document.querySelectorAll('#reviewViewBtn .review-view-dots i').length, on: [...document.querySelectorAll('#reviewViewBtn .review-view-dots i')].findIndex(i => i.classList.contains('on')) }));
for (const [L, width, height, standalone] of [['tablet landscape tab', 1280, 800, false], ['tablet portrait installed app', 800, 1280, true]]) {
  const { ctx, page, errors } = await openReview({ width, height, standalone });
  t(`${L}: one view button, the old Drawing only and Full screen buttons are gone`, await page.evaluate(() => document.querySelectorAll('#reviewViewBtn').length === 1 && !document.getElementById('reviewFocusBtn') && !document.getElementById('reviewFullscreenBtn')));
  const b0 = await box(page, '#reviewViewBtn');
  const s0 = await viewState(page);
  t(`${L}: view button shown, starts at Normal (first of 3 dots)`, b0.shown && s0.v === 'normal' && s0.btn === 'normal' && s0.dots === 3 && s0.on === 0, JSON.stringify(s0));
  t(`${L}: its label says the view now and what the next tap does`, /View: Normal\. Tap for Full screen/.test(s0.label), s0.label);
  await fingerTap(page, b0.cx, b0.cy); await sleep(400);
  const s1 = await viewState(page), b1 = await box(page, '#reviewViewBtn'), head1 = await box(page, '.review-head');
  t(`${L}: tap 1 -> Full screen, panels and header stay, icon and dots show it`, s1.v === 'full' && s1.fs && !s1.focus && s1.btn === 'full' && s1.on === 1 && head1.shown && b1.shown, JSON.stringify(s1));
  await shot(page, `view-${L.replace(/[^a-z]+/g, '-')}-2-full`);
  await fingerTap(page, b1.cx, b1.cy); await sleep(400);
  const s2 = await viewState(page), head2 = await box(page, '.review-head'), ex = await box(page, '#reviewFocusExit'), fav2 = await box(page, '#reviewFav');
  t(`${L}: tap 2 -> Drawing only: header and panels hide, still full screen, the Panels button and tool bar stay`, s2.v === 'drawing' && s2.fs && !head2.shown && ex.shown && fav2.shown, JSON.stringify([s2, ex]));
  await shot(page, `view-${L.replace(/[^a-z]+/g, '-')}-3-drawing`);
  await fingerTap(page, ex.cx, ex.cy); await sleep(400);
  const s3 = await viewState(page), head3 = await box(page, '.review-head');
  t(`${L}: tap 3 (Panels) -> back to Normal, full screen ends, header back`, s3.v === 'normal' && !s3.fs && !s3.focus && s3.btn === 'normal' && head3.shown, JSON.stringify(s3));
  // Leaving full screen with Esc / Back is followed by the button
  await fingerTap(page, (await box(page, '#reviewViewBtn')).cx, (await box(page, '#reviewViewBtn')).cy); await sleep(400);
  await page.evaluate(() => document.exitFullscreen()); await sleep(400);
  const s4 = await viewState(page);
  t(`${L}: leaving full screen by the browser (Esc / Back) puts the button back to Normal`, s4.v === 'normal' && s4.btn === 'normal', JSON.stringify(s4));
  // Where the browser has no full screen: Normal -> Drawing only -> Normal, 2 dots
  await page.evaluate(() => { const m = document.getElementById('modal'); m.requestFullscreen = undefined; m.webkitRequestFullscreen = undefined; Object.defineProperty(m, 'requestFullscreen', { value: undefined, configurable: true }); reviewUpdateViewBtn() });
  const nf = await page.evaluate(() => ({ next: reviewNextView('normal'), dots: document.querySelectorAll('#reviewViewBtn .review-view-dots i').length, label: document.getElementById('reviewViewBtn').title }));
  t(`${L}: with no full screen in the browser it goes Normal -> Drawing only (2 dots)`, nf.next === 'drawing' && nf.dots === 2 && /Tap for Drawing only/.test(nf.label), JSON.stringify(nf));
  t(`${L}: no page script errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
{
  const L = 'phone portrait view', { ctx, page, errors } = await openReview({ width: 390, height: 844 });
  const items = () => page.evaluate(() => [...document.querySelectorAll('#reviewMoreMenu .review-more-item')].map(b => b.dataset.moreAct + ':' + ((b.querySelector('.review-more-item-val') || {}).textContent || '')));
  const more = await box(page, '#reviewMoreBtn');
  await fingerTap(page, more.cx, more.cy); await sleep(200);
  const i0 = await items();
  t(`${L}: the ⋯ menu has one View item (Normal), no separate Drawing only / Full screen items`, i0.includes('view:Normal') && !i0.some(x => /^(focus|full):/.test(x)), i0.join());
  const vi = await box(page, '#reviewMoreMenu [data-more-act="view"]');
  t(`${L}: the View item is a thumb-size row`, vi.h >= 40, JSON.stringify(vi));
  await fingerTap(page, vi.cx, vi.cy); await sleep(400);
  t(`${L}: View -> Full screen`, (await viewState(page)).v === 'full');
  await fingerTap(page, more.cx, more.cy); await sleep(200);
  const m1 = await box(page, '#reviewMoreMenu'), i1 = await items();
  const onTop = await page.evaluate(() => { const m = document.getElementById('reviewMoreMenu'), b = m.getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + 20); return !!(e && m.contains(e)) });
  t(`${L}: in full screen the ⋯ menu still shows on top and says Full screen`, m1 && m1.shown && onTop && i1.includes('view:Full screen'), JSON.stringify([i1, onTop]));
  await fingerTap(page, (await box(page, '#reviewMoreMenu [data-more-act="view"]')).cx, (await box(page, '#reviewMoreMenu [data-more-act="view"]')).cy); await sleep(400);
  t(`${L}: View again -> Drawing only`, (await viewState(page)).v === 'drawing' && (await box(page, '#reviewFocusExit')).shown);
  await shot(page, 'view-phone-drawing');
  const ex = await box(page, '#reviewFocusExit');
  await fingerTap(page, ex.cx, ex.cy); await sleep(400);
  const s = await viewState(page);
  t(`${L}: Panels -> Normal, full screen ends`, s.v === 'normal' && !s.fs, JSON.stringify(s));
  t(`${L}: no page script errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---- Polyline and area by finger and pen (owner 2026-12-26): press places the point, the finger/pen steers a live line,
// lifting locks the point; near the first point a magnet snaps it and lifting there closes the region. Real touch input.
async function touchSeq(cdp, a, path, end = true) {
  const send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1, radiusX: 4, radiusY: 4, force: 1 }] : [] });
  await send('touchStart', a); await sleep(40);
  for (const q of path) { await send('touchMove', q); await sleep(25) }
  if (end) { await send('touchEnd'); await sleep(150) }
}
async function penSeq(cdp, a, b, steps = 8) {
  const m = (type, p, buttons) => cdp.send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons, clickCount: 1, pointerType: 'pen' });
  await m('mousePressed', a, 1); await sleep(30);
  for (let i = 1; i <= steps; i++) { await m('mouseMoved', [a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps], 1); await sleep(20) }
  await m('mouseReleased', b, 0); await sleep(150);
}
const polyN = page => page.evaluate(() => reviewEditor.poly ? reviewEditor.poly.length : 0);
for (const [L, width, height, standalone] of [['tablet landscape tab', 1280, 800, false], ['tablet portrait installed app', 800, 1280, true], ['phone portrait', 390, 844, false]]) {
  const { ctx, page, cdp, errors } = await openReview({ width, height, standalone });
  const Lp = `${L} polyline/area`;
  // keep the drawing still under the finger: Fit, and points well inside the visible part of the page
  await page.evaluate(() => { reviewZoom(0); reviewSetTool('area') }); await sleep(300);
  const vis = await page.evaluate(() => { const f = document.getElementById('reviewPageFrame').getBoundingClientRect(), v = document.getElementById('reviewPageScroll').getBoundingClientRect(); const l = Math.max(f.left, v.left), r = Math.min(f.right, v.right), t = Math.max(f.top, v.top), b = Math.min(f.bottom, v.bottom); return { l, r, t, b, w: r - l, h: b - t } });
  const P = (fx, fy) => [vis.l + fx * vis.w, vis.t + fy * vis.h];
  const A = P(0.25, 0.3), B = P(0.7, 0.3), C = P(0.7, 0.6);
  // press at A and drag to B: a live line while the finger is down, nothing locked yet
  await touchSeq(cdp, A, [P(0.4, 0.3), P(0.55, 0.3), B], false); await sleep(80);
  const live = await page.evaluate(() => ({ n: reviewEditor.poly ? reviewEditor.poly.length : 0, line: !!document.querySelector('#reviewOverlay [data-review-preview] .review-area, #reviewOverlay [data-review-preview] .review-measure') }));
  t(`${Lp}: while the finger is down a live line follows it and nothing is locked yet`, live.n === 0 && live.line, JSON.stringify(live));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(150);
  t(`${Lp}: lifting locks the first two points (press spot and lift spot)`, (await polyN(page)) === 2);
  t(`${Lp}: the points bar (Undo point, Cancel, Done) shows inside the drawing area, clear of the favourite tools bar`, await page.evaluate(() => { const b = document.getElementById('reviewPolyBar'), c = document.querySelector('.review-canvas-panel').getBoundingClientRect(), r = b.getBoundingClientRect(), f = document.getElementById('reviewFav').getBoundingClientRect(); return (r.right <= f.left || r.left >= f.right || r.bottom <= f.top || r.top >= f.bottom) && !b.hidden && r.width > 0 && r.left >= c.left - 1 && r.right <= c.right + 1 && r.bottom <= c.bottom + 1 && [...b.querySelectorAll('button')].every(x => x.getBoundingClientRect().height >= 40) }));
  // a second press-drag-lift adds C (pressed near B, steered to C)
  await touchSeq(cdp, P(0.68, 0.35), [P(0.7, 0.45), C]);
  t(`${Lp}: the next press-drag-lift adds one point where the finger lifts`, (await polyN(page)) === 3);
  // a pinch (second finger) during a drag adds nothing
  await touchSeq(cdp, P(0.5, 0.6), [P(0.45, 0.62)], false);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: P(0.45, 0.62)[0], y: P(0.45, 0.62)[1], id: 1, radiusX: 4, radiusY: 4, force: 1 }, { x: P(0.6, 0.7)[0], y: P(0.6, 0.7)[1], id: 2, radiusX: 4, radiusY: 4, force: 1 }] }); await sleep(40);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: P(0.4, 0.6)[0], y: P(0.4, 0.6)[1], id: 1, radiusX: 4, radiusY: 4, force: 1 }, { x: P(0.65, 0.75)[0], y: P(0.65, 0.75)[1], id: 2, radiusX: 4, radiusY: 4, force: 1 }] }); await sleep(40);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(250);
  t(`${Lp}: a pinch or two-finger move while drawing adds no point`, (await polyN(page)) === 3, String(await polyN(page)));
  await page.evaluate(() => { reviewZoom(0) }); await sleep(300);
  // steer back to A: the magnet snaps to the first point with a ring; lifting there closes the region
  const near = [A[0] + 9, A[1] + 7];
  await touchSeq(cdp, P(0.5, 0.55), [P(0.35, 0.4), near], false); await sleep(80);
  const sn = await page.evaluate(() => ({ snap: reviewEditor.snap, ring: !!document.querySelector('#reviewOverlay .review-snap-ring.on'), hx: reviewEditor.hover && reviewEditor.hover.x, fx: reviewEditor.poly && reviewEditor.poly[0].x }));
  t(`${Lp}: near the first point the line snaps to it with a highlighted ring (magnet)`, sn.snap === true && sn.ring && sn.hx === sn.fx, JSON.stringify(sn));
  await shot(page, `poly-${L.replace(/[^a-z]+/g, '-')}-magnet`);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200);
  const area = await page.evaluate(() => { const m = reviewEditor.markups.at(-1); return { kind: m && m.kind, n: m && m.geometry.points.length, poly: reviewEditor.poly, bar: document.getElementById('reviewPolyBar').hidden } });
  t(`${Lp}: lifting on the first point closes the region (area, 3 corners) and finishes it`, area.kind === 'area' && area.n === 3 && !area.poly && area.bar, JSON.stringify(area));
  // Undo point and Cancel buttons
  await touchSeq(cdp, A, [P(0.5, 0.3), B]);
  const undo = await box(page, '#reviewPolyUndo');
  await shot(page, `poly-${L.replace(/[^a-z]+/g, '-')}-bar`);;
  await fingerTap(page, undo.cx, undo.cy); await page.waitForFunction(() => !reviewEditor.poly || reviewEditor.poly.length < 2, null, { timeout: 2000 }).catch(() => {});
  t(`${Lp}: Undo point takes the last point back`, (await polyN(page)) === 1, String(await polyN(page)));
  const cancel = await box(page, '#reviewPolyCancel');
  await fingerTap(page, cancel.cx, cancel.cy);
  t(`${Lp}: Cancel drops the unfinished shape`, (await polyN(page)) === 0 && await page.evaluate(() => document.getElementById('reviewPolyBar').hidden));
  // open polyline finished with Done
  await page.evaluate(() => reviewSetTool('polyline'));
  const before = await page.evaluate(() => reviewEditor.markups.length);
  await touchSeq(cdp, A, [P(0.5, 0.3), B]); await touchSeq(cdp, P(0.68, 0.35), [C]);
  const done = await box(page, '#reviewPolyDone');
  await fingerTap(page, done.cx, done.cy);
  const pl = await page.evaluate(() => { const m = reviewEditor.markups.at(-1); return { kind: m.kind, n: m.geometry.points.length } });
  t(`${Lp}: Done finishes an open polyline (3 points)`, pl.kind === 'polyline' && pl.n === 3 && (await page.evaluate(() => reviewEditor.markups.length)) === before + 1, JSON.stringify(pl));
  if (width >= 800) {
    // stylus: the same press-drag-lift
    await penSeq(cdp, A, B); await penSeq(cdp, P(0.68, 0.35), C);
    t(`${Lp}: a stylus works the same (press, steer, lift locks)`, (await polyN(page)) === 3, String(await polyN(page)));
    await page.evaluate(() => reviewPolyCancel());
  }
  t(`${Lp}: no page script errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

await browser.close();
server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
