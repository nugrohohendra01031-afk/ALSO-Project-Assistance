// The separate Folders and Documents workspace pages (ADR-0002), in the real workspace page (jsdom):
// the owner's one tap, native folder navigation and subfolder creation, the ISO 19650 note and life-cycle labels, uploading from the device,
// picking only from the folder, a Member's view (no upload, in-app document access, Request access), folder
// health with Approve, and a new project getting its folder by itself. Google Drive is the in-memory fake
// (tests/fake-drive.mjs) behind the app's own logic (assets/js/also-drive-project.js).
// Stamps: an Admin's Reviewed stamp and the Owner's Approved stamp on a PDF, each placed where the person chooses on the
// drawing (like a rubber stamp), with the Document Lifecycle Record; the Rejected stamp (Owner or Admin) only marks it.
// Needs: npm i --no-save jsdom@26 fake-indexeddb@6 pdf-lib@1.17.1
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { createProjectDrive, projectDriveErrorText, initialsOf } from '../assets/js/also-drive-project.js';
import * as LifecyclePdf from '../assets/js/also-lifecycle-pdf.js';
import * as SheetStatus from '../assets/js/also-sheet-status.js';
import * as FolderTemplates from '../assets/js/also-folder-templates.js';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfLib from 'pdf-lib';
import { createDriveWorld, createDriveData } from './fake-drive.mjs';

let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 8000) => { const s = Date.now(); while (Date.now() - s < ms) { try { if (f()) return true } catch (e) {} await sleep(30) } return false };
const sha = b => createHash('sha256').update(b).digest('hex');

const html = readFileSync(new URL('../project-workspace-prototype.html', import.meta.url), 'utf8');
const uiScript = readFileSync(new URL('../assets/js/also-drive-ui.js', import.meta.url), 'utf8');
const people = [
  { uid: 'uH', name: 'Hendra Nugroho', email: 'hendra@gmail.com', role: 'owner' },
  { uid: 'uA', name: 'Ari Admin', email: 'ari@gmail.com', role: 'admin' },
  { uid: 'uC', name: 'Citra Drafter', email: 'citra@gmail.com', role: 'contributor' },
  { uid: 'uE', name: 'Elfaza Athika', email: 'elfaza@gmail.com', role: 'member' }
];
let project = { id: 'P1', name: 'Rusun Kuala Tungkal', ownerUid: 'uH', roles: Object.fromEntries(people.map(p => [p.uid, p.role])), memberInfo: Object.fromEntries(people.map(p => [p.uid, { name: p.name, email: p.email }])) };
const world = createDriveWorld(), store = {}, register = new Map(), markups = new Map(), lifecycle = new Map(), cleared = [], inboxLog = [], clearedDocInbox = [];
const deny = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
const clone = x => JSON.parse(JSON.stringify(x));
function docsDb(me) {
  const mgr = ['owner', 'admin'].includes(me.role), canAdd = ['owner', 'admin', 'contributor'].includes(me.role);
  // Owner's rule: the Owner, the Admins and the Contributors see every submitted document.
  const see = d => mgr || me.role === 'contributor' || (d.visibleTo || []).includes(me.role) || d.ownerUid === me.uid;
  return {
    role: () => me.role, uid: () => me.uid, name: () => me.name, canWrite: () => me.role !== 'viewer',
    list: async () => [...register.values()].filter(see).map(d => ({ ...clone(d), shared: true })),
    register: async r => { if (!canAdd) throw deny(); if (store.config && !r.driveFileId) throw deny(); if ((r.sheets || []).some(x => x.ad || x.od)) throw deny(); const rec = { ...clone(r), status: 'shared', projectId: 'P1', ownerUid: me.uid, ownerName: me.name, createdAt: new Date().toISOString() }; if (!rec.revCode) { delete rec.revCode; delete rec.pNo; delete rec.cNo } if (!(rec.sheets || []).length) delete rec.sheets; if (!(rec.removed || []).length) delete rec.removed; register.set(r.id, rec) },
    setStatus: async (id, st, o = {}) => { const d = register.get(id), from = d.status || 'shared';
      const ok = (st === 'reviewed' && from === 'shared' && me.role === 'admin') || (['published', 'partial'].includes(st) && ['shared', 'reviewed'].includes(from) && me.role === 'owner' && o.publishedFileId && (from === 'shared') === (o.from === 'shared') && (st === 'published' || !o.revCode))
        || (st === 'returned' && ((from === 'shared' && me.role === 'admin') || (['shared', 'reviewed'].includes(from) && me.role === 'owner')))
        || (st === 'shared' && me.role === 'admin' && (from === 'reviewed' || (from === 'returned' && project.roles[d.returnedBy] === 'admin')))
        || (st === 'archived' && ((['published', 'partial'].includes(from) && mgr) || (from === 'returned' && canAdd)));
      if (!ok) throw deny(); d.status = st; if (o.sheets) d.sheets = clone(o.sheets); if (o.revCode && st === 'published') { d.revCode = o.revCode; d.cNo = o.cNo }
      if (st === 'returned') { d.returnedBy = me.uid; d.returnedAt = new Date().toISOString() }
      if (st === 'shared') { ['reviewedBy', 'reviewedAt', 'reviewedFileId', 'reviewedLink', 'returnedBy', 'returnedAt'].forEach(k => delete d[k]); d.reopenedBy = me.uid }
      if (st === 'partial') { d.approvedBy = me.uid; d.approvedAt = new Date().toISOString(); d.publishedFileId = o.publishedFileId; d.publishedLink = o.publishedLink; if (o.from === 'shared') d.reviewSkipped = true }
      if (st === 'reviewed') { d.reviewedBy = me.uid; d.reviewedAt = new Date().toISOString(); if (o.reviewedFileId) { d.reviewedFileId = o.reviewedFileId; d.reviewedLink = o.reviewedLink } }
      if (st === 'published') { d.approvedBy = me.uid; d.approvedAt = new Date().toISOString(); d.publishedFileId = o.publishedFileId; d.publishedLink = o.publishedLink; if (o.from === 'shared') d.reviewSkipped = true }
      if (st === 'archived') { d.archivedBy = me.uid; d.archivedAt = new Date().toISOString(); if (o.supersededBy) d.supersededBy = o.supersededBy } },
    updateFolder: async (id, f) => { if (!mgr) throw deny(); const d = register.get(id); if (d) Object.assign(d, { sourceFolderId: f.sourceFolderId || '', sourceFolderPath: f.sourceFolderPath || '', folderCode: f.folderCode || '' }) },
    updateRegistry: async (id, f) => { const d = register.get(id); if (!(d && (d.ownerUid === me.uid || mgr))) throw deny(); const title = String(f && f.title || '').trim(); if (!title || title.length > 200) throw new Error('Invalid document title.'); d.title = title; },
    share: async () => {}, remove: async id => register.delete(id), load: async id => ({ list: clone(markups.get(id) || []), scales: {}, pageOrder: null, log: [] }),
    saveMarkup: async (id, m) => { const st = m.geometry && m.geometry.type, was = (markups.get(id) || []).find(x => x.id === m.id), geo = g => JSON.stringify(Object.fromEntries(Object.entries(g || {}).filter(([k]) => !['flat', 'flatBy', 'flatAt', 'flatAuto'].includes(k)))), flatOnly = was && geo(was.geometry) === geo(m.geometry);
      // Rules (per-sheet review): a flattened mark keeps its shape; only the lock fields change by the placer or Close review (Owner, Admin).
      if (was && was.geometry && was.geometry.flat && !flatOnly) throw deny();
      if (was && flatOnly && JSON.stringify(was.geometry) !== JSON.stringify(m.geometry) && !(was.authorUid === me.uid || ['owner', 'admin'].includes(me.role))) throw deny();
      if (m.kind === 'stamp' && !flatOnly && !((st === 'reviewed' && me.role === 'admin') || (['approved', 'approved_as_noted', 'for_construction'].includes(st) && me.role === 'owner') || (['under_review', 'revise_resubmit', 'rejected', 'superseded'].includes(st) && ['owner', 'admin'].includes(me.role)) || (['draft', 'for_review'].includes(st) && ['owner', 'admin', 'contributor'].includes(me.role)))) throw deny(); const l = markups.get(id) || []; markups.set(id, l.filter(x => x.id !== m.id).concat([clone(m)])) },
    deleteMarkup: async (id, mid) => { markups.set(id, (markups.get(id) || []).filter(x => x.id !== mid)) }, saveState: async () => {},
    saveLifecycle: async (id, r) => { if (me.role !== 'owner' || !['shared', 'reviewed'].includes(register.get(id).status)) throw deny(); lifecycle.set(id, clone(r)) },
    getLifecycle: async id => lifecycle.has(id) ? clone(lifecycle.get(id)) : null,
    clearReview: async id => { if (me.role !== 'owner') throw deny(); cleared.push(id); markups.delete(id) },
    folderLink: () => store.folderLink || '', ownerName: () => 'Hendra Nugroho', requestAccess: async () => true, setFolderLink: async l => { store.folderLink = l }
  };
}
function loadPage(me, { query = '', connected = false, idb = new IDBFactory() } = {}) {
  const errors = [], vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Not implemented|Could not load script/.test(e.message)) errors.push(e.message) });
  vc.on('error', (...a) => { const m = a.map(x => String(x && x.stack || x)).join(' '); if (!/Local document storage unavailable/.test(m)) errors.push(m) });
  const dom = new JSDOM(html, {
    url: 'https://also.test/project-workspace-prototype.html?project=P1' + query, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) { w.indexedDB = idb; w.IDBKeyRange = IDBKeyRange; w.fetch = () => Promise.reject(new Error('offline test')); w.scrollTo = () => {}; w.confirm = () => true; w.open = () => null; w.URL.createObjectURL = () => 'blob:test'; w.URL.revokeObjectURL = () => {} }
  });
  const w = dom.window;
  if (!(w.crypto && w.crypto.subtle)) Object.defineProperty(w, 'crypto', { configurable: true, value: globalThis.crypto });
  w.workspaceLanguage = 'en';
  w.alsoProjectMembers = people.map(p => ({ ...p }));
  w.alsoCurrentUser = { uid: me.uid, name: me.name, email: me.email };
  w.alsoCurrentProject = { id: 'P1', name: project.name };
  w.alsoChat = { canPost: () => true, syncCounts: () => {}, postReviewMention: async () => {} };
  w.alsoInbox = {
    unread: () => 0,
    panelHTML: () => '',
    markAll: () => {},
    markChannel: () => {},
    notifyDocument: (rec, text, link, except = [], opts = {}) => { inboxLog.push({ by: me.uid, byRole: me.role, docId: rec && rec.id, ownerUid: rec && rec.ownerUid, text, link, except, opts }) },
    clearDoc: docId => { clearedDocInbox.push({ by: me.uid, docId }) },
    reconcileDocs: () => {},
    markLink: () => {}
  };
  w.alsoDocs = docsDb(me);
  w.alsoDriveInitials = (n, e) => initialsOf(n, e);
  w.alsoLifecyclePdf = LifecyclePdf;
  w.alsoSheets = SheetStatus;
  w.alsoFolderTemplates = FolderTemplates;
  w.ALSO_PDFLIB = pdfLib;
  w.eval(uiScript);
  w.eval('var __toastRaw=toast;toast=function(m){(window.__toasts=window.__toasts||[]).push(String(m));return __toastRaw.apply(this,arguments)}');
  const drive = world.account(me.email, { connected });
  w.alsoDrive = createProjectDrive({ drive, data: createDriveData(store, me, () => project), getProject: () => project, getUser: () => me, getRole: () => project.roles[me.uid] || '', lang: () => 'en' });
  w.alsoDriveText = e => projectDriveErrorText(e, 'en') || (e && e.message) || String(e);
  w.eval('current="documents";activeProject={id:"P1",name:"Rusun Kuala Tungkal",description:"",memberUids:["uH","uA","uC","uE"]};projects=[activeProject]');
  w.reviewEnsurePdfJs = async () => { throw new Error('no review in this test') };
  return { w, drive, errors, start: async () => { await w.alsoDrive.load(); w.ocdaDriveAfterLoad(); w.eval('render()'); await sleep(50) } };
}
const $ = (w, s) => w.document.querySelector(s);
const text = (w, s) => ($(w, s) || {}).textContent || '';
const toast = w => text(w, '#toast');
const fileOf = (w, bytes, name, type = 'application/acad') => { const f = new w.File([bytes], name, { type }); Object.defineProperty(f, 'arrayBuffer', { value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }); return f };

// ---- 1. The owner opens Documents in a project without a folder ----
let P = loadPage(people[0]);
await P.start();
let w = P.w;
t('Documents shows the ISO 19650 life-cycle note', /ISO 19650 DOCUMENT LIFE CYCLE/.test(text(w, '.ocda-iso')) && /Published/.test(text(w, '.ocda-iso')) && /only the Owner's approval makes a revision official/.test(text(w, '.ocda-iso')));
t('the owner gets the one-tap card (Connect Google Drive), no console steps', /Connect Google Drive/.test(text(w, '#modal.show')) && !/console|API key|Client ID|OAuth/i.test(text(w, '#modal')));
t('there is no local file input for registering', !$(w, '#ocdaFile') && !$(w, '#ocdaLink'));
$(w, '#modal.show [data-drive-setup]').click();
t('one tap: YYMMDD-prefixed folder is created cleanly in the owner\'s Drive, with sibling - ARCHIVE outside (no 03 PUBLISHED / 04 ARCHIVE clutter inside)', await until(() => store.config && /Project folder ready/.test(toast(w))) && /^\d{6} ALSO - Rusun Kuala Tungkal$/.test(world.files.get(store.config.folderId).name) && !store.config.stages.published && /^\d{6} ALSO - Rusun Kuala Tungkal - ARCHIVE$/.test(world.files.get(store.config.stages.archive).name) && world.files.get(store.config.stages.archive).parents[0] === world.files.get(store.config.folderId).parents[0] && ![...world.files.values()].some(f => f.parents[0] === store.config.folderId && /03 PUBLISHED|04 ARCHIVE/.test(f.name || '')));
const folderId = store.config.folderId;
const perm = em => (world.perms.get(folderId) || []).find(p => p.emailAddress === em);
t('the team is shared automatically: Admin edits, Contributor and Member view', perm('ari@gmail.com')?.role === 'writer' && perm('citra@gmail.com')?.role === 'reader' && perm('elfaza@gmail.com')?.role === 'reader');
w.eval('render()'); await sleep(30);
t('Documents keeps the ISO lifecycle and register without folder sources (no folder browser, My Google Drive, or My Devices)', /ISO 19650 DOCUMENT LIFE CYCLE/.test(text(w, '.ocda-iso')) && !$(w, '.ocda-drive') && !$(w, '.ocda-personal-drive-panel') && !$(w, '.ocda-device-panel') && !$(w, '#ocdaDriveFile') && !$(w, '[data-drive-pick]'));
w.eval("go('folders')");
t('the native Folders page shows the project folder and Folder health without Drive redirects', await until(() => /ALSO - Rusun Kuala Tungkal/.test(text(w, '.ocda-drive')) && !!$(w, '[data-drive-health]') && !/Open in Google Drive|Review folder/.test(text(w, '.ocda-drive')) && !$(w, '.ocda-drive a[href*="drive.google.com"]')));
t('Folders opens Shared Folder directly with an in-folder + Register document button (no stacked bottom source cards)', /Shared Folder/.test(text(w, '.ocda-project-browser')) && !!$(w, '[data-cde-register-here]') && !$(w, '.ocda-personal-drive-panel') && !$(w, '.ocda-device-panel'));
t('Shared Folder has no legacy ocdaDriveBrowserNewFolder button', !$(w, '[onclick="ocdaDriveBrowserNewFolder()"]'));
$(w, '[data-cde-register-here]').click();
t('Folders registration is zero-form automatic (no manual title, revision, or visibility inputs)', await until(() => !!$(w, '#modal.show .ocda-reg-modal')) && !$(w, '#ocdaTitle') && !$(w, '#ocdaRevision') && !$(w, '#ocdaVisible'));
t('Register document modal offers Upload from this device, Select from My Google Drive, and Previously submitted', !!$(w, '#ocdaDriveFile') && !!$(w, '[data-drive-personal]') && !!$(w, '[data-drive-pick]') && !$(w, '#ocdaFile') && !$(w, '#ocdaLink'));

// ---- 2. Upload a drawing from the device: it goes into the Owner's 01 UNREVIEWED and is submitted ----
const RV = store.config.review;
t('the review folder (01 UNREVIEWED, 02 REVIEWED) is made separately from the shared project browser', RV && world.files.get(RV.unreviewedId).name === '01 UNREVIEWED' && !$(w, '[data-drive-review-folder]'));
const dwg = new Uint8Array([68, 87, 71, 1, 2, 3, 4]);
Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, dwg, 'Column detail.dwg')] });
w.ocdaDriveRegister('upload');
t('the upload lands in the Owner\'s 01 UNREVIEWED with its name and the revision code ALSO gives it (P01)', await until(() => [...world.files.values()].some(f => f.name === 'Column detail_P01.dwg' && f.parents[0] === RV.unreviewedId)));
t('it is submitted with automatic title from file name, Drive file, fingerprint and link', await until(() => [...register.values()].some(d => d.title === 'Column detail' && d.driveFileId && d.driveParentId === RV.unreviewedId && d.sha256 === sha(dwg) && /^https:\/\/drive\.google\.com\/file\//.test(d.fileLink))));
w.eval("go('documents')"); await sleep(30);
t('the register row shows its life-cycle stage and who submitted it', /Shared · awaiting review/.test(text(w, 'table')) && /Submitted by Hendra Nugroho/.test(text(w, '.ocda-history')));
t('the project folder and the review folder sit in My Drive / ALSO / ALSO PROJECT ASSISTANT, nothing loose', (() => { const pf = [...world.files.values()].find(f => f.tag === 'project-assistant' && f.owners[0].emailAddress === 'hendra@gmail.com'); return pf && world.files.get(folderId).parents[0] === pf.id && world.files.get(RV.folderId).parents[0] === pf.id && world.files.get(pf.parents[0]).name === 'ALSO' })());
w.eval("go('folders')"); await sleep(30);
$(w, '[data-cde-register-here]').click();
t('the register modal says where the file goes: the Owner\'s 01 UNREVIEWED', await until(() => /REVIEW › 01 UNREVIEWED/.test(text(w, '.ocda-drive-form'))));
w.closeModal();
// Shared Folder: clicking an unregistered file row opens universal File actions modal (Register to project / Download locally)
const sharedUnreg = world.addFile({ name: 'Shared Unreg.dwg', mimeType: 'application/acad', parents: [folderId], ownerEmail: 'hendra@gmail.com', byApp: true, bytes: new Uint8Array([1, 2, 3, 4]) });
await w.ocdaCdeRefresh();
t('Shared Folder shows clean clickable rows without inline row buttons', await until(() => !!$(w, '[data-browser-file="' + sharedUnreg + '"]')) && !$(w, '.ocda-project-browser [onclick^="ocdaDriveBrowserOpenFile"]'));
$(w, '[data-browser-file="' + sharedUnreg + '"]').click();
t('clicking a Shared Folder file opens universal File actions (Register to project, Download locally, Drive, Copy link)', await until(() => !!$(w, '#modal.show [data-fa-register]') && !!$(w, '#modal.show [data-fa-download]') && !!$(w, '#modal.show [data-fa-drive]') && !!$(w, '#modal.show [data-fa-copy]')));
$(w, '#modal.show [data-fa-register]').click();
t('Register to project registers the Shared Folder file automatically without a form', await until(() => [...register.values()].some(d => d.title === 'Shared Unreg' && d.driveParentId === RV.unreviewedId)));
// An older submissions folder of one's own (before this update): ALSO's own list, Google's picker only as a fallback
$(w, '[data-cde-register-here]').click();
await until(() => $(w, '[data-drive-pick]'));
$(w, '[data-drive-pick]').click();
t('without an older submissions folder the list says so, with Google\'s picker as the fallback', await until(() => /No files in your submissions folder yet/.test(text(w, '#ocdaFileList'))) && !!$(w, '#ocdaFileList [data-drive-google]') && !P.drive.calls.some(c => c[0] === 'pick'));
const oldRoot = await P.drive.createFolder('ALSO - Rusun Kuala Tungkal - SUBMISSIONS (Hendra Nugroho)'), oldWip = await P.drive.createFolder('01 WIP', oldRoot.id), oldShared = await P.drive.createFolder('02 SHARED', oldRoot.id);
store.submit = { uH: { folderId: oldRoot.id, wipId: oldWip.id, sharedId: oldShared.id, sharedWith: [] } }; w.alsoDrive.state.mySubmit = store.submit.uH;
$(w, '[data-drive-pick]').click();
const draft = world.addFile({ name: 'B1 beam draft.dwg', mimeType: 'application/acad', parents: [store.submit.uH.wipId], ownerEmail: 'hendra@gmail.com', byApp: true, modifiedTime: '2026-12-24T03:00:00Z' });
$(w, '[data-drive-pick]').click();
await until(() => $(w, '[data-drive-use="' + draft + '"]'));
t('a file still in 01 WIP is listed as 01 WIP', /B1 beam draft\.dwg/.test(text(w, '#ocdaFileList')) && /01 WIP/.test(text(w, '#ocdaFileList')));
$(w, '[data-drive-use="' + draft + '"]').click();
t('Submit from the list registers it and moves it into the Owner\'s 01 UNREVIEWED', await until(() => [...register.values()].some(d => d.title === 'B1 beam draft' && d.driveFileId === draft)) && world.files.get(draft).parents[0] === RV.unreviewedId && world.files.get(draft).name === 'B1 beam draft.dwg');
// Pick a file outside the folder: refused
const outside = world.addFile({ name: 'Private.pdf', parents: ['root_hendra@gmail.com'], ownerEmail: 'hendra@gmail.com' });
P.drive.next.pick = [outside];
const before = register.size;
w.ocdaDriveRegister('pick');
t('a file picked from outside the project folder is refused with a plain message', await until(() => /outside the project folder/.test(toast(w))) && register.size === before);
t('no page errors (owner)', P.errors.length === 0, P.errors.join(' | ').slice(0, 300));
w.close();

// ---- 3. A Member: views, can't add, gets her copy from Drive, asks for edit access ----
P = loadPage(people[3]);
await P.start(); w = P.w;
w.eval("go('folders')"); await sleep(50);
t('a Member sees the shared project folder with view-only access', /You can view this project folder\./.test(text(w, '.ocda-drive')) && !$(w, '[onclick="ocdaDriveBrowserNewFolder()"]') && !$(w, '.ocda-personal-drive-panel') && !$(w, '.ocda-device-panel'));
w.eval("go('documents')"); await sleep(40);
t('a Member gets no upload or pick (Contributors submit, Admins review, the Owner approves)', !$(w, '#ocdaDriveFile') && !$(w, '[data-drive-pick]') && /Contributors submit documents, Admins review them and the Owner approves them/.test(text(w, '.card')));
await until(() => $(w, '[data-drive-copy]'));
const entry = [...register.values()][0];
w.ocdaDriveCopy(entry.id);
t('a Member cannot open a document before the Owner approves it', await until(() => /waiting for the Owner's approval/.test(toast(w))));
w.eval("go('folders')"); await sleep(40);
$(w, '[data-request-access]').click();
await until(() => $(w, '#ocdaReqSend'));
$(w, '#ocdaReqWant').value = 'edit'; $(w, '#ocdaReqNote').value = 'I update the drawings';
$(w, '#ocdaReqSend').click();
t('Request access sends an edit request to the owner', await until(() => store.requests.uE && store.requests.uE.want === 'edit' && store.bell.some(b => b.to === 'uH')));
t('no page errors (member)', P.errors.length === 0, P.errors.join(' | ').slice(0, 300));
w.close();

// ---- 3b. Working folders gate: Contributor waits until Owner/Admin prepares working folders, then uploads with folder signature ----
P = loadPage(people[2]);
await P.start(); w = P.w;
t('Documents has no My Google Drive or My Devices card for a Contributor', !$(w, '#ocdaDriveFile') && !$(w, '[data-drive-pick]') && !$(w, '.ocda-personal-drive-panel') && !$(w, '.ocda-device-panel'));
w.eval("go('folders')"); await sleep(40);
t('before working folders are prepared, a Contributor sees the working-folders gate and cannot upload yet', /Working folders not prepared yet/.test(text(w, '.ocda-wf-gate')) && !$(w, '#ocdaDriveFile') && !$(w, '[data-drive-personal]'));
w.close();
// Admin prepares the project's working folders (01. Gambar DED/Struktur -> DED-STR, 02. Gambar DED/Arsitektur -> DED-ARS)
P = loadPage(people[1], { connected: true });
await P.start(); w = P.w;
w.eval("go('folders')"); await sleep(40);
t('Admin sees "Prepare working folders" on the project folder bar', !!$(w, '[data-drive-prepare-folders]') && /Prepare working folders/.test(text(w, '[data-drive-prepare-folders]')));
$(w, '[data-drive-prepare-folders]').click();
await until(() => $(w, '#modal.show [data-wf-save]'));
w.ocdaWfPreset('Custom Project');
$(w, '#ocdaWfPath').value = '01. Gambar DED/Struktur'; $(w, '#ocdaWfCode').value = 'DED-STR'; w.ocdaWfAdd();
$(w, '#ocdaWfPath').value = '02. Gambar DED/Arsitektur'; $(w, '#ocdaWfCode').value = 'DED-ARS'; w.ocdaWfAdd();
$(w, '#modal.show [data-wf-save]').click();
t('Admin prepares working folders: Drive folders created and saved on drive/config', await until(() => store.config && store.config.workingFolders && Object.values(store.config.workingFolders).some(x => x.code === 'DED-STR')));
w.close();
const wfStrId = Object.keys(store.config.workingFolders).find(id => store.config.workingFolders[id].code === 'DED-STR');

P = loadPage(people[2]);
await P.start(); w = P.w;
w.eval("go('folders')"); await sleep(40);
// Contributor opens 01. Gambar DED -> Struktur directly from Shared Folder (even before connecting Google Drive!)
t('after working folders are prepared, a Contributor sees the shared CDE folders immediately without connecting Drive, plus + Register document',
  !!$(w, '.ocda-project-browser') && /01\. Gambar DED/.test(text(w, '.ocda-cde-pane')) && !!$(w, '[data-cde-register-here]'));
await w.ocdaDriveBrowserEnter('__vpath:01. Gambar DED');
await until(() => /Struktur/.test(text(w, '.ocda-cde-pane')));
await w.ocdaDriveBrowserEnter(wfStrId);
await until(() => /DED-STR/.test(text(w, '.ocda-cde-crumbs')));
t('a Contributor has no Folder health (Owner and Admin)', !$(w, '[data-drive-health]'));
t('a Contributor can request Drive access when their permission is not verified', !!$(w, '[data-request-access]'));
// Clicking + Register document inside Struktur locks directly to 01. Gambar DED/Struktur (DED-STR) without a dropdown!
$(w, '[data-cde-register-here]').click();
t('opening + Register document inside an opened working folder locks directly to that folder (DED-STR) with zero dropdown',
  await until(() => !!$(w, '#modal.show .ocda-reg-modal') && /TARGET WORKING FOLDER/.test(text(w, '.ocda-target-wf')) && /DED-STR/.test(text(w, '.ocda-target-wf')) && !$(w, '#ocdaTargetFolder') && !!$(w, '#ocdaDriveFile') && !!$(w, '[data-drive-personal]') && !!$(w, '[data-drive-pick]')));
// Choosing a file is not a tap Google accepts for its window: without a Drive connection ALSO asks for one tap first
t('the Contributor is not connected to Drive yet', !P.drive.connected());
Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, new Uint8Array([9, 8, 7]), 'Grid layout.dwg')] });
w.ocdaDriveRegister('upload');
t('uploading without a Drive connection asks for one tap on Continue (no blocked Google window)', await until(() => $(w, '#modal.show [data-drive-continue]')) && !P.drive.calls.some(c => c[0] === 'connect' && c[1] === P.drive.email));
$(w, '#modal.show [data-drive-continue]').click();
t('Continue opens Google\'s window from that tap, then the same file uploads with DED-STR signature and folder binding', await until(() => [...register.values()].some(d => d.title === 'Grid layout' && d.folderCode === 'DED-STR' && d.sourceFolderId === wfStrId)) && P.drive.calls.some(c => c[0] === 'connect' && c[1] === P.drive.email) && world.files.get([...register.values()].find(d => d.title === 'Grid layout').driveFileId).name === 'DED-STR_Grid layout_P01.dwg');
// A blocked Google window (any other step) also ends in the Continue button, and the step runs after it
P.drive.expire();
let blockedOnce = true; const realConnect = P.drive.connect;
P.drive.connect = async (...a) => { if (blockedOnce) { blockedOnce = false; throw Object.assign(new Error('blocked'), { code: 'popup-blocked' }) } return realConnect(...a) };
$(w, '[data-cde-register-here]').click();
await until(() => $(w, '[data-drive-pick]'));
$(w, '[data-drive-pick]').click();
await until(() => $(w, '#ocdaFileList [data-drive-google]'));
$(w, '#ocdaFileList [data-drive-google]').click();
t('a blocked Google window shows Continue instead of an error', await until(() => $(w, '#modal.show [data-drive-continue]')) && !/blocked/i.test(text(w, '#toast')));
$(w, '#modal.show [data-drive-continue]').click();
t('after Continue the same step carries on (Google\'s picker opens at the Owner\'s 01 UNREVIEWED)', await until(() => P.drive.calls.some(c => c[0] === 'pick' && c[1].folderId === store.config.review.unreviewedId)));
w.eval("go('folders')"); await sleep(40);
await w.ocdaDriveBrowserEnter(wfStrId);
const folderFile = new Uint8Array([68, 87, 71, 45, 70, 79, 76, 68]);
$(w, '[data-cde-register-here]').click();
await until(() => $(w, '#ocdaDriveFile'));
Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, folderFile, 'Site plan.dwg')] });
w.ocdaDriveRegister('upload');
t('a Contributor can submit a local file directly from the opened folder\'s Register document modal', await until(() => [...register.values()].some(d => d.title === 'Site plan' && d.driveParentId === RV.unreviewedId && d.folderCode === 'DED-STR')));
const personalSrc = world.addFile({ name: 'My Drive Plan.dwg', mimeType: 'application/acad', parents: ['root_citra@gmail.com'], ownerEmail: 'citra@gmail.com', bytes: new Uint8Array([68, 87, 71, 9, 9, 9]) });
P.drive.next.pick = [personalSrc];
$(w, '[data-cde-register-here]').click();
await until(() => $(w, '[data-drive-personal]'));
$(w, '[data-drive-personal]').click();
t('a Contributor can register a file from My Google Drive directly from the opened folder with DED-STR signature', await until(() => [...register.values()].some(d => d.title === 'My Drive Plan' && d.driveParentId === RV.unreviewedId && d.folderCode === 'DED-STR')) && world.files.get([...register.values()].find(d => d.title === 'My Drive Plan').driveFileId).name === 'DED-STR_My Drive Plan_P01.dwg');
t('no page errors (contributor)', P.errors.length === 0, P.errors.join(' | ').slice(0, 300));
w.close();

// ---- 3c. Installed app: back from Google in the same window, the step the tap was for carries on ----
P = loadPage(people[2], { connected: true }); w = P.w;
w.sessionStorage.setItem('also.drive.returned', 'ok');
w.localStorage.setItem('also.drive.resume', JSON.stringify({ what: 'files', pid: 'P1', at: Date.now() }));
await P.start();
t('back from Google, ALSO opens the file list the tap was for', await until(() => /No files in your submissions folder yet|Grid layout\.dwg/.test(text(w, '#ocdaFileList'))) && !w.sessionStorage.getItem('also.drive.returned') && !w.localStorage.getItem('also.drive.resume'));
w.close();
P = loadPage(people[2], { connected: true }); w = P.w;
w.sessionStorage.setItem('also.drive.returned', 'not-granted');
await P.start();
t('pressing Cancel at Google gives a plain message, nothing breaks', /ALSO needs permission/.test(toast(w)) && P.errors.length === 0);
w.close();

// ---- 3d. Mismatched Google account: immediately detached, NEVER leaks the other account's email, asks to connect own ALSO account ----
{
  const me = people.find(p => p.role === 'admin') || people[1];
  P = loadPage(me, { connected: true }); w = P.w;
  await P.start();
  P.drive.connectedEmail = () => 'someone.else@gmail.com';
  const anyDoc = [...register.values()][0];
  w.ocdaDriveCopy(anyDoc.id);
  t('a mismatched Google Drive token is immediately detached and prompts to connect the signed-in ALSO account (NEVER showing another user\'s email)',
    await until(() => $(w, '#modal.show [data-drive-switch]')) &&
    !P.drive.connected() &&
    !/someone\.else@gmail\.com/.test(text(w, '#modal')) &&
    new RegExp(me.email.replace('.', '\\.')).test(text(w, '#modal')));
  P.drive.connectedEmail = () => me.email;
  P.drive.next.pick = [anyDoc.publishedFileId || anyDoc.driveFileId];
  $(w, '#modal.show [data-drive-switch]').click();
  t('after connecting with their own ALSO account, the same step carries on and the document opens', await until(() => /Got your copy|Opening/.test(toast(w))) && P.errors.length === 0, toast(w));
  await sleep(300);
  w.close();
}

// ---- 4. The owner's folder health: people, the request, files; Approve ----
P = loadPage(people[0], { connected: true });
await P.start(); w = P.w;
w.eval("go('folders')"); await sleep(40);
t('the owner sees the access request on the folder bar', /1 access request/.test(text(w, '.ocda-drive')));
w.ocdaDriveHealth();
t('folder health lists the folder, people with their Drive access, the request and the files', await until(() => $(w, '.ocda-health')) && /Folder OK/.test(text(w, '.ocda-health')) && /Elfaza Athika/.test(text(w, '.ocda-health')) && /Asks to edit/.test(text(w, '.ocda-health')) && /Column detail/.test(text(w, '.ocda-health')));
w.ocdaDriveDecide('uE', true);
t('Approve gives Elfaza Editor in Google Drive', await until(() => perm('elfaza@gmail.com')?.role === 'writer') && store.requests.uE.state === 'approved');
t('no page errors (folder health)', P.errors.length === 0, P.errors.join(' | ').slice(0, 300));
w.close();

// ---- 4b. A Contributor submits; an Admin reviews; the Owner approves ----
P = loadPage(people[2]);
await P.start(); w = P.w;
w.eval("go('folders')"); await sleep(30);
const k2 = new Uint8Array([75, 50, 1, 2]);
w.ocdaCdeRegisterModal(wfStrId);
await until(() => $(w, '#ocdaDriveFile'));
Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, k2, 'Beam schedule.dwg')] });
w.ocdaDriveRegister('upload');
if (!P.drive.connected()) { await until(() => $(w, '#modal.show [data-drive-continue]')); $(w, '#modal.show [data-drive-continue]').click() }
t('the Contributor\'s submission goes into the Owner\'s 01 UNREVIEWED (Google keeps her as the file\'s owner)', await until(() => [...register.values()].some(d => d.title === 'Beam schedule')) && (() => { const f = world.files.get([...register.values()].find(d => d.title === 'Beam schedule').driveFileId); return f.parents[0] === RV.unreviewedId && f.owners[0].emailAddress === 'citra@gmail.com' })());
w.eval("go('documents')"); await sleep(30);
t('the Contributor has no Review or Approve button', !$(w, '[data-doc-review]') && !$(w, '[data-doc-approve]'));
w.close();
const beam = [...register.values()].find(d => d.title === 'Beam schedule');
P = loadPage(people[1]); await P.start(); w = P.w;
w.eval("go('folders')"); await sleep(40);
t('an Admin can request Owner review of Drive access', !!$(w, '[data-request-access]'));
w.eval("go('documents')"); await sleep(40);
t('the Admin sees "Reviewed: pass to Owner", and no Approve or Return', !!$(w, '[data-doc-review]') && !$(w, '[data-doc-approve]') && !/Return/.test(text(w, 'table')));
w.ocdaDriveReview(beam.id);
t('the Admin passes it to the Owner', await until(() => register.get(beam.id).status === 'reviewed' && register.get(beam.id).reviewedBy === 'uA'));
t('the reviewed file is in the Owner\'s 02 REVIEWED as S4-AA_<code_name> (ISO 19650 status code + folder signature)', (() => { const f = world.files.get(register.get(beam.id).reviewedFileId), dir = f && world.files.get(f.parents[0]); return f && f.name === 'S4-AA_DED-STR_Beam schedule_P01.dwg' && dir && dir.name === '02 REVIEWED' && dir.id === RV.reviewedId })());
t('Documents explains the codes: own name in 01 UNREVIEWED, S4 with initials, A1 (UK National Annex)', /ISO 19650 status codes \(UK National Annex\)/.test(text(w, '.ocda-codes')) && /01 UNREVIEWED/.test(text(w, '.ocda-codes')) && !/S3/.test(text(w, '.ocda-codes')) && /S4-HN/.test(text(w, '.ocda-codes')) && /A1/.test(text(w, '.ocda-codes')));
t('Documents shows the folder signature badge and home working folder path on the register row', /DED-STR/.test(text(w, 'table')) && /01\. Gambar DED\/Struktur/.test(text(w, '.ocda-doc-folder')));
w.close();
P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
await until(() => $(w, '[data-doc-approve]'));
t('the Owner sees Approve and the trail so far', !!$(w, '[data-doc-approve]') && /Reviewed by Ari Admin/.test(text(w, 'table')));
w.ocdaDriveApprove(beam.id);
const off = () => register.get(beam.id).publishedFileId && world.files.get(register.get(beam.id).publishedFileId);
t('Approve copies it into its home working folder (01. Gambar DED/Struktur) in the Owner\'s Drive; the Owner owns the official copy', await until(() => off() && /Approved/.test(toast(w))) && off().parents[0] === wfStrId && off().owners[0].emailAddress === 'hendra@gmail.com' && off().name === 'A1_DED-STR_Beam schedule_C01.dwg' && register.get(beam.id).revCode === 'C01');
w.eval('render()'); await sleep(30);
t('the row shows Published and the full trail: submitted, reviewed, approved', /Published · approved by Owner/.test(text(w, 'table')) && /Submitted by Citra Drafter[\s\S]*Reviewed by Ari Admin[\s\S]*Approved by Hendra Nugroho/.test(text(w, 'table')));
// The Owner's own upload (still Shared) can be approved without the Admin, recorded as such
const own = [...register.values()].find(d => d.title === 'Column detail');
w.confirm = () => true;
w.ocdaDriveApprove(own.id);
t('the Owner may approve without the Admin review; it is recorded', await until(() => register.get(own.id).status === 'published' && register.get(own.id).reviewSkipped === true));
w.eval('render()'); await sleep(30);
t('the register shows "Admin review skipped by Owner"', /Admin review skipped by Owner/.test(text(w, 'table')));
w.close();
// The Member can now open the published document from the Owner's folder
P = loadPage(people[3]); await P.start(); w = P.w;
P.drive.next.pick = [register.get(beam.id).publishedFileId];
w.eval('ocdaDocs').length;
w.ocdaDriveCopy(beam.id);
t('a Member opens the published document from the Owner\'s folder', await until(() => /Got your copy/.test(toast(w))));
w.close();

// ---- 4c. A PDF: stamped in the review workspace (Admin's Reviewed stamp, Owner's Approved stamp) ----
{
  const src = await pdfLib.PDFDocument.create(), f = await src.embedFont(pdfLib.StandardFonts.Helvetica);
  src.addPage([842, 595]).drawText('FOUNDATION PLAN', { x: 40, y: 40, size: 20, font: f }); src.addPage([842, 595]);
  const pdfBytes = new Uint8Array(await src.save());
  const fakePdf = { numPages: 2, getPage: async n => ({ getViewport: () => ({ width: 842, height: 595 }) }), getData: async () => pdfBytes.slice(), destroy() {}, loadingTask: { destroy() {} } };
  // One stamp button (owner, 2026-12-25) opens the list of stamps this person may use on this document.
  const menuTypes = w => { w.reviewStampMenu(true); const l = [...w.document.querySelectorAll('#reviewStampMenu [data-review-stamp]')].map(b => b.dataset.reviewStamp); w.reviewStampMenu(false); return l };
  const pick = async (w, type) => { $(w, '#reviewStampBtn').click(); await until(() => $(w, '#reviewStampMenu')); $(w, `#reviewStampMenu [data-review-stamp="${type}"]`).click(); return until(() => w.reviewEditor.placing && w.reviewEditor.placing.type === type) };
  const openStamp = async (P, id) => { const w = P.w; await until(() => $(w, '[data-doc-stamp]')); w.ocdaOpenToStamp(id); await until(() => w.reviewEditor && w.reviewEditor.record && w.reviewEditor.record.id === id && $(w, '#reviewStampBar')); await sleep(50); w.reviewEditor.pdf = fakePdf; w.reviewRefreshStampBar() };
  P = loadPage(people[2], { connected: true }); await P.start(); w = P.w;
  w.eval("go('folders')"); await sleep(30);
  w.ocdaCdeRegisterModal(wfStrId);
  await until(() => $(w, '#ocdaDriveFile'));
  Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, pdfBytes, 'Foundation plan.pdf', 'application/pdf')] });
  w.ocdaDriveRegister('upload');
  t('a PDF is submitted into the Owner\'s 01 UNREVIEWED as <code_name>_P01 (folder signature + revision code given by ALSO)', await until(() => [...register.values()].some(d => d.title === 'Foundation plan')) && world.files.get([...register.values()].find(d => d.title === 'Foundation plan').driveFileId).name === 'DED-STR_Foundation plan_P01.pdf' && [...register.values()].find(d => d.title === 'Foundation plan').revCode === 'P01');
  t('a Contributor gets only DRAFT and FOR REVIEW, never a decision stamp', await until(() => w.reviewEditor && w.reviewEditor.record) && (await sleep(200), !$(w, '#reviewStampBtn') || menuTypes(w).join() === 'draft,for_review'), $(w, '#reviewStampBtn') ? menuTypes(w).join() : 'no stamp button');
  await until(() => (w.__toasts || []).some(m => /^Submitted:/.test(m))); w.reviewClose(); await sleep(50); w.close();
  const plan = [...register.values()].find(d => d.title === 'Foundation plan');
  const mk = id => markups.get(id) || [];
  // ---- The Admin stamps each sheet; nothing moves until Close review ----
  P = loadPage(people[1], { connected: true }); await P.start(); w = P.w;
  await until(() => $(w, '[data-doc-stamp]'));
  const actsA = w.ocdaStageActions(w.ocdaDocs.find(d => d.id === plan.id));
  t('for a PDF the Admin gets "Open to review" (each sheet is stamped in the review workspace), not the plain button', /data-doc-stamp/.test(actsA) && /Open to review/.test(actsA) && !/data-doc-review/.test(actsA), actsA);
  await openStamp(P, plan.id);
  t('the header has one stamp button, an icon, and no separate stamp buttons', !!$(w, '#reviewStampBtn svg.review-icon') && $(w, '#reviewStampBtn').textContent.trim() === '' && $(w, '#reviewStampBtn').getAttribute('aria-label') === 'Stamps' && !$(w, '#reviewStampBar [data-review-stamp]'));
  t('the header shows how many sheets still need the Admin\'s decision', /2 \/ 2 open/.test(text(w, '#reviewCloseBar')) && !$(w, '[data-close-review]'));
  const adminList = menuTypes(w);
  t('the Admin\'s list: the sheet decisions REVIEWED, REVISE AND RESUBMIT, REJECTED, then DRAFT, FOR REVIEW, UNDER REVIEW (no Owner stamps, no SUPERSEDED)', adminList.join() === 'reviewed,revise_resubmit,rejected,draft,for_review,under_review', adminList.join());
  $(w, '#reviewStampBtn').click(); await until(() => $(w, '#reviewStampMenu'));
  t('each decision says what it does to the sheet', /SHEET DECISION · SHEET 1/.test($(w, '#reviewStampMenu').textContent) && /This sheet passes to the Owner/.test($(w, '#reviewStampMenu').textContent) && /Stamp remaining sheets/.test($(w, '#reviewStampMenu').textContent));
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  t('Escape closes the list', !$(w, '#reviewStampMenu'));
  await pick(w, 'reviewed');
  t('pressing the stamp asks where it goes: tap or drag it on the drawing, then Stamp here', await until(() => $(w, '#reviewStampPlace')) && /Tap or drag to place the REVIEWED stamp/.test($(w, '#reviewStampPlace').textContent) && !!w.reviewEditor.placing);
  t('the stamp being placed shows on the drawing, see-through, with a frame to drag', !!w.document.querySelector('#reviewOverlay [data-review-placing] rect.review-stamp-handle') && !!w.document.querySelector('#reviewOverlay [data-review-placing] rect.review-stamp'));
  w.reviewStampCancel();
  t('Cancel puts nothing on the document', !$(w, '#reviewStampPlace') && !w.reviewEditor.placing && !w.document.querySelector('#reviewOverlay [data-review-placing]'));
  await pick(w, 'revise_resubmit');
  Object.assign(w.reviewEditor.placing, { pageIndex: 1, x: 0.5, y: 0.5 });
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  t('a sheet decision goes on that sheet only; nothing is renamed or moved', await until(() => mk(plan.id).some(m => m.geometry.type === 'revise_resubmit' && m.pageIndex === 1 && m.geometry.sheet && m.geometry.stage === 'admin' && m.geometry.code === 'P01')) && register.get(plan.id).status === 'shared' && world.files.get(plan.driveFileId).name === 'DED-STR_Foundation plan_P01.pdf');
  await pick(w, 'reviewed');
  Object.assign(w.reviewEditor.placing, { pageIndex: 1, x: 0.08, y: 0.55 }); // as if dragged to the lower left of sheet 2
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  t('a second decision of the same reviewer on a sheet replaces the first, logged as withdrawn', await until(() => mk(plan.id).filter(m => m.kind === 'stamp' && m.pageIndex === 1).length === 1 && mk(plan.id).some(m => m.geometry.type === 'reviewed' && m.pageIndex === 1)) && w.reviewEditor.log.some(l => l.type === 'withdrawn' && /REVISE AND RESUBMIT/.test(l.detail)));
  t('the stamp is saved where the Admin placed it: REVIEWED P01, Ari Admin, sheet 2 lower left', mk(plan.id).some(m => m.kind === 'stamp' && m.geometry.type === 'reviewed' && m.geometry.code === 'P01' && m.geometry.name === 'Ari Admin' && m.pageIndex === 1 && Math.abs(m.geometry.x - 0.08) < 1e-9 && Math.abs(m.geometry.y - 0.55) < 1e-9));
  w.eval('reviewEditor.page=2;reviewDrawMarkups()');
  t('the stamp is drawn on that page', !!w.document.querySelector('#reviewOverlay rect.review-stamp') && /REVIEWED/.test(w.document.querySelector('#reviewOverlay').textContent));
  t('one sheet still open: no Close review yet', /1 \/ 2 open/.test(text(w, '#reviewCloseBar')) && !$(w, '[data-close-review]'));
  let askedA = ''; w.confirm = q => { askedA = q; return true };
  await w.reviewStampRemaining('reviewed');
  t('"Stamp remaining sheets" puts REVIEWED on the open sheet (top right), one Undo step', /Put REVIEWED on the 1 open sheet/.test(askedA) && mk(plan.id).some(m => m.geometry.type === 'reviewed' && m.pageIndex === 0 && m.geometry.x > 0.5));
  w.reviewUndo();
  t('Undo takes the remaining-sheets stamps back, logged as withdrawn', !w.reviewEditor.markups.some(m => m.pageIndex === 0 && m.kind === 'stamp') && w.reviewEditor.log.filter(l => l.type === 'withdrawn').length >= 2);
  await w.reviewStampRemaining('reviewed');
  t('with every sheet decided, the Close review button appears', await until(() => !!$(w, '[data-close-review]')));
  $(w, '[data-close-review]').click();
  t('Close review says what happens: S4-AA_<code_name>_P01 to 02 REVIEWED, marks locked, reopen while the Owner has placed nothing', /All 2 sheets are REVIEWED/.test(askedA) && /S4-AA_DED-STR_Foundation plan_P01\.pdf/.test(askedA) && /reopen/.test(askedA));
  t('the review passes it to the Owner', await until(() => register.get(plan.id).status === 'reviewed' && register.get(plan.id).reviewedBy === 'uA'));
  let fileNow = world.files.get(register.get(plan.id).reviewedFileId);
  t('and renames it S4-AA_<code_name>_P01 in the Owner\'s 02 REVIEWED', fileNow && fileNow.name === 'S4-AA_DED-STR_Foundation plan_P01.pdf' && fileNow.parents[0] === store.config.review.reviewedId);
  t('the register keeps each sheet\'s Admin decision', (register.get(plan.id).sheets || []).length === 2 && register.get(plan.id).sheets.every(x => x.ad === 'reviewed' && x.ab === 'Ari Admin'));
  t('Close review flattened the Admin\'s stamps (locked, saved)', await until(() => mk(plan.id).filter(m => m.kind === 'stamp').every(m => m.geometry.flat && m.geometry.flatAuto)));
  w.reviewDeleteMarkup(w.reviewEditor.markups.find(m => m.kind === 'stamp').id);
  t('a locked stamp can\'t be deleted; the Admin is told to reopen the review to change it', w.reviewEditor.markups.filter(m => m.kind === 'stamp').length === 2 && /Reopen the review/.test(toast(w)));
  t('the Admin has no stamps left (the Owner decides now), but can reopen', !$(w, '#reviewStampBtn') && !!$(w, '[data-reopen-review]'));
  $(w, '[data-reopen-review]').click();
  t('Reopen review: the file goes back to 01 UNREVIEWED with its submitted name', await until(() => register.get(plan.id).status === 'shared') && (() => { const f = world.files.get(plan.driveFileId); return f.name === 'DED-STR_Foundation plan_P01.pdf' && f.parents[0] === store.config.review.unreviewedId })());
  t('…and the marks Close review locked are live again', await until(() => mk(plan.id).filter(m => m.kind === 'stamp').every(m => !m.geometry.flat)) && !!$(w, '#reviewStampBtn'));
  await until(() => !!$(w, '[data-close-review]'));
  $(w, '[data-close-review]').click();
  t('closed again: S4 in 02 REVIEWED', await until(() => register.get(plan.id).status === 'reviewed') && world.files.get(register.get(plan.id).reviewedFileId).name === 'S4-AA_DED-STR_Foundation plan_P01.pdf');
  w.reviewClose(); w.close();
  // ---- The Owner: sheet 1 approved, sheet 2 to revise -> partial sign-off (B1) ----
  P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
  await until(() => w.ocdaDocs.some(d => d.id === plan.id));
  const actsO = w.ocdaStageActions(w.ocdaDocs.find(d => d.id === plan.id));
  t('for a PDF the Owner gets "Open to review" (NEVER "Open to approve" or plain Approve)', /Open to review/.test(actsO) && !/Open to approve/.test(actsO) && !/data-doc-approve/.test(actsO), actsO);
  await openStamp(P, plan.id);
  t('the Owner sees the Admin\'s locked stamps on the sheets', await until(() => w.reviewEditor.markups.filter(m => m.kind === 'stamp' && m.geometry.flat).length === 2));
  w.reviewEditor.markups.push({ id: 'MK-1', kind: 'cloud', pageIndex: 0, geometry: { x: .1, y: .1, x2: .3, y2: .3 }, comments: [{ id: 'C1', text: 'Check the pile cap reinforcement at grid B', authorUid: 'uA', authorName: 'Ari Admin', createdAt: '2026-12-24T14:30:00Z' }], events: [], status: 'resolved', authorUid: 'uA', authorName: 'Ari Admin', createdAt: '2026-12-24T14:29:00Z' });
  const ownerList = menuTypes(w);
  t('the Owner\'s list once the Admin has reviewed it: APPROVED, APPROVED AS NOTED, REVISE AND RESUBMIT, REJECTED, UNDER REVIEW, FOR CONSTRUCTION', ownerList.join() === 'approved,approved_as_noted,revise_resubmit,rejected,under_review,for_construction', ownerList.join());
  // Flatten is for stamps only (owner, 2026-12-25): a markup's box has Delete, never Flatten or a lock
  let askedF = ''; w.confirm = q => { askedF = q; return true };
  w.eval("reviewEditor.page=1;reviewSetTool('pin')");
  w.reviewNewMarkup('pin', { x: 0.9, y: 0.9 });
  const pinId = w.reviewEditor.markups.find(m => m.kind === 'pin').id;
  w.reviewSetTool('select'); w.reviewSelectMarkup(pinId, 'pop');
  t('a markup\'s box offers Delete but no Flatten', !!$(w, '#reviewPop [data-pop-act="delete"]') && !$(w, '#reviewPop [data-pop-act="flatten"]'));
  w.reviewFlattenMarkup(pinId);
  t('a markup can\'t be flattened at all', !w.reviewEditor.markups.find(m => m.id === pinId).geometry.flat && askedF === '');
  // Lock is a different thing: it only pins a mark in place and comes off again (owner, 2026-12-25)
  t('the markup\'s box offers Lock', !!$(w, '#reviewPop [data-pop-act="lock"]') && !$(w, '#reviewPop [data-pop-act="unlock"]'));
  $(w, '#reviewPop [data-pop-act="lock"]').click();
  const pinM = () => w.reviewEditor.markups.find(m => m.id === pinId);
  t('Lock pins it in place: a padlock on the drawing, no Delete, an Unlock button', pinM().geometry.locked && !pinM().geometry.flat && !!w.document.querySelector('#reviewOverlay [data-markup-id="' + pinId + '"] [data-lock]') && !$(w, '#reviewPop [data-pop-act="delete"]') && !!$(w, '#reviewPop [data-pop-act="unlock"]'));
  w.reviewDeleteMarkup(pinId);
  t('a locked mark can\'t be deleted until it is unlocked', !!pinM() && /Unlock/.test(toast(w)));
  $(w, '#reviewPop [data-pop-act="unlock"]').click();
  t('Unlock frees it again (nothing became permanent), logged as unlocked', !pinM().geometry.locked && !!$(w, '#reviewPop [data-pop-act="delete"]') && w.reviewEditor.log.some(l => l.type === 'locked') && w.reviewEditor.log.some(l => l.type === 'unlocked'));
  w.reviewEditor.markups.push({ id: 'MK-OLD', kind: 'cloud', pageIndex: 0, geometry: { x: .5, y: .5, x2: .6, y2: .6, flat: true, flatBy: 'uH', flatAt: '2026-12-25T00:50:00Z' }, comments: [], events: [], status: 'open', authorUid: 'uH', authorName: 'Hendra Nugroho', createdAt: '2026-12-25T00:49:00Z' });
  w.reviewSelectMarkup('MK-OLD', 'pop');
  t('a cloud an earlier version locked is editable again: Delete in its box, no lock', !!$(w, '#reviewPop [data-pop-act="delete"]') && !$(w, '#reviewPop .review-pop-lock') && !w.document.querySelector('#reviewOverlay [data-markup-id="MK-OLD"] [data-lock]'));
  w.reviewDeleteMarkup('MK-OLD');
  t('…and its author can delete it', !w.reviewEditor.markups.some(m => m.id === 'MK-OLD'));
  w.reviewSelectMarkup('MK-1', 'pop');
  t('someone else\'s mark offers no Delete or Flatten', !$(w, '#reviewPop [data-pop-act="delete"]') && !$(w, '#reviewPop [data-pop-act="flatten"]'));
  w.reviewClosePop();
  let asked = '', written = null, bands = null;
  w.confirm = q => { asked = q; return true };
  w.alsoLifecyclePdf = { ...LifecyclePdf, buildApprovedPdf: (lib, o) => { written = o.stamps; bands = o.bands; return LifecyclePdf.buildApprovedPdf(lib, o) } };
  await pick(w, 'approved');
  Object.assign(w.reviewEditor.placing, { pageIndex: 0, x: 0.4, y: 0.7 });
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  await until(() => w.reviewEditor.markups.some(m => m.geometry.type === 'approved'));
  const apId = w.reviewEditor.markups.find(m => m.geometry.type === 'approved').id;
  w.reviewSelectMarkup(apId, 'pop');
  t('a stamp\'s box offers Delete and Flatten', !!$(w, '#reviewPop [data-pop-act="delete"]') && !!$(w, '#reviewPop [data-pop-act="flatten"]'));
  $(w, '#reviewPop [data-pop-act="flatten"]').click();
  t('Flatten asks first: it can\'t be moved or deleted after this', /Flatten this APPROVED/.test(asked) && /can't be moved, changed or deleted/.test(asked), asked);
  t('the flattened stamp shows the Flatten mark (not the padlock) and is permanent', w.reviewEditor.markups.find(m => m.id === apId).geometry.flat && !!w.document.querySelector('#reviewOverlay [data-markup-id="' + apId + '"] [data-flat]') && !w.document.querySelector('#reviewOverlay [data-markup-id="' + apId + '"] [data-lock]'));
  w.reviewUndo();
  t('Undo skips a flattened stamp', !!w.reviewEditor.markups.find(m => m.id === apId));
  w.reviewDeleteMarkup(apId);
  t('a flattened stamp can\'t be deleted', !!w.reviewEditor.markups.find(m => m.id === apId) && /flattened/.test(toast(w)));
  w.reviewClosePop();
  t('the Owner\'s APPROVED goes on sheet 1; nothing is published yet', register.get(plan.id).status === 'reviewed' && /1 \/ 2 open/.test(text(w, '#reviewCloseBar')));
  await pick(w, 'revise_resubmit');
  Object.assign(w.reviewEditor.placing, { pageIndex: 1, x: 0.5, y: 0.1 });
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  await until(() => !!$(w, '[data-close-review]'));
  $(w, '[data-close-review]').click();
  t('Close review explains the partial sign-off: B1_<code_name>_P01.pdf, only approved sheets may be used, final', /1 of 2 sheets are approved/.test(asked) && /B1_DED-STR_Foundation plan_P01\.pdf/.test(asked) && /NOT APPROVED/.test(asked) && /final step/.test(asked), asked);
  t('the Owner\'s close publishes it as Partly approved (B1)', await until(() => register.get(plan.id).status === 'partial', 15000), toast(w));
  t('the B1 copy gets every stamp where it was placed (2 REVIEWED, APPROVED, REVISE AND RESUBMIT)', written && written.length === 4 && written.some(x => x.type === 'reviewed' && x.pageIndex === 1 && Math.abs(x.box.x - 0.08) < 1e-9) && written.some(x => x.type === 'approved' && x.pageIndex === 0 && Math.abs(x.box.x - 0.4) < 1e-9 && x.lines[0] === 'APPROVED  P01'), JSON.stringify(written && written.map(x => [x.type, x.pageIndex, x.lines[0]])));
  t('the sheet that is not approved carries the red NOT APPROVED band', bands && bands.length === 1 && bands[0].pageIndex === 1 && /NOT APPROVED/.test(bands[0].text));
  const b1 = world.files.get(register.get(plan.id).publishedFileId);
  t('B1_<code_name>_P01.pdf is in its home working folder, owned by the Owner; one PDF with its two sheets', b1 && b1.name === 'B1_DED-STR_Foundation plan_P01.pdf' && b1.parents[0] === wfStrId && b1.owners[0].emailAddress === 'hendra@gmail.com' && (await pdfLib.PDFDocument.load(b1.bytes)).getPageCount() === 2);
  const recFile = [...world.files.values()].find(f => f.name === 'B1_DED-STR_Foundation plan_P01 - Lifecycle Record.pdf');
  t('the Document Lifecycle Record is its own PDF in the separate sibling - ARCHIVE folder', recFile && recFile.parents[0] === store.config.stages.archive && recFile.owners[0].emailAddress === 'hendra@gmail.com');
  const rec = lifecycle.get(plan.id);
  t('the record keeps the sheet table, every stamp, the markup and its comment', rec && /SHEETS \(2\)/.test(rec.text) && /1 · .* · P01 · Admin: REVIEWED, Ari Admin.* · Owner: APPROVED, Hendra Nugroho/.test(rec.text) && /Owner: REVISE AND RESUBMIT/.test(rec.text) && /Check the pile cap reinforcement at grid B/.test(rec.text) , rec && rec.text.split('\n').slice(0, 8).join(' | '));
  t('the register keeps each sheet\'s decisions (Owner and Admin) and the P code', register.get(plan.id).sheets[0].od === 'approved' && register.get(plan.id).sheets[1].od === 'revise_resubmit' && register.get(plan.id).sheets[0].rv === 'P01' && register.get(plan.id).revCode === 'P01');
  t('then the review\'s markups and comments are removed and the workspace closes', cleared.includes(plan.id) && !markups.has(plan.id) && await until(() => !w.reviewEditor.record) && /Partly approved/.test(toast(w)));
  w.eval('render()'); await sleep(30);
  t('Documents shows Partly approved (B1), the P code and 1 of 2 sheets approved', /Partly approved \(B1\)/.test(text(w, 'table')) && /1 of 2 sheets approved/.test(text(w, 'table')));
  t('the status badges sit on their own wrapping row under the title, not beside it', (() => { const c = [...w.document.querySelectorAll('td.ocda-doc-cell')].find(td => /Foundation plan/.test(td.textContent)); const bg = c && c.querySelector('.ocda-doc-badges'); return !!bg && /Partly approved/.test(bg.textContent) && c.querySelector('.ocda-doc-title') && !c.querySelector('.ocda-doc-title .badge') && bg.previousElementSibling === c.querySelector('.ocda-doc-title') })());
  w.close();
  // ---- Resubmission P02: the unchanged approved sheet carries; only sheet 2 is reviewed; A1 C01; B1 archived ----
  P = loadPage(people[2], { connected: true }); await P.start(); w = P.w;
  w.ocdaNewRevision(plan.id);
  t('New revision shows the code ALSO gives (P02), read-only', await until(() => $(w, '#ocdaRevNo')) && $(w, '#ocdaRevNo').value === 'P02' && $(w, '#ocdaRevNo').readOnly);
  w.ocdaPrepareSheets = async () => ({ sheets: [{ k: 'p1', p: 0, l: 'FOUNDATION PLAN', fp: 'a'.repeat(64), cls: 'unchanged', of: 'p1' }, { k: 'p2', p: 1, l: '', fp: 'b'.repeat(64), cls: 'changed', of: 'p2', chg: { x: .1, y: .1, w: .2, h: .2 } }], removed: [] });
  Object.defineProperty($(w, '#ocdaRevDriveFile'), 'files', { configurable: true, value: [fileOf(w, new Uint8Array([...pdfBytes, ...new TextEncoder().encode('\n% P02\n')]), 'Foundation plan.pdf', 'application/pdf')] });
  w.ocdaDriveRegister('upload', w.ocdaDriveOver);
  t('the resubmission is P02, inherits DED-STR, named <code_name>_P02, with its sheets and no decisions of its own', await until(() => [...register.values()].some(d => d.supersedes === plan.id)) && (() => { const d = [...register.values()].find(x => x.supersedes === plan.id); return d.revCode === 'P02' && d.pNo === 2 && d.folderCode === 'DED-STR' && d.sourceFolderId === wfStrId && world.files.get(d.driveFileId).name === 'DED-STR_Foundation plan_P02.pdf' && d.sheets.length === 2 && !d.sheets.some(x => x.ad || x.od) })());
  await until(() => w.reviewEditor && w.reviewEditor.record); await until(() => (w.__toasts || []).some(m => /^Submitted:/.test(m))); w.reviewClose(); await sleep(50); w.close();
  const plan2 = [...register.values()].find(x => x.supersedes === plan.id);
  P = loadPage(people[1], { connected: true }); await P.start(); w = P.w;
  await openStamp(P, plan2.id);
  t('Admin: the unchanged approved sheet is carried; only the changed sheet is open', /1 \/ 2 open/.test(text(w, '#reviewCloseBar')));
  w.eval('reviewEditor.page=2;reviewDrawMarkups()');
  t('the changed area is boxed on the drawing: "Changed since P01"', !!w.document.querySelector('#reviewOverlay rect.review-chg-box') && /Changed since P01/.test(w.document.querySelector('#reviewOverlay').textContent));
  w.eval('reviewEditor.page=1;reviewDrawMarkups()');
  t('the carried sheet says so: APPROVED, carried from P01', /APPROVED, carried from P01/.test(w.document.querySelector('#reviewOverlay').textContent));
  w.confirm = () => true;
  await w.reviewStampRemaining('reviewed');
  await until(() => !!$(w, '[data-close-review]')); $(w, '[data-close-review]').click();
  t('the Admin closes: S4-AA_<code_name>_P02', await until(() => register.get(plan2.id).status === 'reviewed') && world.files.get(register.get(plan2.id).reviewedFileId).name === 'S4-AA_DED-STR_Foundation plan_P02.pdf');
  w.reviewClose(); w.close();
  P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
  await openStamp(P, plan2.id);
  t('Owner: only the changed sheet needs the Owner\'s decision', /1 \/ 2 open/.test(text(w, '#reviewCloseBar')));
  w.confirm = () => true;
  await w.reviewStampRemaining('approved');
  await until(() => !!$(w, '[data-close-review]')); $(w, '[data-close-review]').click();
  t('the Owner\'s close publishes A1_<code_name>_C01.pdf (first approval: C01) into its home working folder', await until(() => register.get(plan2.id).status === 'published', 15000) && world.files.get(register.get(plan2.id).publishedFileId).name === 'A1_DED-STR_Foundation plan_C01.pdf' && world.files.get(register.get(plan2.id).publishedFileId).parents[0] === wfStrId && register.get(plan2.id).revCode === 'C01' && register.get(plan2.id).cNo === 1, toast(w));
  t('the carried sheet keeps "carried from P01" and the revision it was first approved in', register.get(plan2.id).sheets[0].from === 'P01' && register.get(plan2.id).sheets[0].rv === 'P01' && register.get(plan2.id).sheets[1].rv === 'C01');
  t('the older B1 moves to 04 ARCHIVE, stamped SUPERSEDED by C01', await until(() => register.get(plan.id).status === 'archived') && (() => { const f = world.files.get(register.get(plan.id).publishedFileId); return f.parents[0] === store.config.stages.archive && world.calls.some(c => c[0] === 'updateContent' && c[1] === f.id) })());
  const supText = (await (await pdfjs.getDocument({ data: new Uint8Array(world.files.get(register.get(plan.id).publishedFileId).bytes) }).promise).getPage(1).then(p => p.getTextContent())).items.map(i => i.str).join(' ');
  t('…its page 1 reads SUPERSEDED by C01', /SUPERSEDED/.test(supText) && /by C01/.test(supText), supText.slice(0, 120));
  w.close();
  // ---- REJECTED by the Admin: returned to the Contributor; the file keeps its name ----
  P = loadPage(people[2], { connected: true }); await P.start(); w = P.w;
  w.eval("go('folders')"); await sleep(30);
  w.ocdaCdeRegisterModal(wfStrId);
  await until(() => $(w, '#ocdaDriveFile'));
  Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, pdfBytes, 'Pile layout.pdf', 'application/pdf')] });
  w.ocdaDriveRegister('upload');
  await until(() => [...register.values()].some(d => d.title === 'Pile layout'));
  await until(() => w.reviewEditor && w.reviewEditor.record); await until(() => (w.__toasts || []).some(m => /^Submitted:/.test(m))); w.reviewClose(); await sleep(50); w.close();
  const pile = [...register.values()].find(d => d.title === 'Pile layout'), pileName = world.files.get(pile.driveFileId).name;
  P = loadPage(people[1], { connected: true }); await P.start(); w = P.w;
  await openStamp(P, pile.id);
  w.confirm = () => true;
  await pick(w, 'rejected');
  t('the Rejected stamp is placed the same way', /Tap or drag to place the REJECTED stamp/.test($(w, '#reviewStampPlace').textContent));
  Object.assign(w.reviewEditor.placing, { pageIndex: 0, x: 0.3, y: 0.3 });
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  t('the Rejected stamp is saved on sheet 1 where it was placed', await until(() => mk(pile.id).some(m => m.kind === 'stamp' && m.geometry.type === 'rejected' && m.geometry.sheet && m.geometry.name === 'Ari Admin' && Math.abs(m.geometry.x - 0.3) < 1e-9)));
  t('…drawn in red with REJECTED on it', !!w.document.querySelector('#reviewOverlay rect.review-stamp-rejected') && /REJECTED/.test(w.document.querySelector('#reviewOverlay').textContent));
  const rej = () => w.reviewEditor.markups.find(m => m.kind === 'stamp' && m.geometry.type === 'rejected');
  w.reviewSetTool('select'); w.reviewSelectMarkup(rej().id, 'pop');
  t('a picked live decision stamp shows four corner handles and offers Delete and Flatten', w.document.querySelectorAll('#reviewOverlay [data-sel-ui] [data-handle]').length === 4 && !!$(w, '#reviewPop [data-pop-act="delete"]') && !!$(w, '#reviewPop [data-pop-act="flatten"]'));
  $(w, '#reviewPop [data-pop-act="delete"]').click();
  t('deleting a live decision is allowed and logged as withdrawn', !rej() && w.reviewEditor.log.some(l => l.type === 'withdrawn' && /REJECTED/.test(l.detail)) && await until(() => !mk(pile.id).some(m => m.kind === 'stamp')));
  w.reviewUndo();
  t('Undo puts the Rejected stamp back where it was', !!rej() && Math.abs(rej().geometry.x - 0.3) < 1e-9 && await until(() => mk(pile.id).some(m => m.kind === 'stamp' && m.geometry.type === 'rejected')));
  await w.reviewStampRemaining('reviewed');
  await until(() => !!$(w, '[data-close-review]'));
  let askedR = ''; w.confirm = q => { askedR = q; return true };
  $(w, '[data-close-review]').click();
  t('Close review with a REJECTED sheet: the document goes back to the Contributor', /1 of 2 sheets need changes/.test(askedR) && await until(() => register.get(pile.id).status === 'returned' && register.get(pile.id).returnedBy === 'uA'));
  t('the file keeps its name and stays in 01 UNREVIEWED; the REVIEWED sheet keeps its decision', world.files.get(pile.driveFileId).name === pileName && world.files.get(pile.driveFileId).parents[0] === store.config.review.unreviewedId && register.get(pile.id).sheets[0].ad === 'rejected' && register.get(pile.id).sheets[1].ad === 'reviewed');
  w.reviewClose(); w.eval('render()'); await sleep(30);
  t('Documents shows Returned for changes and 1 of 2 sheets to change', /Returned for changes/.test(text(w, 'table')) && /1 of 2 sheets to change/.test(text(w, 'table')));
  w.close();
  // ---- New revision (P02) replaces the rejected P01: Submit revision primary button, locked parent folder banner + My Google Drive option, moves rejected P01 to 04 ARCHIVE ----
  P = loadPage(people[2], { connected: true }); await P.start(); w = P.w;
  w.eval("go('documents')"); await sleep(40);
  t('Contributor sees primary "Submit revision" button directly on a Returned document row', !!$(w, '[data-doc-revision]') && /Submit revision/.test(text(w, '[data-doc-revision]')));
  $(w, '[data-doc-revision]').click();
  t('New revision modal shows locked parent folder (01. Gambar DED/Struktur · DED-STR) and Select from My Google Drive button', await until(() => $(w, '#ocdaRevDriveFile') && $(w, '[data-rev-personal]') && /01\. Gambar DED\/Struktur/.test(text(w, '.ocda-rev-home')) && /DED-STR/.test(text(w, '.ocda-rev-home'))));
  w.ocdaPrepareSheets = async () => ({ sheets: [{ k: 'r1', p: 0, l: 'PILE LAYOUT', fp: 'd'.repeat(64), cls: 'changed', of: 'p1' }, { k: 'r2', p: 1, l: '', fp: 'e'.repeat(64), cls: 'unchanged', of: 'p2' }], removed: [] });
  Object.defineProperty($(w, '#ocdaRevDriveFile'), 'files', { configurable: true, value: [fileOf(w, new Uint8Array([...pdfBytes, ...new TextEncoder().encode('\n% P02-fixed\n')]), 'Pile layout.pdf', 'application/pdf')] });
  w.ocdaDriveRegister('upload', w.ocdaDriveOver);
  t('new revision replacing a rejected P01 inherits DED-STR and moves rejected P01 to 04 ARCHIVE as archived', await until(() => {
    const p2 = [...register.values()].find(d => d.supersedes === pile.id);
    const oldF = world.files.get(pile.driveFileId);
    return p2 && p2.revCode === 'P02' && p2.folderCode === 'DED-STR' && p2.sourceFolderId === wfStrId &&
      world.files.get(p2.driveFileId).name === 'DED-STR_Pile layout_P02.pdf' &&
      register.get(pile.id).status === 'archived' && register.get(pile.id).supersededBy === p2.id &&
      oldF.parents[0] === store.config.stages.archive;
  }, 15000), toast(w));
  const supRejText = (await (await pdfjs.getDocument({ data: new Uint8Array(world.files.get(pile.driveFileId).bytes) }).promise).getPage(1).then(p => p.getTextContent())).items.map(i => i.str).join(' ');
  t('…the rejected P01 PDF in 04 ARCHIVE is stamped SUPERSEDED by P02', /SUPERSEDED/.test(supRejText) && /by P02/.test(supRejText), supRejText.slice(0, 120));
  await until(() => w.reviewEditor && w.reviewEditor.record); await until(() => (w.__toasts || []).some(m => /^Submitted:/.test(m))); w.reviewClose(); await sleep(50); w.close();
  // ---- APPROVED AS NOTED (Owner, Admin review skipped) on every sheet: A1 ----
  P = loadPage(people[2], { connected: true }); await P.start(); w = P.w;
  w.eval("go('folders')"); await sleep(30);
  w.ocdaCdeRegisterModal(wfStrId);
  await until(() => $(w, '#ocdaDriveFile'));
  Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, pdfBytes, 'Column schedule.pdf', 'application/pdf')] });
  w.ocdaDriveRegister('upload');
  await until(() => [...register.values()].some(d => d.title === 'Column schedule'));
  await until(() => w.reviewEditor && w.reviewEditor.record); await until(() => (w.__toasts || []).some(m => /^Submitted:/.test(m))); w.reviewClose(); await sleep(50); w.close();
  const beamS = [...register.values()].find(d => d.title === 'Column schedule');
  P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
  await openStamp(P, beamS.id);
  let askedN = '', writtenN = null, overlaysN = null, screenOnlyN = null; w.confirm = q => { askedN = q; return true };
  w.alsoLifecyclePdf = { ...LifecyclePdf, buildApprovedPdf: (lib, o) => { writtenN = o.stamps; overlaysN = o.overlays; screenOnlyN = o.screenOnlyStamps; return LifecyclePdf.buildApprovedPdf(lib, o) } };
  await pick(w, 'approved_as_noted');
  Object.assign(w.reviewEditor.placing, { pageIndex: 0, x: 0.5, y: 0.1 });
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  await until(() => w.reviewEditor.markups.some(m => m.geometry.type === 'approved_as_noted'));
  await w.reviewStampRemaining('approved');
  await until(() => !!$(w, '[data-close-review]')); $(w, '[data-close-review]').click();
  t('the Owner\'s close with the Admin review skipped says so', /Admin review skipped/.test(askedN) && /A1_DED-STR_Column schedule_C01\.pdf/.test(askedN));
  t('every sheet approved: A1_<code_name>_C01.pdf in home working folder, clean (0 overlays, View-ON/Print-OFF), recorded as Admin review skipped', await until(() => register.get(beamS.id).status === 'published', 15000) && world.files.get(register.get(beamS.id).publishedFileId).name === 'A1_DED-STR_Column schedule_C01.pdf' && world.files.get(register.get(beamS.id).publishedFileId).parents[0] === wfStrId && register.get(beamS.id).reviewSkipped === true && Array.isArray(overlaysN) && overlaysN.length === 0 && screenOnlyN === true, toast(w));
  t('…with the APPROVED AS NOTED stamp in green, showing C01, where it was placed', writtenN && writtenN.some(x => x.type === 'approved_as_noted' && x.color === 'green' && x.lines[0] === 'APPROVED AS NOTED  C01' && Math.abs(x.box.x - 0.5) < 1e-9), JSON.stringify(writtenN && writtenN.map(x => x.lines[0])));
  t('the record names APPROVED AS NOTED on sheet 1', /Owner: APPROVED AS NOTED, Hendra Nugroho/.test((lifecycle.get(beamS.id) || {}).text || ''), ((lifecycle.get(beamS.id) || {}).text || '').split('\n').slice(0, 6).join(' | '));
  w.close();
  // ---- Owner single-hit APPROVE ALL SHEETS: place once -> mirrors all pages -> single Flatten publishes clean A1 ----
  P = loadPage(people[2], { connected: true }); await P.start(); w = P.w;
  w.eval("go('folders')"); await sleep(30);
  w.ocdaCdeRegisterModal(wfStrId);
  await until(() => $(w, '#ocdaDriveFile'));
  Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, pdfBytes, 'Roof truss.pdf', 'application/pdf')] });
  w.ocdaDriveRegister('upload');
  await until(() => [...register.values()].some(d => d.title === 'Roof truss'));
  await until(() => w.reviewEditor && w.reviewEditor.record); await until(() => (w.__toasts || []).some(m => /^Submitted:/.test(m))); w.reviewClose(); await sleep(50); w.close();
  const roof = [...register.values()].find(d => d.title === 'Roof truss');
  // Admin reviews & leaves a cloud markup (confirming Admin has NO APPROVE ALL SHEETS option)
  P = loadPage(people[1], { connected: true }); await P.start(); w = P.w;
  await openStamp(P, roof.id);
  w.reviewStampMenu(true);
  t('Admin does NOT see Owner-only APPROVE ALL SHEETS in the stamp menu', !$(w, '#reviewStampMenu [data-review-stamp-all]'));
  w.reviewStampMenu(false);
  w.confirm = () => true;
  w.reviewEditor.markups.push({ id: 'MK-CLOUD-ROOF', kind: 'cloud', pageIndex: 0, geometry: { x: .1, y: .1, x2: .3, y2: .3 }, comments: [{ id: 'CR1', text: 'Check weld size', authorUid: 'uA', authorName: 'Ari Admin', createdAt: '2026-12-26T01:30:00Z' }], events: [], status: 'resolved', authorUid: 'uA', authorName: 'Ari Admin', createdAt: '2026-12-26T01:29:00Z' });
  await w.reviewStampRemaining('reviewed');
  await until(() => !!$(w, '[data-close-review]')); $(w, '[data-close-review]').click();
  await until(() => register.get(roof.id).status === 'reviewed');
  w.reviewClose(); w.close();
  // Owner opens Roof truss, picks APPROVE ALL SHEETS, places once -> mirrors to both sheets -> Flatten on sheet 1 publishes clean A1!
  P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
  await openStamp(P, roof.id);
  let stampsAll = null, overlaysAll = null, screenOnlyAll = null;
  w.confirm = () => true;
  w.alsoLifecyclePdf = { ...LifecyclePdf, buildApprovedPdf: (lib, o) => { stampsAll = o.stamps; overlaysAll = o.overlays; screenOnlyAll = o.screenOnlyStamps; return LifecyclePdf.buildApprovedPdf(lib, o) } };
  $(w, '#reviewStampBtn').click(); await until(() => $(w, '#reviewStampMenu [data-review-stamp-all="approved"]'));
  $(w, '#reviewStampMenu [data-review-stamp-all="approved"]').click();
  t('Owner APPROVE ALL SHEETS placement bar offers both "Stamp all 2 sheets" and 1-hit "Stamp & Publish A1 now"', await until(() => $(w, '#reviewStampPlace [data-stamp-confirm]') && $(w, '#reviewStampPlace [data-stamp-publish-now]')));
  Object.assign(w.reviewEditor.placing, { pageIndex: 0, x: 0.45, y: 0.65 });
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  await until(() => w.reviewEditor.markups.filter(m => m.geometry && m.geometry.type === 'approved' && m.geometry.allSheets).length === 2);
  const mirrored = w.reviewEditor.markups.filter(m => m.geometry && m.geometry.type === 'approved' && m.geometry.allSheets);
  t('placing APPROVE ALL SHEETS once mirrors the stamp to every sheet at the same position with a shared docGroup', mirrored.length === 2 && mirrored[0].geometry.docGroup === mirrored[1].geometry.docGroup && mirrored[0].pageIndex === 0 && mirrored[1].pageIndex === 1 && Math.abs(mirrored[1].geometry.x - 0.45) < 1e-9);
  w.reviewFlattenMarkup(mirrored[0].id);
  t('flattening one mirrored stamp flattens all sheets & publishes clean A1 directly into the home working folder', await until(() => register.get(roof.id).status === 'published', 15000) && world.files.get(register.get(roof.id).publishedFileId).parents[0] === wfStrId && world.files.get(register.get(roof.id).publishedFileId).name === 'A1_DED-STR_Roof truss_C01.pdf', toast(w));
  t('clean A1 PDF wipes 100% of Admin REVIEWED stamps and review markups, keeping ONLY Owner APPROVED stamps as View-ON / Print-OFF',
    screenOnlyAll === true && Array.isArray(overlaysAll) && overlaysAll.length === 0 &&
    Array.isArray(stampsAll) && stampsAll.length === 2 && stampsAll.every(s => s.type === 'approved'),
    JSON.stringify({ screenOnlyAll, overlays: overlaysAll && overlaysAll.length, stamps: stampsAll && stampsAll.map(s => s.type) }));
  const roofRec = [...world.files.values()].find(f => f.name === 'A1_DED-STR_Roof truss_C01 - Lifecycle Record.pdf');
  t('Lifecycle Record PDF is archived in 04 ARCHIVE (keeping the home working folder clean) and preserves Admin stamp & cloud comment',
    roofRec && roofRec.parents[0] === store.config.stages.archive && /Check weld size/.test((lifecycle.get(roof.id) || {}).text || '') && /Reviewed stamp/.test((lifecycle.get(roof.id) || {}).text || ''));
  const realErr = P.errors.filter(e => !/ALSO PDF preview: Error: no review in this test/.test(e)); // pdf.js is stubbed out on purpose here
  t('no page errors (per-sheet review)', realErr.length === 0, realErr.join(' | ').slice(0, 300));
  w.close();
}

// ---- 4d. Workspace -> Documents redesign: collapsible ISO guide, Folder/Stage/search filters, 1 primary action + ⋯ menu, Move to folder & Lifecycle Record ----
{
  P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
  w.eval("go('documents')"); await sleep(40);
  t('Documents keeps full verbatim ISO 19650 guide inside a collapsible details element', !!$(w, 'details.ocda-iso summary') && /ISO 19650 DOCUMENT LIFE CYCLE/.test(text(w, 'details.ocda-iso')) && /UK National Annex/.test(text(w, '.ocda-codes')));
  t('Documents provides Search, Working Folder filter, and ISO Stage filter above the register table', !!$(w, '#ocdaDocSearch') && !!$(w, '#ocdaDocFolderFilter') && !!$(w, '#ocdaDocStageFilter'));
  // Every row in Drive mode has at most 1 primary button (no duplicate blue Open beside Open to approve) + 1 ⋯ button
  const rows = [...w.document.querySelectorAll('table tbody tr')];
  t('every Drive register row has 1 primary action button and a ⋯ menu (zero duplicate blue Open buttons)', rows.length > 0 && rows.every(tr => tr.querySelectorAll('td:last-child .btn.primary').length <= 1 && !!tr.querySelector('td:last-child [data-doc-more]')));
  // Filter by ISO stage = published
  w.ocdaSetDocFilter('stage', 'published'); await sleep(20);
  const pubRows = [...w.document.querySelectorAll('table tbody tr')];
  t('ISO Stage filter narrows the register to Published documents only', pubRows.length > 0 && pubRows.every(tr => /Published/.test(tr.textContent)));
  w.ocdaClearDocFilters(); await sleep(20);
  // Open ⋯ Document actions modal on Roof truss (published): View Lifecycle Record + Move to working folder
  const roofDoc = [...register.values()].find(d => d.title === 'Roof truss');
  $(w, `[data-doc-more="${roofDoc.id}"]`).click();
  t('⋯ button opens 2-column Document Hub modal with Drive Hierarchy carousel (auto-focused on Published) + compact action column',
    await until(() => !!$(w, '#modal.show .ocda-doc-hub') && !!$(w, '#modal.show #ocdaDocJourney') && /Published \(A1 Official\)/.test(text(w, '#ocdaDocJourney')) && /Current stage/.test(text(w, '#ocdaDocJourney')) && /01\. Gambar DED/.test(text(w, '#ocdaDocJourney .ocda-tree')) && !!$(w, '#modal.show [data-da-open]') && !!$(w, '#modal.show [data-da-show-folder]') && !!$(w, '#modal.show [data-da-edit-registry]') && !!$(w, '#modal.show [data-da-download]') && !!$(w, '#modal.show [data-da-lifecycle]') && !!$(w, '#modal.show [data-da-move]') && !!$(w, '#modal.show [data-da-sharing]') && !!$(w, '#modal.show [data-da-remove]')));
  $(w, '#modal.show [data-journey-prev]').click();
  t('Document Hub ‹ / › arrows navigate through the 4 Google Drive lifecycle stages', /Returned & New revision/.test(text(w, '#ocdaDocJourney')) && /SUPERSEDED/.test(text(w, '#ocdaDocJourney .ocda-tree')));
  $(w, '#modal.show [data-da-lifecycle]').click();
  t('View Lifecycle Record displays the stored audit record inside ALSO', await until(() => /Check weld size/.test(text(w, '#modal.show .ocda-lifecycle-view'))));
  w.closeModal();
  const wfArsId = Object.keys(store.config.workingFolders).find(id => store.config.workingFolders[id].code === 'DED-ARS');
  $(w, `[data-doc-more="${roofDoc.id}"]`).click();
  await until(() => $(w, '#modal.show [data-da-edit-registry]'));
  $(w, '#modal.show [data-da-edit-registry]').click();
  await until(() => !!$(w, '#ocdaRegistryTitle') && !!$(w, '[data-registry-save]'));
  $(w, '#ocdaRegistryTitle').value = 'Roof truss — register title corrected';
  $(w, '[data-registry-save]').click();
  t('Edit registry changes the shared register title without renaming the Drive file', await until(() => register.get(roofDoc.id).title === 'Roof truss — register title corrected') && world.files.get(roofDoc.publishedFileId).name === 'A1_DED-STR_Roof truss_C01.pdf');
  $(w, `[data-doc-more="${roofDoc.id}"]`).click();
  await until(() => $(w, '#modal.show [data-da-move]'));
  $(w, '#modal.show [data-da-move]').click();
  await until(() => $(w, '#ocdaMoveWfSel'));
  $(w, '#ocdaMoveWfSel').value = wfArsId;
  $(w, '#modal.show [data-move-wf-save]').click();
  t('Move to working folder updates the document\'s sourceFolderId, sourceFolderPath, and folderCode', await until(() => register.get(roofDoc.id).folderCode === 'DED-ARS' && register.get(roofDoc.id).sourceFolderId === wfArsId));
  w.ocdaSetDocFilter('folder', wfArsId); await sleep(20);
  t('Working Folder filter shows only documents bound to DED-ARS', w.document.querySelectorAll('table tbody tr').length === 1 && /Roof truss/.test(text(w, 'table')));
  w.ocdaClearDocFilters();
  $(w, `[data-doc-more="${roofDoc.id}"]`).click();
  await until(() => !!$(w, '#modal.show [data-da-show-folder]'));
  $(w, '#modal.show [data-da-show-folder]').click();
  const showFolderState = await until(() => w.eval('current') === 'folders' &&
    /02\. Gambar DED\s*›\s*Arsitektur/.test(text(w, '.ocda-cde-crumbs')) &&
    /Showing folder:/.test(text(w, '#toast')));
  t('Show in folder opens the document\'s current CDE working folder',
    showFolderState && /Roof truss/.test(text(w, '.ocda-cde-pane')),
    JSON.stringify({current:w.eval('current'),crumbs:text(w,'.ocda-cde-crumbs'),toast:text(w,'#toast'),pane:text(w,'.ocda-cde-pane').slice(0,500),errors:P.errors.slice(-3)}));
  t('no page errors (Documents redesign)', P.errors.length === 0, P.errors.join(' | ').slice(0, 300));
  w.close();
}

// ---- 4e. Option 3 tab naming (CDE Folders / Document Register) & Interactive CDE File Explorer ----
{
  P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
  w.eval("go('folders')"); await sleep(40);
  t('Workspace switch uses Option 3 ISO 19650 labels: CDE Folders and Document Register',
    text(w, '.ws-feature[data-page="folders"]').trim() === 'CDE Folders' &&
    text(w, '.ws-feature[data-page="documents"]').trim() === 'Document Register');
  await w.ocdaDriveBrowserOpen();
  t('Owner sees clean full-width CDE File Explorer (no folder tree) with Back button, Show in Google Drive, + New folder, Import from Drive, and Document Archive button in toolbar',
    await until(() => !!$(w, '.ocda-cde-frame') && !!$(w, '[data-cde-back]') && !!$(w, '[data-cde-show-drive]') && !!$(w, '[data-cde-new-folder]') && !!$(w, '[data-cde-import-folders]') && !!$(w, '[data-cde-archive-link]')) &&
    !$(w, '.ocda-cde-sidebar') &&
    !$(w, '[data-cde-tree-toggle]'));
  // Owner folder ⋯ menu includes Show in Google Drive & Copy Google Drive link
  $(w, `[data-cde-folder-menu="${world.files.get(wfStrId).parents[0]}"]`).click();
  t('Owner folder ⋯ menu includes Show in Google Drive and Copy Google Drive link',
    await until(() => !!$(w, '#modal.show [data-fm-show-drive]') && !!$(w, '#modal.show [data-fm-copy-drive]')) &&
    /Show in Google Drive/.test(text(w, '#modal.show [data-fm-show-drive]')) &&
    $(w, '#modal.show [data-fm-show-drive]').getAttribute('href').includes(world.files.get(wfStrId).parents[0]));
  w.closeModal();
  // Right-click context menu on a folder row in the list
  const dedParentId = world.files.get(wfStrId).parents[0];
  const dedRow = $(w, `[data-browser-folder="${dedParentId}"]`).closest('.ocda-cde-row');
  dedRow.dispatchEvent(new w.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 160 }));
  t('Right-clicking a folder opens floating context menu with Open, New subfolder, Import Drive folders, Copy structure, Adopt/Rename, Move, Copy path & Delete',
    !!$(w, '#ocdaCdeCtxMenu') &&
    !!$(w, '#ocdaCdeCtxMenu [data-ctx-action="open"]') &&
    !!$(w, '#ocdaCdeCtxMenu [data-ctx-action="new-sub"]') &&
    !!$(w, '#ocdaCdeCtxMenu [data-ctx-action="import-drive"]') &&
    !!$(w, '#ocdaCdeCtxMenu [data-ctx-action="copy-structure"]') &&
    !!$(w, '#ocdaCdeCtxMenu [data-ctx-action="move"]') &&
    !!$(w, '#ocdaCdeCtxMenu [data-ctx-action="copy-path"]') &&
    !!$(w, '#ocdaCdeCtxMenu [data-ctx-action="delete"]'));
  w.ocdaCdeCloseContext();
  t('Closing the context menu removes #ocdaCdeCtxMenu cleanly', !$(w, '#ocdaCdeCtxMenu'));
  // Clicking Document Archive in toolbar opens the separate sibling - ARCHIVE folder, and Back returns to Project Root
  $(w, '[data-cde-archive-link]').click();
  t('Clicking Document Archive browses the separate sibling - ARCHIVE folder', await until(() => /Document Archive/.test(text(w, '.ocda-cde-crumbs'))));
  $(w, '[data-cde-back]').click();
  t('Clicking Back navigates up to the parent folder', await until(() => !/Document Archive/.test(text(w, '.ocda-cde-crumbs'))));
  // Import externally copied Drive folders via toolbar button + verify full-screen frosted gear busy overlay while importing
  const extCopied = world.addFile({ name: '07. Copied From Explorer', mimeType: 'application/vnd.google-apps.folder', parents: [folderId], ownerEmail: 'hendra@gmail.com', byApp: false });
  P.drive.next.pick = [extCopied];
  const origImp = w.alsoDrive.importDriveFolders.bind(w.alsoDrive);
  let releaseImp, sawBusyDuringImport = false;
  w.alsoDrive.importDriveFolders = opts => origImp({
    ...opts,
    onPicked: count => {
      if (opts && opts.onPicked) opts.onPicked(count);
      sawBusyDuringImport = !!$(w, '#ocdaCdeBusyScreen .ocda-cde-gear');
    },
    onProgress: (done, total, name) => {
      if (opts && opts.onProgress) opts.onProgress(done, total, name);
      if ($(w, '#ocdaCdeBusyScreen .ocda-cde-gear')) sawBusyDuringImport = true;
    }
  }).then(res => new Promise(resolve => { releaseImp = () => resolve(res); }));
  const impProm = w.ocdaCdeImportDriveFolders();
  await until(() => typeof releaseImp === 'function');
  const busyVisibleWhileRunning = !!$(w, '#ocdaCdeBusyScreen .ocda-cde-gear');
  w.alsoDrive.importDriveFolders = origImp;
  releaseImp();
  await impProm;
  t('Import from Drive displays the full-screen frosted blurry gear overlay while running and clears it when finished',
    sawBusyDuringImport && busyVisibleWhileRunning && !$(w, '#ocdaCdeBusyScreen') &&
    !!store.config.workingFolders[extCopied] && /07\. Copied From Explorer/.test(text(w, '.ocda-cde-pane')));
  // Copy subfolder structure via modal (copying 01. Gambar DED subfolders into 07. Copied From Explorer)
  w.ocdaCdeCopyStructureModal(dedParentId);
  await until(() => $(w, '#ocdaCdeCopyDest'));
  $(w, '#ocdaCdeCopyDest').value = extCopied;
  $(w, '#modal.show [data-cde-copy-save]').click();
  t('Copy subfolder structure clones nested subfolders into destination and registers them in CDE',
    await until(() => Object.values(store.config.workingFolders).some(x => x.path === '07. Copied From Explorer/Struktur') && !$(w, '#ocdaCdeBusyScreen')));
  await w.ocdaDriveBrowserEnter(folderId);
  // Owner creates a new working folder right from the Explorer toolbar
  $(w, '[data-cde-new-folder]').click();
  await until(() => $(w, '#ocdaCdeNfName'));
  $(w, '#ocdaCdeNfName').value = '06. Geoteknik'; $(w, '#ocdaCdeNfCode').value = 'GEO';
  $(w, '#modal.show [data-cde-nf-save]').click();
  t('Explorer + New folder creates the Drive folder, registers it in workingFolders, and shows it in the file list',
    await until(() => Object.values(store.config.workingFolders).some(x => x.code === 'GEO') && /GEO/.test(text(w, '.ocda-cde-pane'))));
  // Accidental untracked folder & unregistered file copied directly in Google Drive
  const extFold = await P.drive.createFolder('Accidental Copy', store.config.folderId);
  const strayDoc = world.addFile({ name: 'Wrong Upload.pdf', parents: [store.config.folderId], ownerEmail: 'hendra@gmail.com', byApp: true, bytes: new Uint8Array([1, 2, 3]) });
  await w.ocdaCdeRefresh();
  t('Untracked Drive folder shows amber Untracked badge; unregistered file shows Unregistered badge',
    await until(() => /Untracked/.test(text(w, '.ocda-cde-pane')) && /Unregistered/.test(text(w, '.ocda-cde-pane'))));
  // Owner adopts the untracked folder as a CDE working folder
  $(w, `[data-cde-folder-menu="${extFold.id}"]`).click();
  await until(() => $(w, '#modal.show [data-fm-adopt]'));
  $(w, '#modal.show [data-fm-adopt]').click();
  await until(() => $(w, '#ocdaCdeAdoptCode'));
  $(w, '#ocdaCdeAdoptCode').value = 'ADOPT';
  $(w, '#modal.show [data-cde-adopt-save]').click();
  t('Owner adopts an untracked Drive folder into CDE workingFolders with its own code',
    await until(() => store.config.workingFolders[extFold.id]?.code === 'ADOPT'));
  // Owner moves accidental unregistered file to Drive Trash from File Actions modal
  $(w, `[data-browser-file="${strayDoc}"]`).click();
  t('Unregistered file modal offers Move to another folder and Move to Drive Trash for Owner/Admin',
    await until(() => !!$(w, '#modal.show [data-fa-move]') && !!$(w, '#modal.show [data-fa-trash]')));
  w.confirm = () => true;
  $(w, '#modal.show [data-fa-trash]').click();
  t('Move to Drive Trash removes the accidental unregistered file cleanly',
    await until(() => world.files.get(strayDoc).trashed === true));

  // Hide / Unhide main app left navigation sidebar
  t('Main app left sidebar toggle hides and restores the left navigation sidebar',
    !w.document.body.classList.contains('side-collapsed') &&
    ($(w, '[data-side-toggle]').click(), w.document.body.classList.contains('side-collapsed')) &&
    ($(w, '[data-side-toggle]').click(), !w.document.body.classList.contains('side-collapsed')));

  // Batch Document Registration from My Local Files (2+ files selected at once)
  const geoWfId = Object.keys(store.config.workingFolders).find(k => store.config.workingFolders[k].code === 'GEO');
  // Verify stable full-width explorer + frosted loading gear overlay while Drive responds
  const origBrowse = w.alsoDrive.browseProjectFolder.bind(w.alsoDrive);
  let releaseSlow;
  w.alsoDrive.browseProjectFolder = id => new Promise((res, rej) => { releaseSlow = () => origBrowse(id).then(res, rej); });
  const slowNav = w.ocdaDriveBrowserEnter(geoWfId);
  await until(() => typeof releaseSlow === 'function');
  t('While loading a folder, a frosted blurry gear overlay renders over the file pane',
    !!$(w, '.ocda-cde-pane.is-loading .ocda-cde-loading-overlay .ocda-cde-gear'));
  w.alsoDrive.browseProjectFolder = origBrowse;
  releaseSlow();
  await slowNav;
  await until(() => !$(w, '.ocda-cde-loading-overlay') && $(w, '.ocda-cde-crumbs')?.textContent.includes('GEO'));
  $(w, '[data-cde-register-here]').click();
  await until(() => $(w, '#ocdaDriveFile'));
  const fInp = $(w, '#ocdaDriveFile');
  t('In-folder Register modal enables multi-file selection (multiple attribute) locked to the opened folder (GEO)', fInp && fInp.hasAttribute('multiple') && /GEO/.test(text(w, '#modal.show .ocda-target-wf')));
  const mkFile = (name, bytes) => { const f = new w.File([new Uint8Array(bytes)], name, { type: 'application/pdf' }); f.arrayBuffer = async () => new Uint8Array(bytes).buffer; return f; };
  Object.defineProperty(fInp, 'files', { configurable: true, value: [mkFile('Borelog_A.pdf', [11, 22, 33]), mkFile('Borelog_B.pdf', [44, 55, 66])] });
  await w.ocdaDriveRegister('upload');
  t('Batch local registration registers all selected files with folder signature & sourceFolderId and shows summary modal',
    await until(() => /2 of 2 documents registered/.test(text(w, '#modal.show .ocda-batch-modal'))) &&
    [...register.values()].some(d => d.fileName === 'GEO_Borelog_A_P01.pdf' && d.sourceFolderId === geoWfId) &&
    [...register.values()].some(d => d.fileName === 'GEO_Borelog_B_P01.pdf' && d.sourceFolderId === geoWfId) &&
    !!$(w, '#modal.show [data-batch-open-reg]'));
  w.closeModal();

  // Batch Document Registration from My Google Drive (multi-select Picker with 2 valid files + 1 skipped Google Doc)
  const gd1 = world.addFile({ name: 'CPT_Point1.pdf', parents: ['root'], ownerEmail: 'hendra@gmail.com', byApp: false, bytes: new Uint8Array([71, 72, 73]) });
  const gd2 = world.addFile({ name: 'CPT_Point2.pdf', parents: ['root'], ownerEmail: 'hendra@gmail.com', byApp: false, bytes: new Uint8Array([81, 82, 83]) });
  const gdSkip = world.addFile({ name: 'Site Memo', parents: ['root'], ownerEmail: 'hendra@gmail.com', byApp: false, mimeType: 'application/vnd.google-apps.document', bytes: new Uint8Array([]) });
  P.drive.next.pick = [gd1, gd2, gdSkip];
  $(w, '[data-cde-register-here]').click();
  await until(() => $(w, '[data-drive-personal]'));
  $(w, '[data-drive-personal]').click();
  t('Batch Google Drive registration registers valid picked files with folder signature and reports skipped items cleanly',
    await until(() => /2 of 3 documents registered/.test(text(w, '#modal.show .ocda-batch-modal')) && /1 skipped/.test(text(w, '#modal.show .ocda-batch-modal'))) &&
    [...register.values()].some(d => d.fileName === 'GEO_CPT_Point1_P01.pdf' && d.sourceFolderId === geoWfId) &&
    [...register.values()].some(d => d.fileName === 'GEO_CPT_Point2_P01.pdf' && d.sourceFolderId === geoWfId));
  w.closeModal();

  t('no page errors (CDE File Explorer, sidebars & batch registration)', P.errors.length === 0, P.errors.join(' | ').slice(0, 300));
  w.close();

  // ---- Multi-user Firestore CDE Visibility: Admin (Account 2) & Member whose Drive drive.file returns [] STILL see ALL shared folders & documents! ----
  {
    // Admin (Account 2) connected to Drive, but Drive listFolderContents returns [] (simulating Owner-created folders under per-user drive.file)
    P = loadPage(people[1], { connected: true }); await P.start(); w = P.w;
    w.alsoDrive.browseProjectFolder = async () => { const e = new Error('not found'); e.code = 'not-found'; throw e; };
    w.eval("go('folders')"); await sleep(60);
    t('Admin (second account) sees all shared project CDE folders from Firestore even when Google Drive drive.file returns empty/not-found',
      await until(() => /01\. Gambar DED/.test(text(w, '.ocda-cde-pane')) && /06\. Geoteknik/.test(text(w, '.ocda-cde-pane'))));
    await w.ocdaDriveBrowserEnter(geoWfId);
    t('Admin opens a subfolder and sees all registered documents inside it, plus + Register document',
      await until(() => /Borelog_A/.test(text(w, '.ocda-cde-pane')) && /CPT_Point1/.test(text(w, '.ocda-cde-pane')) && !!$(w, '[data-cde-register-here]')));
    w.close();

    // Member (view-only, Drive NOT connected) opens Workspace -> Folders and sees shared folders & published documents immediately
    P = loadPage(people[3], { connected: false }); await P.start(); w = P.w;
    w.eval("go('folders')"); await sleep(60);
    t('Member sees shared project folders immediately without connecting Drive and has NO + Register document button',
      await until(() => /01\. Gambar DED/.test(text(w, '.ocda-cde-pane'))) && !$(w, '[data-cde-register-here]') && !$(w, '[data-cde-new-folder]'));
    await w.ocdaDriveBrowserEnter(wfStrId);
    t('Member navigates into a folder and sees published documents stored in that folder',
      await until(() => /Beam schedule/.test(text(w, '.ocda-cde-pane')) || /Foundation plan/.test(text(w, '.ocda-cde-pane'))));
    w.close();
  }

  // Contributor & Member cannot add or manage folders (Option B: Owner & Admin only), but EVERY member can Show in Google Drive per their role authority
  P = loadPage(people[2], { connected: true }); await P.start(); w = P.w;
  w.eval("go('folders')"); await sleep(40);
  await w.ocdaDriveBrowserOpen();
  t('Contributor sees full-width CDE browser with + Register document, Show in Google Drive toolbar button, and NO + New folder or Import from Drive',
    await until(() => !!$(w, '.ocda-cde-frame') && !!$(w, '[data-cde-register-here]') && !!$(w, '[data-cde-show-drive]')) && !$(w, '.ocda-cde-sidebar') && !$(w, '[data-cde-new-folder]') && !$(w, '[data-cde-import-folders]'));
  const contribFoldBtn = $(w, '[data-cde-folder-menu]');
  if (contribFoldBtn) contribFoldBtn.click();
  t('Contributor folder ⋯ menu offers Show in Google Drive per view authority, with NO manager-only folder mutations',
    !!contribFoldBtn && await until(() => !!$(w, '#modal.show [data-fm-show-drive]')) &&
    !$(w, '#modal.show [data-fm-sub]') && !$(w, '#modal.show [data-fm-rename]') && !$(w, '#modal.show [data-fm-move]') && !$(w, '#modal.show [data-fm-delete]'));
  w.closeModal();
  w.close();

  P = loadPage(people[3], { connected: false }); await P.start(); w = P.w;
  w.eval("go('folders')"); await sleep(40);
  await w.ocdaDriveBrowserOpen();
  t('Member also has Show in Google Drive on project folders (toolbar & folder menu) with view-only authority',
    await until(() => !!$(w, '[data-cde-show-drive]')) && !$(w, '[data-cde-new-folder]') && !$(w, '[data-cde-register-here]'));
  w.close();

  // ---- 4e. Document Status Priority Notifications: live stamps, review close auto-clear, and mandatory Removal Reason ----
  {
    const stampNotifs = inboxLog.filter(x => x.opts && x.opts.docStage === 'under_review' && Array.isArray(x.opts.toUids) && x.opts.toUids.includes('uC'));
    t('placing live stamps immediately sends detailed High Priority status + guidance notifications to the submitter',
      stampNotifs.length >= 2 && stampNotifs.every(x => x.opts.priority === 'high' && /Status: Under review/.test(x.text) && !!(x.opts.guidance && x.opts.guidance.length > 15)),
      `count=${stampNotifs.length}`);
    const s4Notif = inboxLog.find(x => x.opts && x.opts.docStage === 'reviewed' && typeof x.opts.perRecipient === 'function');
    const s4Owner = s4Notif && s4Notif.opts.perRecipient('uH', 'owner');
    const s4Sub = s4Notif && s4Notif.opts.perRecipient('uC', 'contributor');
    t('Admin Close review (S4) auto-clears Admin sticky item, sends Owner actionRequired+guidance and Submitter status update',
      !!s4Notif && clearedDocInbox.some(c => c.by === 'uA') && s4Owner && s4Owner.actionRequired === true && /Open to review/.test(s4Owner.guidance) && s4Sub && s4Sub.actionRequired === false && /waiting for Owner approval/.test(s4Sub.text));
    const b1Notif = inboxLog.find(x => x.opts && x.opts.docStage === 'partial' && typeof x.opts.perRecipient === 'function');
    const b1Sub = b1Notif && b1Notif.opts.perRecipient('uC', 'contributor');
    t('Owner partial approval (B1) auto-clears Owner sticky item and notifies Submitter with actionRequired + resubmit guidance',
      !!b1Notif && clearedDocInbox.some(c => c.by === 'uH') && b1Sub && b1Sub.actionRequired === true && /New revision/.test(b1Sub.guidance));

    // Shared document removal requires a mandatory reason note and notifies the submitter with that reason
    const remTarget = [...register.values()].find(d => d.ownerUid === 'uC' && d.title === 'Grid layout') || [...register.values()][0];
    P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
    await until(() => w.ocdaDocs.some(d => d.id === remTarget.id));
    w.ocdaRemove(remTarget.id);
    t('removing a shared document opens the mandatory Removal Reason modal', await until(() => !!$(w, '#ocdaRemoveReason') && !!$(w, '[data-remove-confirm]')));
    $(w, '[data-remove-confirm]').click();
    t('empty removal reason is blocked and document stays in register', register.has(remTarget.id) && /write a removal reason/.test(text(w, '#ocdaRemoveErr')));
    $(w, '#ocdaRemoveReason').value = 'Duplicate upload — wrong discipline folder';
    $(w, '[data-remove-confirm]').click();
    t('with a valid removal reason, document is removed and submitter is notified with the exact reason + guidance',
      await until(() => !register.has(remTarget.id) && /submitter notified/.test(toast(w))) &&
      inboxLog.some(x => x.docId === remTarget.id && x.opts && x.opts.docStage === 'removed' && /Duplicate upload — wrong discipline folder/.test(x.text) && /register a new copy/.test(x.opts.guidance || '')) &&
      clearedDocInbox.some(c => c.by === 'uH' && c.docId === remTarget.id));
    await sleep(30);
    w.close();
  }
}

// ---- 5. Waiting sharing changes: Admin can see the queue; only Owner can apply it ----
project = { ...project, roles: { ...project.roles, uB: 'member' }, memberInfo: { ...project.memberInfo, uB: { name: 'Budi', email: 'budi@gmail.com' } } };
P = loadPage(people[1]);
await P.start(); w = P.w;
w.eval("go('folders')"); await sleep(40);
t('an Admin sees the waiting sharing change but no Apply action', /1 sharing change is waiting/.test(text(w, '.ocda-drive')) && !$(w, '[data-drive-apply]') && /Waiting for the Project Owner/.test(text(w, '.ocda-drive')));
w.close();
P = loadPage(people[0]);
await P.start(); w = P.w;
w.eval("go('folders')"); await sleep(40);
t('the Owner session applies the waiting permission change', await until(() => perm('budi@gmail.com')?.role === 'reader'));
w.close();

// ---- 6. A new project gets its folder by itself (Drive connected while creating it) ----
const store2 = {}; Object.keys(store).forEach(k => delete store[k]); register.clear();
project = { ...project, id: 'P1', name: 'Gedung KANIM Kerinci' };
P = loadPage(people[0], { query: '&setup=folder', connected: true });
await P.start(); w = P.w;
t('right after creating the project, its YYMMDD-prefixed folder is created with no extra step', await until(() => store.config && /^\d{6} ALSO - Gedung KANIM Kerinci$/.test(world.files.get(store.config.folderId)?.name || '')) && !/Connect Google Drive/.test(text(w, '#modal.show')));
t('the setup marker is removed from the address', !/setup=/.test(w.location.search));
w.close();

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
