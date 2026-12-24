// Text sizes by role (docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md, section 5.1) in a real Chromium.
// Pages: workspace Chat, Documents, Overview, the document review panel (empty thread, then a comment),
// the project list page and the start page, at tablet landscape, tablet portrait, phone and desktop sizes.
// Checks: no visible text under the label floor (11 px); reading text (chat messages, empty states,
// help notes, comment text, "No scale on this page") at the reading size (13 px); chat keeps its
// proportions (message 13 / name 12 / time 11); the page never scrolls sideways; reading text is never cut off.
// Needs: npm i --no-save playwright@1 pdf-lib@1.17.1 pdfjs-dist@6.5.438 && npx playwright install chromium
// SHOTS=<folder> saves screenshots. ROOT=<folder> runs against another copy of the app (CI: main), and
// REPORT_ONLY=1 prints the findings without failing (used for that comparison).
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, normalize, extname, dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = await import('playwright-core')) } catch (e) { ({ chromium } = await import('playwright')) }
const HERE = normalize(join(dirname(fileURLToPath(import.meta.url)), '..'));
const ROOT = process.env.ROOT ? resolve(process.env.ROOT) : HERE;
const LABEL = process.env.LABEL || 'this branch';
const REPORT_ONLY = !!process.env.REPORT_ONLY;
const SHOTS = process.env.SHOTS || '';
const PDFJS_DIR = dirname(require.resolve('pdfjs-dist/package.json'));
const CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/';
const FLOOR = 11, READ = 13, META = 12;

let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c || REPORT_ONLY) pass++; else fail++; console.log(c ? 'PASS' : (REPORT_ONLY ? 'NOTE' : 'FAIL'), `[${LABEL}]`, n, extra) };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function makePdf() {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (const sz of [[1190.55, 841.89], [595.28, 841.89]]) {
    const p = doc.addPage(sz);
    for (let x = 40; x < sz[0] - 40; x += 60) p.drawLine({ start: { x, y: 40 }, end: { x, y: sz[1] - 40 }, thickness: 0.5, color: rgb(0.2, 0.2, 0.2) });
    p.drawText('ALSO TYPE SCALE SHEET', { x: 60, y: 60, size: 14, font });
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
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--disable-gpu'] });

const PRINT = (process.env.PRINT_SHOTS || '').split(',').filter(Boolean);
const shot = async (page, name) => {
  if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, name + '.png') }) }
  if (PRINT.includes(name)) { const b = await page.screenshot({ type: 'jpeg', quality: 45, scale: 'css' }); console.log(`SHOT ${LABEL} ${name} ${b.toString('base64')}`) }
};

// Every visible element that holds text: its size, and whether its text is cut off.
const measure = () => {
  const out = { small: [], clipped: [], overflowX: document.documentElement.scrollWidth - innerWidth };
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), seen = new Set();
  const name = el => (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '') || el.tagName.toLowerCase();
  while (tw.nextNode()) {
    const n = tw.currentNode; if (!n.textContent.trim()) continue;
    const el = n.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
    if (el.closest('svg,canvas,script,style,noscript,[hidden],[aria-hidden="true"]')) continue;
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const fs = parseFloat(cs.fontSize), txt = n.textContent.trim().slice(0, 40);
    if (fs < 11 - 0.01) out.small.push(`${name(el)} ${fs}px "${txt}"`);
    const cut = (/(hidden|clip)/.test(cs.overflowX) || cs.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 1;
    if (cut) out.clipped.push(`${name(el)} ${fs}px "${txt}"`);
  }
  return out;
};
const sizeOf = (page, sel) => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.getBoundingClientRect().height > 0).map(e => parseFloat(getComputedStyle(e).fontSize)), sel);
const READING = '.chatlayout .bubble,.review-thread-empty,.review-scale-info,p.tiny,.review-thread-list .review-comment-body,.chat-empty';

async function report(page, where) {
  const m = await page.evaluate(measure);
  t(`${where}: no visible text under ${FLOOR}px`, m.small.length === 0, m.small.length ? JSON.stringify(m.small.slice(0, 12)) : '');
  t(`${where}: the page does not scroll sideways`, m.overflowX <= 1, `(${m.overflowX}px)`);
  const cutReading = await page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.getBoundingClientRect().height > 0 && e.scrollWidth > e.clientWidth + 1).map(e => e.className + ' "' + e.textContent.trim().slice(0, 30) + '"'), READING);
  t(`${where}: reading text is not cut off`, cutReading.length === 0, cutReading.length ? JSON.stringify(cutReading) : '');
  console.log(`INFO [${LABEL}] ${where}: ${m.clipped.length} text elements end in "..." or are cut by their box`, m.clipped.length ? JSON.stringify(m.clipped.slice(0, 8)) : '');
  return m;
}

const SIZES = [['tablet-landscape', 1280, 800, true], ['tablet-portrait', 800, 1280, true], ['phone', 390, 844, true], ['desktop', 1440, 900, false]];

async function newPage(width, height, touch) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: touch, hasTouch: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  await page.route('**/*', async route => {
    const u = route.request().url();
    if (u.startsWith(BASE)) return route.continue();
    if (u.startsWith(CDN)) { const f = join(PDFJS_DIR, u.slice(CDN.length).split('?')[0]); try { return route.fulfill({ body: await readFile(f), contentType: 'text/javascript' }) } catch (e) { return route.abort() } }
    return route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('also.project-assistant.theme', 'light');
    window.alsoProjectMembers = [{ uid: 'uH', name: 'Hendra', email: 'h@x.test', role: 'owner' }];
    window.alsoCurrentUser = { uid: 'uH', name: 'Hendra', email: 'h@x.test' };
    window.alsoCurrentProject = { id: 'P1', name: 'Rusun' };
    window.alsoChat = { canPost: () => true, syncCounts: () => {}, postReviewMention: async () => {} };
    window.confirm = () => true;
  });
  return { ctx, page, errors };
}

const CHAT_SAMPLE = `<div class="msg"><div class="avatar">AN</div><div class="msgbody"><div class="msghead">Andi Saputra <time>09:41</time></div><div class="bubble">Pak, the column schedule for Block E is updated. Please check the lap length at grid B-3 before Friday.</div></div></div>
<div class="msg mine"><div class="avatar">HE</div><div class="msgbody"><div class="msghead">Hendra <time>09:44</time></div><div class="bubble">Noted. I will review it this afternoon and mark up the drawing.</div></div></div>`;

for (const [tag, width, height, touch] of SIZES) {
  // ---- Workspace: Chat, Documents, Overview, review panel ----
  const { ctx, page, errors } = await newPage(width, height, touch);
  await page.goto(BASE + '/project-workspace-prototype.html?project=P1');
  await page.waitForFunction(() => typeof window.ocdaUpload === 'function');
  const go = view => page.evaluate(v => { eval('current=' + JSON.stringify(v) + ';activeProject={id:"P1",name:"Rusun",description:"Flat Imigrasi Kuala Tungkal, 5 storeys",memberUids:["uH"]};projects=[activeProject];ocdaRole="owner"'); render() }, view);

  await go('chat'); await sleep(300);
  // Without Firebase the chat has no messages (and may not draw its layout), so two sample messages are added
  // with the chat's own markup and classes.
  await page.evaluate(html => {
    let m = document.querySelector('.chatlayout .messages');
    if (!m) { const w = document.querySelector('.wrap') || document.body; w.insertAdjacentHTML('beforeend', '<div class="chatlayout" id="tsChat"><div class="channels"><div class="navlabel">CHANNELS</div><button class="active"># general</button></div><div class="chatmain"><div class="messages"></div></div></div>'); m = document.querySelector('#tsChat .messages') }
    m.insertAdjacentHTML('afterbegin', html); (document.getElementById('tsChat') || m).scrollIntoView();
  }, CHAT_SAMPLE);
  const bubble = await sizeOf(page, '.chatlayout .bubble'), head = await sizeOf(page, '.chatlayout .msghead'), time = await sizeOf(page, '.chatlayout .msghead time');
  t(`${tag} chat: message text ${READ}px, name ${META}px, time ${FLOOR}px`, bubble.length && bubble.every(v => v === READ) && head.every(v => v === META) && time.every(v => v === FLOOR), JSON.stringify({ bubble, head, time }));
  await report(page, `${tag} chat`); await shot(page, `${tag}-chat`);

  await page.evaluate(() => { const c = document.getElementById('tsChat'); if (c) c.remove() });
  await go('documents'); await sleep(300);
  await page.evaluate(() => { const w = document.querySelector('.wrap') || document.body; w.insertAdjacentHTML('beforeend', '<p class="tiny muted" id="tsHelp" style="margin:6px 0 0;line-height:1.5">Help note sample: your file goes into the Owner\'s Google Drive and is shared with the Owner, Admin and Contributor.</p>') });
  const help = await sizeOf(page, '#tsHelp');
  t(`${tag} documents: help notes (p.tiny) at ${READ}px`, help[0] === READ, JSON.stringify(help));
  await report(page, `${tag} documents`); await shot(page, `${tag}-documents`);

  await go('overview'); await sleep(300);
  await report(page, `${tag} overview`); await shot(page, `${tag}-overview`);

  await go('documents'); await sleep(200);
  await page.waitForSelector('#ocdaFile', { state: 'attached' });
  await page.setInputFiles('#ocdaFile', { name: 'S-101 Site plan.pdf', mimeType: 'application/pdf', buffer: pdfBytes });
  await page.evaluate(() => { document.getElementById('ocdaTitle').value = 'S-101 Site plan'; document.getElementById('ocdaRevision').value = 'A'; ocdaUpload() });
  await page.waitForFunction(() => window.reviewEditor && reviewEditor.pdf && reviewEditor.pageWidth > 0 && !reviewEditor.renderTask, null, { timeout: 30000 });
  await sleep(500);
  const empty = await sizeOf(page, '.review-thread-empty'), scale = await sizeOf(page, '.review-scale-info');
  t(`${tag} review: "No comments yet" and "No scale on this page" at ${READ}px where shown`, empty.concat(scale).every(v => v === READ), JSON.stringify({ empty, scale }));
  await report(page, `${tag} review, empty thread`); await shot(page, `${tag}-review-empty`);
  await page.evaluate(() => { reviewNewMarkup('pin', { x: 0.3, y: 0.4 }); reviewDrawMarkups(); const b = document.getElementById('reviewCommentInput'); if (b) { b.value = 'Check rebar lap at grid B-3 and confirm the cover to the footing.'; reviewAddComment() } });
  await sleep(400);
  const body = await sizeOf(page, '.review-thread-list .review-comment-body,.review-comment-body');
  t(`${tag} review: comment text at least ${READ}px`, body.length === 0 || body.every(v => v >= READ), JSON.stringify(body));
  await report(page, `${tag} review, with a comment`); await shot(page, `${tag}-review-comment`);
  t(`${tag} workspace: no page errors`, errors.length === 0, JSON.stringify(errors.slice(0, 3)));
  await ctx.close();

  // ---- Project list page and start page ----
  for (const [file, what] of [['project-management.html', 'project list'], ['index.html', 'start page']]) {
    const p = await newPage(width, height, touch);
    await p.page.goto(BASE + '/' + file); await sleep(600);
    await report(p.page, `${tag} ${what}`); await shot(p.page, `${tag}-${file.replace('.html', '')}`);
    await p.ctx.close();
  }
}

await browser.close(); server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
