// Stage B: the shared document register, end to end in the real page (jsdom), across separate devices.
// Hendra (Owner) registers a real 3-page PDF and @mentions Elfaza (Member) on page 2. Elfaza, on another device
// that never had the file, opens the chat link: the register entry arrives, she opens her own copy (a wrong file is
// refused by its SHA-256 fingerprint), lands on page 2 with the markup selected, and replies. A Viewer can't see an
// entry shared with Members only. The project database is stood in for by an in-memory store with the same contract
// and role rules as assets/js/also-data.js + firestore.rules (tests/document-register.test.mjs checks those on the emulator).
// Needs Node 22+: npm i --no-save jsdom@26 fake-indexeddb@6 pdf-lib@1.17.1 pdfjs-dist@6.5.438 @napi-rs/canvas
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
const PDFJS_DIR = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')) + '/';
const CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/';
const pagePdfjs = { ...pdfjs, getDocument(src) { const l = { ...src }; for (const k of ['cMapUrl', 'standardFontDataUrl', 'wasmUrl', 'iccUrl']) if (typeof l[k] === 'string' && l[k].startsWith(CDN)) l[k] = PDFJS_DIR + l[k].slice(CDN.length); return pdfjs.getDocument(l) } };
let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 12000) => { const s = Date.now(); while (Date.now() - s < ms) { try { if (f()) return true } catch (e) {} await sleep(40) } return false };

async function makePdf(pages, label) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) { const p = doc.addPage([595.28, 841.89]); p.drawRectangle({ x: 40, y: 600, width: 200, height: 200, color: rgb(0, 0, 0) }); p.drawText(label + ' PAGE ' + (i + 1), { x: 40, y: 40, size: 18, font }) }
  return Buffer.from(await doc.save());
}
const pdfBytes = await makePdf(3, 'DED STR'), otherBytes = await makePdf(3, 'DED STR REV 01'), rev01Bytes = await makePdf(3, 'DED STR REVISION 01 UPDATED');
const sha = b => createHash('sha256').update(b).digest('hex');

// ---- the shared project database (same contract and role rules as the real one) ----
const server = { docs: new Map(), markups: new Map(), state: new Map(), reads: 0, writes: 0, folderLink: '', requests: [] };
const clone = x => JSON.parse(JSON.stringify(x));
const deny = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
function sharedDb(me) {
  const mgr = me.role === 'owner' || me.role === 'admin', canWrite = () => ['owner', 'admin', 'member'].includes(me.role);
  const see = d => !!d && (mgr || (d.visibleTo || []).includes(me.role) || (me.role === 'member' && d.ownerUid === me.uid));
  return {
    role: () => me.role, uid: () => me.uid, name: () => me.name, canWrite,
    list: async () => { server.reads++; return [...server.docs.values()].filter(see).map(d => ({ ...clone(d), shared: true })) },
    register: async r => { if (!canWrite()) throw deny(); if (!/^[0-9a-f]{64}$/.test(r.sha256)) throw new Error('fingerprint'); server.writes++; server.docs.set(r.id, { ...clone(r), projectId: 'P1', ownerUid: me.uid, ownerName: me.name, createdAt: new Date().toISOString() }) },
    share: async (id, o) => { const d = server.docs.get(id); if (!(d && (d.ownerUid === me.uid || mgr))) throw deny(); server.writes++; Object.assign(d, clone(o)) },
    remove: async id => { const d = server.docs.get(id); if (!(d && (d.ownerUid === me.uid || mgr))) throw deny(); server.docs.delete(id); server.markups.delete(id); server.state.delete(id) },
    load: async id => { const d = server.docs.get(id); if (!see(d)) throw deny(); server.reads += Math.max(1, (server.markups.get(id) || new Map()).size) + 1; const st = server.state.get(id) || { scales: {}, pageOrder: null, log: [] }; return { list: [...(server.markups.get(id) || new Map()).values()].map(clone), scales: clone(st.scales), pageOrder: st.pageOrder, log: clone(st.log) } },
    saveMarkup: async (id, m) => { if (!canWrite() || !see(server.docs.get(id))) throw deny(); const map = server.markups.get(id) || new Map(); server.markups.set(id, map); const cur = map.get(m.id), out = clone(m);
      if (cur) { const ids = new Set(out.comments.map(c => c.id)); cur.comments.forEach(c => { if (!ids.has(c.id)) out.comments.push(c) }); out.comments.sort((a, b) => a.createdAt.localeCompare(b.createdAt)); out.authorUid = cur.authorUid } else if (out.authorUid !== me.uid) throw deny();
      server.writes++; map.set(m.id, out) },
    deleteMarkup: async (id, mid) => { const cur = (server.markups.get(id) || new Map()).get(mid); if (cur && !(cur.authorUid === me.uid || mgr || server.docs.get(id).ownerUid === me.uid)) throw deny(); server.markups.get(id)?.delete(mid) },
    saveState: async (id, st) => { if (!canWrite() || !see(server.docs.get(id))) throw deny(); server.writes++; server.state.set(id, clone(st)) },
    folderLink: () => server.folderLink, ownerName: () => 'Hendra Nugroho',
    requestAccess: async (text, link) => { if (me.role === 'owner') return false; server.requests.push({ from: me.uid, text, link }); return true },
    setFolderLink: async l => { if (!mgr) throw deny(); if (l && !/^https:\/\/\S+$/.test(l)) throw deny(); server.folderLink = l }
  };
}

// ---- the real page ----
const html = readFileSync(new URL('../project-workspace-prototype.html', import.meta.url), 'utf8');
const people = [
  { uid: 'uH', name: 'Hendra Nugroho', email: 'h@x.test', role: 'owner' },
  { uid: 'uE', name: 'Elfaza Athika', email: 'e@x.test', role: 'member' },
  { uid: 'uV', name: 'Vina', email: 'v@x.test', role: 'viewer' }
];
const chatPosts = [];
function loadPage(me, { idb, width = 1280, query = '', shared = true } = {}) {
  const errors = [], vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Not implemented|Could not load script/.test(e.message)) errors.push(e.message) });
  vc.on('error', (...a) => { const m = a.map(x => String(x && x.stack || x)).join(' '); if (!/Local document storage unavailable/.test(m)) errors.push(m) });
  const dom = new JSDOM(html, {
    url: 'https://also.test/project-workspace-prototype.html?project=P1' + query, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.indexedDB = idb; w.IDBKeyRange = IDBKeyRange;
      Object.defineProperty(w, 'innerWidth', { configurable: true, value: width });
      w.fetch = () => Promise.reject(new Error('offline test')); w.scrollTo = () => {}; w.confirm = () => true; w.open = () => null;
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return this.id === 'reviewPageScroll' ? width - 196 - 330 : 0 } });
      w.Element.prototype.getBoundingClientRect = function () { const a = parseFloat(this.style && this.style.width) || 0, b = parseFloat(this.style && this.style.height) || 0; return { left: 100, top: 50, width: a, height: b, right: 100 + a, bottom: 50 + b, x: 100, y: 50 } };
      w.HTMLCanvasElement.prototype.getContext = function () { if (!this.__real || this.__real.width !== this.width || this.__real.height !== this.height) this.__real = createCanvas(this.width || 1, this.height || 1); return this.__real.getContext('2d') };
      w.URL.createObjectURL = () => 'blob:test'; w.URL.revokeObjectURL = () => {};
    }
  });
  const w = dom.window;
  w.workspaceLanguage = 'en';
  w.alsoProjectMembers = people;
  w.alsoCurrentUser = { uid: me.uid, name: me.name, email: me.email };
  w.alsoCurrentProject = { id: 'P1', name: 'Rusun' };
  w.alsoChat = { canPost: () => me.role !== 'viewer', syncCounts: () => {}, postReviewMention: async text => { chatPosts.push({ by: me.uid, text }) } };
  if (shared) w.alsoDocs = sharedDb(me);
  w.eval('current="documents";activeProject={id:"P1",name:"Rusun",description:"",memberUids:["uH","uE","uV"]};projects=[activeProject]');
  w.reviewEnsurePdfJs = async () => pagePdfjs;
  if (!(w.crypto && w.crypto.subtle)) Object.defineProperty(w, 'crypto', { configurable: true, value: globalThis.crypto });
  return { w, errors };
}
const withBytes = (blob, bytes) => { Object.defineProperty(blob, 'arrayBuffer', { configurable: true, enumerable: false, value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }); return blob };
const fileOf = (w, bytes, name) => withBytes(new w.File([bytes], name, { type: 'application/pdf' }), bytes);
const setFiles = (input, files) => Object.defineProperty(input, 'files', { configurable: true, value: files });
const pageDrawn = w => { const c = w.document.getElementById('reviewPdfCanvas').__real; if (!c) return false; const px = c.getContext('2d').getImageData(Math.floor(c.width * 0.15), Math.floor(c.height * 0.12), 1, 1).data; return px[0] < 40 && px[1] < 40 && px[2] < 40 };
const ready = (w, id) => w.document.querySelector('#modal.show .review-shell') && w.eval('reviewEditor.pageWidth') > 0 && (!id || w.eval('reviewEditor.record&&reviewEditor.record.id') === id) && pageDrawn(w);
function pointer(w, type, fx, fy) { const s = w.document.getElementById('reviewOverlay'), r = s.getBoundingClientRect(); s['on' + type]({ type, currentTarget: s, target: s, clientX: r.left + fx * r.width, clientY: r.top + fy * r.height, button: 0, pointerId: 1 }) }
// fake-indexeddb keeps a stored jsdom File as a plain object; a real browser gets the File back. This hands the
// PDF bytes back to files read from storage on a later page load (non-enumerable, never saved).
const feedBytes = (w, bytes) => {
  const patch = () => { try { w.eval('ocdaDocs.concat(ocdaLocalDocs)').forEach(d => d.blob && typeof d.blob.arrayBuffer !== 'function' && withBytes(d.blob, bytes)) } catch (e) {} };
  const load = w.ocdaLoad; w.ocdaLoad = function () { return load.apply(this, arguments).then(r => { patch(); return r }) };
  return setInterval(patch, 10);
};
const toastText = w => (w.document.getElementById('toast') || {}).textContent || '';
const H = people[0], E = people[1], V = people[2];

// ---- 1. Hendra registers on his laptop and mentions Elfaza on page 2 ----
let idbH = new IDBFactory();
let { w, errors } = loadPage(H, { idb: idbH });
w.eval('render()');
await until(() => !!w.document.getElementById('view'));
t('Documents shows the register without the retired upload form', !w.document.getElementById('ocdaFile') && !w.document.getElementById('ocdaLink'));
// Exercise the shared-register submission handler with an isolated test fixture. The actual upload controls now live
// in Folders; this fixture does not add controls back to the Documents UI.
const fixture = w.document.createElement('div');
fixture.innerHTML = '<input id="ocdaFile" type="file"><input id="ocdaTitle"><input id="ocdaRevision"><input id="ocdaLink"><select id="ocdaVisible"><option value="member" selected>Members</option></select>';
w.document.body.appendChild(fixture);
setFiles(w.document.getElementById('ocdaFile'), [fileOf(w, pdfBytes, 'DED KANIM KERINCI REV 23 JULI 2026.pdf')]);
w.document.getElementById('ocdaTitle').value = 'DRAFT DED STR';
w.document.getElementById('ocdaRevision').value = '00';
w.document.getElementById('ocdaLink').value = 'https://drive.google.com/file/d/abc123/view';
w.ocdaUpload();
t('registering opens the review workspace on the real PDF', await until(() => ready(w) && w.document.getElementById('reviewPageCount').textContent === '/ 3'));
const docId = w.eval('reviewEditor.record.id'), entry = server.docs.get(docId);
t('the project register has the entry with the file fingerprint, owner name and link', !!entry && entry.sha256 === sha(pdfBytes) && entry.ownerName === 'Hendra Nugroho' && entry.fileLink === 'https://drive.google.com/file/d/abc123/view' && JSON.stringify(entry.visibleTo) === '["member"]');
t('no file content goes to the project database', entry && !('blob' in entry) && JSON.stringify(entry).length < 1200, `(${entry && JSON.stringify(entry).length} bytes)`);
t('the review is marked as shared', /SHARED/.test(w.document.querySelector('.review-local-label').textContent));
w.reviewGoPage(2);
await until(() => ready(w) && w.eval('reviewEditor.page') === 2);
w.reviewSetTool('pin'); pointer(w, 'pointerdown', 0.6, 0.4);
const mkId = w.eval('reviewEditor.selectedMarkupId');
const box = w.document.getElementById('reviewCommentInput');
box.value = 'Tolong cek td laporan struktur @Elf'; box.selectionStart = box.selectionEnd = box.value.length;
w.reviewMentionSuggest(box); w.reviewInsertMention('uE');
w.reviewAddComment();
t('the mention is posted to the project chat with the real registrant name', await until(() => chatPosts.length === 1) && /Registered by: Hendra Nugroho/.test(chatPosts[0].text) && !/Current device owner/.test(chatPosts[0].text) && /Page 2/.test(chatPosts[0].text), chatPosts[0] && chatPosts[0].text.split('\n')[3]);
const link = new URL(chatPosts[0].text.match(/https:\/\/\S+/)[0]);
t('the shared markup reaches the project database with its comment', await until(() => server.markups.get(docId)?.get(mkId)?.comments?.length === 1 && server.markups.get(docId).get(mkId).pageIndex === 1));
t('save state says it is shared', await until(() => /Shared with the project/.test(w.document.getElementById('reviewSaveState').textContent)), w.document.getElementById('reviewSaveState').textContent);
t('no page script errors on the owner device', errors.length === 0, errors.join(' | ').slice(0, 300));
w.reviewClose(); await sleep(200); w.close();

// ---- 2. Elfaza, another device, never had the file, opens the chat link ----
const idbE = new IDBFactory(), readsBefore = server.reads;
({ w, errors } = loadPage(E, { idb: idbE, query: '&review=' + link.searchParams.get('review') + '&markup=' + link.searchParams.get('markup') }));
t('the link asks her to open her own copy of the registered file', await until(() => w.document.getElementById('ocdaAttachFile')) && /DRAFT DED STR/.test(w.document.getElementById('modal').textContent) && /Hendra Nugroho/.test(w.document.getElementById('modal').textContent));
t('the file link from the register is offered', [...w.document.querySelectorAll('#modal a')].some(a => a.href === 'https://drive.google.com/file/d/abc123/view' && a.rel.includes('noopener')));
let inp = w.document.getElementById('ocdaAttachFile');
setFiles(inp, [fileOf(w, otherBytes, 'DED STR REV 01.pdf')]); inp.dispatchEvent(new w.Event('change'));
t('a different file is refused by its fingerprint', await until(() => /not the same file/.test(w.document.getElementById('ocdaAttachMsg').textContent)) && !w.document.querySelector('.review-shell'));
setFiles(inp, [fileOf(w, pdfBytes, 'DED KANIM KERINCI REV 23 JULI 2026.pdf')]); inp.dispatchEvent(new w.Event('change'));
t('the right file opens the document at page 2 with the mentioned markup selected', await until(() => ready(w, docId) && w.eval('reviewEditor.page') === 2 && w.eval('reviewEditor.selectedMarkupId') === mkId));
t('she sees the comment that mentioned her', /Tolong cek td laporan struktur/.test(w.document.getElementById('reviewThreadList').textContent));
t('opening cost two small reads of the project database (register + markups)', server.reads - readsBefore <= 3, `(${server.reads - readsBefore} reads)`);
const r2 = w.document.getElementById('reviewCommentInput'); r2.value = 'Siap, saya cek sekarang'; w.reviewAddComment();
t('her reply is shared on the same markup', await until(() => server.markups.get(docId).get(mkId).comments.length === 2 && server.markups.get(docId).get(mkId).comments[1].authorUid === 'uE'));
w.reviewClose(); await sleep(200); w.eval('render()');
t('her register shows the entry, who registered it, and that the file is now on her device', await until(() => /DRAFT DED STR/.test(w.document.getElementById('view').textContent) && /Hendra Nugroho/.test(w.document.getElementById('view').textContent) && [...w.document.querySelectorAll('#view button')].some(b => b.textContent === 'Open')));
t('a member does not get Sharing or Remove on the owner\'s entry', ![...w.document.querySelectorAll('#view button')].some(b => /Sharing|Remove/.test(b.textContent)));
t('no page script errors on the member device', errors.length === 0, errors.join(' | ').slice(0, 300));
w.close();

// ---- 3. Same member, next visit: the file is remembered on her device ----
({ w, errors } = loadPage(E, { idb: idbE, query: '&review=' + docId + '&markup=' + mkId }));
let feed = feedBytes(w, pdfBytes);
t('next time the chat link opens straight away, no file prompt', await until(() => ready(w, docId) && w.eval('reviewEditor.selectedMarkupId') === mkId) && !w.document.getElementById('ocdaAttachFile'));
clearInterval(feed); w.reviewClose(); await sleep(100); w.close();

// ---- 4. A Viewer can't see an entry shared with Members only ----
({ w, errors } = loadPage(V, { idb: new IDBFactory(), query: '&review=' + docId + '&markup=' + mkId }));
t('the viewer sees a notice that the linked document is not in their register, and asks to include their role', await until(() => /not in the shared register yet/.test(w.document.getElementById('view').textContent) && /include your role/.test(w.document.getElementById('view').textContent)));
w.eval('render()');
t('the viewer register does not list it', await until(() => /No documents registered yet/.test(w.document.getElementById('view').textContent)));
w.close();

// ---- 5. Hendra reopens and sees Elfaza's reply; he lets Viewers see it ----
({ w, errors } = loadPage(H, { idb: idbH }));
feed = feedBytes(w, pdfBytes);
w.eval('render()');
await until(() => [...w.document.querySelectorAll('#view button')].some(b => b.textContent === 'Sharing'));
w.ocdaSharing(docId);
w.document.getElementById('ocdaShareVis').value = '["member","viewer"]';
w.document.getElementById('ocdaShareSave').click();
t('the owner changes who can see it', await until(() => JSON.stringify(server.docs.get(docId).visibleTo) === '["member","viewer"]'));
await sleep(200);
w.openRegisteredDocument(docId);
await until(() => ready(w, docId) && w.eval('reviewEditor.markups.length') === 1);
w.eval('reviewSelectMarkup("' + mkId + '")');
t("the owner sees Elfaza's reply after reopening", await until(() => ready(w, docId) && /Siap, saya cek sekarang/.test(w.document.getElementById('reviewThreadList').textContent)));
clearInterval(feed); w.reviewClose(); await sleep(100); w.close();
({ w, errors } = loadPage(V, { idb: new IDBFactory() }));
w.eval('render()');
t('now the viewer sees it in the register', await until(() => /DRAFT DED STR/.test(w.document.getElementById('view').textContent)));
w.close();

// ---- 6. A document registered before this update (only on the owner's device) is shared with its markups ----
const idbOld = new IDBFactory();
({ w, errors } = loadPage(H, { idb: idbOld, shared: false }));
w.eval('render()'); await until(() => w.document.getElementById('ocdaFile'));
setFiles(w.document.getElementById('ocdaFile'), [fileOf(w, otherBytes, 'old.pdf')]);
w.document.getElementById('ocdaTitle').value = 'OLD LOCAL DRAWING'; w.ocdaUpload();
await until(() => ready(w));
const oldId = w.eval('reviewEditor.record.id');
w.reviewSetTool('pin'); pointer(w, 'pointerdown', 0.3, 0.3);
await sleep(700); w.reviewClose(); await sleep(200);
w.alsoDocs = sharedDb(H);
await w.ocdaLoad(); w.eval('render()');
t('a document registered only on this device goes into the shared register by itself, with its markups', await until(() => server.docs.has(oldId) && (server.markups.get(oldId)?.size === 1) && server.docs.get(oldId).sha256 === sha(otherBytes) && JSON.stringify(server.docs.get(oldId).visibleTo) === '["member"]'));
t('…and the owner is told it was added', await until(() => /added to the shared register/.test(toastText(w))));
w.eval('render()');
t('…and the register no longer shows it as only on this device', !/Only on this device/.test(w.document.getElementById('view').textContent));
t('a shared entry with no file link offers Add file link to its registrant', [...w.document.querySelectorAll('#view button')].some(b => b.textContent === 'Add file link'));
// Registering without a link asks first
w.confirm = () => false;
setFiles(w.document.getElementById('ocdaFile'), [fileOf(w, otherBytes, 'nolink.pdf')]);
w.document.getElementById('ocdaTitle').value = 'NO LINK'; w.document.getElementById('ocdaLink').value = ''; const before = server.docs.size; w.ocdaUpload(); await sleep(300);
t('registering without a file link asks first, and "Cancel" registers nothing', server.docs.size === before);
w.confirm = () => true;
// The project folder link: set by the owner, shown to everyone
t('the owner is asked to set up the project folder', [...w.document.querySelectorAll('#view button')].some(b => b.textContent === 'Set up project folder') && /Not set up yet/.test(w.document.getElementById('view').textContent));
w.ocdaMaybeFolderSetup();
t('the guided setup suggests the folder name and opens Google Drive', w.document.getElementById('ocdaFolderName')?.value === 'ALSO - Rusun' && w.document.getElementById('ocdaFolderDrive')?.href === 'https://drive.google.com/drive/my-drive' && /New folder/.test(w.document.getElementById('modal').textContent));
w.document.getElementById('ocdaFolderSkip').click();
t('"Skip for now" closes it and it does not come back this visit', !w.document.querySelector('#modal.show') && (w.ocdaMaybeFolderSetup(), !w.document.querySelector('#modal.show')));
w.ocdaFolderLink(); w.document.getElementById('ocdaFolderInput').value = 'javascript:alert(1)'; w.document.getElementById('ocdaFolderSave').click(); await sleep(50);
t('a folder link must be https', server.folderLink === '');
w.document.getElementById('ocdaFolderInput').value = 'https://drive.google.com/file/d/notafolder123456/view'; w.document.getElementById('ocdaFolderSave').click(); await sleep(50);
t('the project folder must be a Google Drive folder link', server.folderLink === '' && /Google Drive folder/.test(toastText(w)));
w.document.getElementById('ocdaFolderInput').value = 'https://drive.google.com/drive/folders/PROJ1abcdef12'; w.document.getElementById('ocdaFolderSave').click();
t('…saved and shown as Open project folder', await until(() => server.folderLink === 'https://drive.google.com/drive/folders/PROJ1abcdef12' && !!w.document.querySelector('#view .ocda-folder a[href="https://drive.google.com/drive/folders/PROJ1abcdef12"]')));
// A new revision from someone's own Drive becomes the active entry; the old one keeps its link and markups
w.ocdaNewRevision(docId);
t('New revision suggests the next revision number', w.document.getElementById('ocdaRevNo').value === '01');
t('…and shows the project folder beside the link field: save the file there first', /Save the file in the project folder first/.test(w.document.getElementById('modal').textContent) && !!w.document.querySelector('#modal a[href="https://drive.google.com/drive/folders/PROJ1abcdef12"]'));
setFiles(w.document.getElementById('ocdaRevFile'), [fileOf(w, rev01Bytes, 'S-101 rev01.pdf')]);
w.document.getElementById('ocdaRevLink').value = 'https://drive.google.com/drive/folders/PROJ1abcdef12'; w.document.getElementById('ocdaRevSave').click(); await sleep(80);
t('a folder link is refused where a file link is expected', /That is a folder link/.test(toastText(w)) && ![...server.docs.values()].some(d => d.supersedes === docId));
w.document.getElementById('ocdaRevLink').value = 'https://www.dropbox.com/s/abc/file.pdf'; w.document.getElementById('ocdaRevSave').click(); await sleep(80);
t('a link outside Google Drive is refused', /Paste a Google Drive file link/.test(toastText(w)) && ![...server.docs.values()].some(d => d.supersedes === docId));
setFiles(w.document.getElementById('ocdaRevFile'), [fileOf(w, pdfBytes, 'same.pdf')]);
w.document.getElementById('ocdaRevLink').value = 'https://drive.google.com/file/d/rev01/view'; const n0 = server.docs.size; w.document.getElementById('ocdaRevSave').click();
t('the same file as the current revision is refused', await until(() => /same file as the current revision/.test(toastText(w))) && server.docs.size === n0);
setFiles(w.document.getElementById('ocdaRevFile'), [fileOf(w, rev01Bytes, 'S-101 rev01.pdf')]);
w.document.getElementById('ocdaRevSave').click();
const revId = await (async () => { await until(() => [...server.docs.values()].some(d => d.supersedes === docId)); return [...server.docs.values()].find(d => d.supersedes === docId)?.id })();
t('the new revision is registered with its own link and fingerprint, naming the revision it replaces', !!revId && server.docs.get(revId).revision === '01' && server.docs.get(revId).fileLink === 'https://drive.google.com/file/d/rev01/view' && server.docs.get(revId).sha256 === sha(rev01Bytes) && JSON.stringify(server.docs.get(revId).visibleTo) === JSON.stringify(server.docs.get(docId).visibleTo));
t('the older revision keeps its link and its markups', server.docs.get(docId).fileLink === 'https://drive.google.com/file/d/abc123/view' && server.markups.get(docId)?.size >= 1);
await sleep(300); try { w.reviewClose() } catch (e) {} await sleep(100); w.eval('render()');
t('the register marks the older revision as superseded by Rev. 01', await until(() => /Superseded by Rev\. 01/.test(w.document.getElementById('view').textContent)));
w.close();

// ---- 7. A member sees the same list: Download from the link, then Open ----
({ w, errors } = loadPage(E, { idb: new IDBFactory() }));
w.eval('render()');
t('the member sees the same register, including the new revision', await until(() => /DRAFT DED STR/.test(w.document.getElementById('view').textContent) && /OLD LOCAL DRAWING/.test(w.document.getElementById('view').textContent) && /Superseded by Rev\. 01/.test(w.document.getElementById('view').textContent)));
t('she gets Download from the uploader\'s link and Open for her copy', !![...w.document.querySelectorAll('#view a[data-doc-download]')].find(a => a.href === 'https://drive.google.com/file/d/rev01/view') && [...w.document.querySelectorAll('#view button')].some(b => b.textContent === 'Open'));
t('she sees the project folder link the owner shared', !!w.document.querySelector('#view .ocda-folder a[href="https://drive.google.com/drive/folders/PROJ1abcdef12"]') && ![...w.document.querySelectorAll('#view button')].some(b => /folder link/.test(b.textContent)));
t('the register tells her to press Request access if a link asks for access', /press Request access: the project owner is told/.test(w.document.getElementById('view').textContent));
const reqBtn = [...w.document.querySelectorAll('#view button[data-request-access]')];
t('she gets Request access on the folder and on documents she has no copy of', reqBtn.length >= 2, String(reqBtn.length));
w.ocdaRequestAccess(revId);
t('Request access tells the project owner who asked, for which document, and to grant view access', await until(() => server.requests.some(r => r.from === 'uE' && /Elfaza Athika \(Member\) asks for view access \(Viewer\) to DRAFT DED STR · Rev\. 01/.test(r.text) && /review=/.test(r.link))));
t('…and confirms the owner was told', /Hendra Nugroho is told in their bell/.test(toastText(w)));
const nReq = server.requests.length; w.ocdaRequestAccess(revId); await sleep(50);
t('asking twice for the same file sends one request', server.requests.length === nReq);
w.ocdaRequestAccess();
t('the folder request names the project folder', await until(() => server.requests.some(r => /view access \(Viewer\) to the project folder/.test(r.text))));
t('no page script errors on the member device', errors.length === 0, errors.join(' | ').slice(0, 300));
w.close();

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
