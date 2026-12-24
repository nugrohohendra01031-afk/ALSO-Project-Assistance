// The Documents screen with the project's Google Drive folder (ADR-0002), in the real workspace page (jsdom):
// the owner's one tap, the ISO 19650 note and life-cycle labels, uploading from the device into the project folder,
// picking only from the folder, a Member's view (no upload, Open gets the file from Drive, Request access), folder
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
const world = createDriveWorld(), store = {}, register = new Map(), markups = new Map(), lifecycle = new Map(), cleared = [];
const deny = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
const clone = x => JSON.parse(JSON.stringify(x));
function docsDb(me) {
  const mgr = ['owner', 'admin'].includes(me.role), canAdd = ['owner', 'admin', 'contributor'].includes(me.role);
  // Owner's rule: the Owner, the Admins and the Contributors see every submitted document.
  const see = d => mgr || me.role === 'contributor' || (d.visibleTo || []).includes(me.role) || d.ownerUid === me.uid;
  return {
    role: () => me.role, uid: () => me.uid, name: () => me.name, canWrite: () => me.role !== 'viewer',
    list: async () => [...register.values()].filter(see).map(d => ({ ...clone(d), shared: true })),
    register: async r => { if (!canAdd) throw deny(); if (store.config && !r.driveFileId) throw deny(); register.set(r.id, { ...clone(r), status: 'shared', projectId: 'P1', ownerUid: me.uid, ownerName: me.name, createdAt: new Date().toISOString() }) },
    setStatus: async (id, st, o = {}) => { const d = register.get(id), from = d.status || 'shared';
      const ok = (st === 'reviewed' && from === 'shared' && me.role === 'admin') || (st === 'published' && ['shared', 'reviewed'].includes(from) && me.role === 'owner' && o.publishedFileId && (from === 'shared') === (o.from === 'shared')) || (st === 'archived' && from === 'published' && mgr);
      if (!ok) throw deny(); d.status = st;
      if (st === 'reviewed') { d.reviewedBy = me.uid; d.reviewedAt = new Date().toISOString(); if (o.reviewedFileId) { d.reviewedFileId = o.reviewedFileId; d.reviewedLink = o.reviewedLink } }
      if (st === 'published') { d.approvedBy = me.uid; d.approvedAt = new Date().toISOString(); d.publishedFileId = o.publishedFileId; d.publishedLink = o.publishedLink; if (o.from === 'shared') d.reviewSkipped = true }
      if (st === 'archived') { d.archivedBy = me.uid; d.archivedAt = new Date().toISOString() } },
    share: async () => {}, remove: async id => register.delete(id), load: async () => ({ list: [], scales: {}, pageOrder: null, log: [] }),
    saveMarkup: async (id, m) => { const st = m.geometry && m.geometry.type; if (m.kind === 'stamp' && !((st === 'reviewed' && me.role === 'admin') || (['approved', 'approved_as_noted', 'for_construction'].includes(st) && me.role === 'owner') || (['under_review', 'revise_resubmit', 'rejected', 'superseded'].includes(st) && ['owner', 'admin'].includes(me.role)) || (['draft', 'for_review'].includes(st) && ['owner', 'admin', 'contributor'].includes(me.role)))) throw deny(); const l = markups.get(id) || []; markups.set(id, l.filter(x => x.id !== m.id).concat([clone(m)])) },
    deleteMarkup: async (id, mid) => { markups.set(id, (markups.get(id) || []).filter(x => x.id !== mid)) }, saveState: async () => {},
    saveLifecycle: async (id, r) => { if (me.role !== 'owner' || !['shared', 'reviewed'].includes(register.get(id).status)) throw deny(); lifecycle.set(id, clone(r)) },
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
  w.alsoDocs = docsDb(me);
  w.alsoDriveInitials = (n, e) => initialsOf(n, e);
  w.alsoLifecyclePdf = LifecyclePdf;
  w.ALSO_PDFLIB = pdfLib;
  w.eval(uiScript);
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
t('one tap: the folder is created in the owner\'s Drive, with 03 PUBLISHED and 04 ARCHIVE inside', await until(() => store.config && /Project folder ready/.test(toast(w))) && world.files.get(store.config.folderId).name === 'ALSO - Rusun Kuala Tungkal' && ['03 PUBLISHED', '04 ARCHIVE'].every(n => [...world.files.values()].some(f => f.name === n && f.parents[0] === store.config.folderId)));
const folderId = store.config.folderId, publishedId = store.config.stages.published;
const perm = em => (world.perms.get(folderId) || []).find(p => p.emailAddress === em);
t('the team is shared automatically: Admin edits, Contributor and Member view', perm('ari@gmail.com')?.role === 'writer' && perm('citra@gmail.com')?.role === 'reader' && perm('elfaza@gmail.com')?.role === 'reader');
w.eval('render()'); await sleep(30);
t('the folder bar shows the folder, Open in Google Drive and Folder health', /ALSO - Rusun Kuala Tungkal/.test(text(w, '.ocda-drive')) && /Open in Google Drive/.test(text(w, '.ocda-drive')) && !!$(w, '[data-drive-health]'));
t('the register form offers Upload from this device and Choose from your submissions folder only', !!$(w, '#ocdaDriveFile') && !!$(w, '[data-drive-pick]') && !$(w, '#ocdaFile') && !$(w, '#ocdaLink'));

// ---- 2. Upload a drawing from the device: it goes into the Owner's 01 UNREVIEWED and is submitted ----
const RV = store.config.review;
t('the review folder (01 UNREVIEWED, 02 REVIEWED) is made with the project folder, and the bar links it', RV && world.files.get(RV.unreviewedId).name === '01 UNREVIEWED' && !!$(w, '[data-drive-review-folder]'));
const dwg = new Uint8Array([68, 87, 71, 1, 2, 3, 4]);
$(w, '#ocdaTitle').value = 'Column detail';
Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, dwg, 'K2 column detail.dwg')] });
w.ocdaDriveRegister('upload');
t('the upload lands in the Owner\'s 01 UNREVIEWED with the name it was submitted with', await until(() => [...world.files.values()].some(f => f.name === 'K2 column detail.dwg' && f.parents[0] === RV.unreviewedId)));
t('it is submitted with its Drive file, fingerprint and link', await until(() => [...register.values()].some(d => d.title === 'Column detail' && d.driveFileId && d.driveParentId === RV.unreviewedId && d.sha256 === sha(dwg) && /^https:\/\/drive\.google\.com\/file\//.test(d.fileLink))));
w.eval('render()'); await sleep(30);
t('the register row shows its life-cycle stage and who submitted it', /Shared · awaiting review/.test(text(w, 'table')) && /Submitted by Hendra Nugroho/.test(text(w, '.ocda-history')));
t('the project folder and the review folder sit in My Drive / ALSO / ALSO PROJECT ASSISTANT, nothing loose', (() => { const pf = [...world.files.values()].find(f => f.tag === 'project-assistant' && f.owners[0].emailAddress === 'hendra@gmail.com'); return pf && world.files.get(folderId).parents[0] === pf.id && world.files.get(RV.folderId).parents[0] === pf.id && world.files.get(pf.parents[0]).name === 'ALSO' })());
t('the form says where the file goes: the Owner\'s 01 UNREVIEWED', /REVIEW › 01 UNREVIEWED/.test(text(w, '.ocda-drive-form')));
// An older submissions folder of one's own (before this update): ALSO's own list, Google's picker only as a fallback
$(w, '[data-drive-pick]').click();
t('without an older submissions folder the list says so, with Google\'s picker as the fallback', await until(() => /No files in your submissions folder yet/.test(text(w, '#ocdaFileList'))) && !!$(w, '#ocdaFileList [data-drive-google]') && !P.drive.calls.some(c => c[0] === 'pick'));
const oldRoot = await P.drive.createFolder('ALSO - Rusun Kuala Tungkal - SUBMISSIONS (Hendra Nugroho)'), oldWip = await P.drive.createFolder('01 WIP', oldRoot.id), oldShared = await P.drive.createFolder('02 SHARED', oldRoot.id);
store.submit = { uH: { folderId: oldRoot.id, wipId: oldWip.id, sharedId: oldShared.id, sharedWith: [] } }; w.alsoDrive.state.mySubmit = store.submit.uH;
const draft = world.addFile({ name: 'B1 beam draft.dwg', mimeType: 'application/acad', parents: [store.submit.uH.wipId], ownerEmail: 'hendra@gmail.com', byApp: true, modifiedTime: '2026-12-24T03:00:00Z' });
$(w, '#ocdaTitle').value = 'Beam B1';
$(w, '[data-drive-pick]').click();
await until(() => $(w, '[data-drive-use="' + draft + '"]'));
t('a file still in 01 WIP is listed as 01 WIP', /B1 beam draft\.dwg/.test(text(w, '#ocdaFileList')) && /01 WIP/.test(text(w, '#ocdaFileList')));
$(w, '[data-drive-use="' + draft + '"]').click();
t('Submit from the list registers it and moves it into the Owner\'s 01 UNREVIEWED', await until(() => [...register.values()].some(d => d.title === 'Beam B1' && d.driveFileId === draft)) && world.files.get(draft).parents[0] === RV.unreviewedId && world.files.get(draft).name === 'B1 beam draft.dwg');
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
t('a Member sees that she can view the folder', /You can view this folder in Google Drive/.test(text(w, '.ocda-drive')));
t('a Member gets no upload or pick (Contributors submit, Admins review, the Owner approves)', !$(w, '#ocdaDriveFile') && !$(w, '[data-drive-pick]') && /Contributors submit documents, Admins review them and the Owner approves them/.test(text(w, '.card')));
await until(() => $(w, '[data-drive-copy]'));
const entry = [...register.values()][0];
w.ocdaDriveCopy(entry.id);
t('a Member cannot open a document before the Owner approves it', await until(() => /waiting for the Owner's approval/.test(toast(w))));
$(w, '[data-request-access]').click();
await until(() => $(w, '#ocdaReqSend'));
$(w, '#ocdaReqWant').value = 'edit'; $(w, '#ocdaReqNote').value = 'I update the drawings';
$(w, '#ocdaReqSend').click();
t('Request access sends an edit request to the owner', await until(() => store.requests.uE && store.requests.uE.want === 'edit' && store.bell.some(b => b.to === 'uH')));
t('no page errors (member)', P.errors.length === 0, P.errors.join(' | ').slice(0, 300));
w.close();

// ---- 3b. A Contributor (drafter) can upload ----
P = loadPage(people[2]);
await P.start(); w = P.w;
t('a Contributor gets Upload from this device and Pick from the project folder', !!$(w, '#ocdaDriveFile') && !!$(w, '[data-drive-pick]'));
t('a Contributor has no Folder health (Owner and Admin)', !$(w, '[data-drive-health]'));
t('a Contributor never gets a Request access button either', !$(w, '[data-request-access]'));
// Choosing a file is not a tap Google accepts for its window: without a Drive connection ALSO asks for one tap first
t('the Contributor is not connected to Drive yet', !P.drive.connected());
$(w, '#ocdaTitle').value = 'Grid layout';
Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, new Uint8Array([9, 8, 7]), 'Grid layout.dwg')] });
w.ocdaDriveRegister('upload');
t('uploading without a Drive connection asks for one tap on Continue (no blocked Google window)', await until(() => $(w, '#modal.show [data-drive-continue]')) && !P.drive.calls.some(c => c[0] === 'connect' && c[1] === P.drive.email));
$(w, '#modal.show [data-drive-continue]').click();
t('Continue opens Google\'s window from that tap, then the same file uploads and is submitted', await until(() => [...register.values()].some(d => d.title === 'Grid layout')) && P.drive.calls.some(c => c[0] === 'connect' && c[1] === P.drive.email));
// A blocked Google window (any other step) also ends in the Continue button, and the step runs after it
P.drive.expire();
let blockedOnce = true; const realConnect = P.drive.connect;
P.drive.connect = async (...a) => { if (blockedOnce) { blockedOnce = false; throw Object.assign(new Error('blocked'), { code: 'popup-blocked' }) } return realConnect(...a) };
$(w, '[data-drive-pick]').click();
await until(() => $(w, '#ocdaFileList [data-drive-google]'));
$(w, '#ocdaFileList [data-drive-google]').click();
t('a blocked Google window shows Continue instead of an error', await until(() => $(w, '#modal.show [data-drive-continue]')) && !/blocked/i.test(text(w, '#toast')));
$(w, '#modal.show [data-drive-continue]').click();
t('after Continue the same step carries on (Google\'s picker opens at the Owner\'s 01 UNREVIEWED)', await until(() => P.drive.calls.some(c => c[0] === 'pick' && c[1].folderId === store.config.review.unreviewedId)));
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

// ---- 3d. Drive connected with another Google account than the ALSO account ----
{
  const me = people.find(p => p.role === 'admin') || people[1];
  P = loadPage(me, { connected: true }); w = P.w;
  await P.start();
  P.drive.connectedEmail = () => 'someone.else@gmail.com';
  const anyDoc = [...register.values()][0];
  w.ocdaDriveCopy(anyDoc.id);
  t('the wrong Google account gets a plain card naming both accounts, with one button to switch', await until(() => $(w, '#modal.show [data-drive-switch]')) && /someone\.else@gmail\.com/.test(text(w, '#modal')) && new RegExp(me.email.replace('.', '\\.')).test(text(w, '#modal')));
  P.drive.connectedEmail = () => me.email;
  P.drive.next.pick = [anyDoc.publishedFileId || anyDoc.driveFileId];
  $(w, '#modal.show [data-drive-switch]').click();
  t('after switching, the same step carries on and the document opens', await until(() => /Got your copy|Opening/.test(toast(w))) && P.errors.length === 0, toast(w));
  await sleep(300);
  w.close();
}

// ---- 4. The owner's folder health: people, the request, files; Approve ----
P = loadPage(people[0], { connected: true });
await P.start(); w = P.w;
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
const k2 = new Uint8Array([75, 50, 1, 2]);
$(w, '#ocdaTitle').value = 'Beam schedule';
Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, k2, 'Beam schedule.dwg')] });
w.ocdaDriveRegister('upload');
if (!P.drive.connected()) { await until(() => $(w, '#modal.show [data-drive-continue]')); $(w, '#modal.show [data-drive-continue]').click() }
t('the Contributor\'s submission goes into the Owner\'s 01 UNREVIEWED (Google keeps her as the file\'s owner)', await until(() => [...register.values()].some(d => d.title === 'Beam schedule')) && (() => { const f = world.files.get([...register.values()].find(d => d.title === 'Beam schedule').driveFileId); return f.parents[0] === RV.unreviewedId && f.owners[0].emailAddress === 'citra@gmail.com' })());
t('the Contributor has no Review or Approve button', !$(w, '[data-doc-review]') && !$(w, '[data-doc-approve]'));
w.close();
const beam = [...register.values()].find(d => d.title === 'Beam schedule');
P = loadPage(people[1]); await P.start(); w = P.w;
await until(() => $(w, '[data-doc-review]'));
t('the Admin never gets a Request access button (the Owner\'s second hand; access follows the role)', !$(w, '[data-request-access]') && /comes with your role|added by itself/.test(text(w, '.ocda-drive')) || !$(w, '[data-request-access]'));
t('the Admin sees "Reviewed: pass to Owner", and no Approve or Return', !!$(w, '[data-doc-review]') && !$(w, '[data-doc-approve]') && !/Return/.test(text(w, 'table')));
w.ocdaDriveReview(beam.id);
t('the Admin passes it to the Owner', await until(() => register.get(beam.id).status === 'reviewed' && register.get(beam.id).reviewedBy === 'uA'));
t('the reviewed file is in the Owner\'s 02 REVIEWED as S4-AA_<name> (ISO 19650 status code with the Admin\'s initials)', (() => { const f = world.files.get(register.get(beam.id).reviewedFileId), dir = f && world.files.get(f.parents[0]); return f && f.name === 'S4-AA_Beam schedule.dwg' && dir && dir.name === '02 REVIEWED' && dir.id === RV.reviewedId })());
t('Documents explains the codes: own name in 01 UNREVIEWED, S4 with initials, A1 (UK National Annex)', /ISO 19650 status codes \(UK National Annex\)/.test(text(w, '.ocda-codes')) && /01 UNREVIEWED/.test(text(w, '.ocda-codes')) && !/S3/.test(text(w, '.ocda-codes')) && /S4-HN/.test(text(w, '.ocda-codes')) && /A1/.test(text(w, '.ocda-codes')));
w.close();
P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
await until(() => $(w, '[data-doc-approve]'));
t('the Owner sees Approve and the trail so far', !!$(w, '[data-doc-approve]') && /Reviewed by Ari Admin/.test(text(w, 'table')));
w.ocdaDriveApprove(beam.id);
const off = () => register.get(beam.id).publishedFileId && world.files.get(register.get(beam.id).publishedFileId);
t('Approve copies it into 03 PUBLISHED in the Owner\'s Drive; the Owner owns the official copy', await until(() => off() && /Approved/.test(toast(w))) && off().parents[0] === publishedId && off().owners[0].emailAddress === 'hendra@gmail.com' && off().name === 'A1_Beam schedule.dwg');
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
  $(w, '#ocdaTitle').value = 'Foundation plan';
  Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, pdfBytes, 'Foundation plan.pdf', 'application/pdf')] });
  w.ocdaDriveRegister('upload');
  t('a PDF is submitted into the Owner\'s 01 UNREVIEWED with its own name', await until(() => [...register.values()].some(d => d.title === 'Foundation plan')) && world.files.get([...register.values()].find(d => d.title === 'Foundation plan').driveFileId).name === 'Foundation plan.pdf');
  t('a Contributor gets only DRAFT and FOR REVIEW, never a decision stamp', await until(() => w.reviewEditor && w.reviewEditor.record) && (await sleep(200), !$(w, '#reviewStampBtn') || menuTypes(w).join() === 'draft,for_review'), $(w, '#reviewStampBtn') ? menuTypes(w).join() : 'no stamp button');
  w.reviewClose(); await sleep(50); w.close();
  const plan = [...register.values()].find(d => d.title === 'Foundation plan');
  // The Admin
  P = loadPage(people[1], { connected: true }); await P.start(); w = P.w;
  await until(() => $(w, '[data-doc-stamp]'));
  const actsA = w.ocdaStageActions(w.ocdaDocs.find(d => d.id === plan.id));
  t('for a PDF the Admin gets "Open to review" (the stamp is put on in the review workspace), not the plain button', /data-doc-stamp/.test(actsA) && /Open to review/.test(actsA) && !/data-doc-review/.test(actsA), actsA);
  await openStamp(P, plan.id);
  t('the header has one stamp button, an icon, and no separate stamp buttons', !!$(w, '#reviewStampBtn svg.review-icon') && $(w, '#reviewStampBtn').textContent.trim() === '' && $(w, '#reviewStampBtn').getAttribute('aria-label') === 'Stamps' && !$(w, '#reviewStampBar [data-review-stamp]'));
  const adminList = menuTypes(w);
  t('the Admin\'s list: DRAFT, FOR REVIEW, UNDER REVIEW, REVIEWED, REVISE AND RESUBMIT, REJECTED, SUPERSEDED (no Owner stamps)', adminList.join() === 'draft,for_review,under_review,reviewed,revise_resubmit,rejected,superseded', adminList.join());
  $(w, '#reviewStampBtn').click(); await until(() => $(w, '#reviewStampMenu'));
  t('each stamp in the list shows its name in capitals and what it does', /REVISE AND RESUBMIT/.test($(w, '#reviewStampMenu').textContent) && /Moves the file to 02 REVIEWED/.test($(w, '#reviewStampMenu').textContent));
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  t('Escape closes the list', !$(w, '#reviewStampMenu'));
  await pick(w, 'reviewed');
  t('pressing the stamp asks where it goes: tap or drag it on the drawing, then Stamp here', await until(() => $(w, '#reviewStampPlace')) && /Tap or drag to place the REVIEWED stamp/.test($(w, '#reviewStampPlace').textContent) && !!w.reviewEditor.placing);
  t('…and nothing is stamped or moved yet', !(markups.get(plan.id) || []).some(m => m.kind === 'stamp') && register.get(plan.id).status === 'shared');
  t('the stamp being placed shows on the drawing, see-through, with a frame to drag', !!w.document.querySelector('#reviewOverlay [data-review-placing] rect.review-stamp-handle') && !!w.document.querySelector('#reviewOverlay [data-review-placing] rect.review-stamp'));
  w.reviewStampCancel();
  t('Cancel puts nothing on the document', !$(w, '#reviewStampPlace') && !w.reviewEditor.placing && !w.document.querySelector('#reviewOverlay [data-review-placing]'));
  await pick(w, 'reviewed');
  Object.assign(w.reviewEditor.placing, { pageIndex: 1, x: 0.08, y: 0.55 }); // as if dragged to the lower left of sheet 2
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  t('the Reviewed stamp passes it to the Owner', await until(() => register.get(plan.id).status === 'reviewed' && register.get(plan.id).reviewedBy === 'uA'));
  const fileNow = world.files.get(register.get(plan.id).reviewedFileId);
  t('and renames it S4-AA_<name> in the Owner\'s 02 REVIEWED', fileNow && fileNow.name === 'S4-AA_Foundation plan.pdf' && fileNow.parents[0] === store.config.review.reviewedId);
  t('the stamp is saved where the Admin placed it: REVIEWED, S4-AA, Ari Admin, sheet 2 lower left', await until(() => (markups.get(plan.id) || []).some(m => m.kind === 'stamp' && m.geometry.type === 'reviewed' && m.geometry.code === 'S4-AA' && m.geometry.name === 'Ari Admin' && m.pageIndex === 1 && Math.abs(m.geometry.x - 0.08) < 1e-9 && Math.abs(m.geometry.y - 0.55) < 1e-9)));
  w.eval('reviewEditor.page=2;reviewDrawMarkups()');
  t('the stamp is drawn on that page', !!w.document.querySelector('#reviewOverlay rect.review-stamp') && /REVIEWED/.test(w.document.querySelector('#reviewOverlay').textContent));
  w.reviewDeleteMarkup((markups.get(plan.id) || []).find(m => m.kind === 'stamp').id);
  t('the REVIEWED stamp can\'t be deleted (it renamed and moved the file)', w.reviewEditor.markups.some(m => m.kind === 'stamp') && /renamed or published the file, so it stays/.test(toast(w)));
  t('after the stamp the Admin has no stamps left (the Owner decides now)', !$(w, '#reviewStampBtn'));
  w.reviewClose(); w.close();
  // The Owner: a comment from the review, then the Approved stamp
  P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
  await until(() => w.ocdaDocs.some(d => d.id === plan.id));
  const actsO = w.ocdaStageActions(w.ocdaDocs.find(d => d.id === plan.id));
  t('for a PDF the Owner gets "Open to approve", not the plain Approve', /Open to approve/.test(actsO) && !/data-doc-approve/.test(actsO), actsO);
  await openStamp(P, plan.id);
  w.reviewEditor.markups.push(...clone(markups.get(plan.id) || []));
  w.reviewEditor.markups.push({ id: 'MK-1', kind: 'cloud', pageIndex: 0, geometry: { x: .1, y: .1, x2: .3, y2: .3 }, comments: [{ id: 'C1', text: 'Check the pile cap reinforcement at grid B', authorUid: 'uA', authorName: 'Ari Admin', createdAt: '2026-12-24T14:30:00Z' }], events: [], status: 'resolved', authorUid: 'uA', authorName: 'Ari Admin', createdAt: '2026-12-24T14:29:00Z' });
  const ownerList = menuTypes(w);
  t('the Owner\'s list once the Admin has reviewed it: every decision stamp (no REVIEWED, no DRAFT or FOR REVIEW after review)', ownerList.join() === 'under_review,approved,approved_as_noted,revise_resubmit,rejected,for_construction,superseded', ownerList.join());
  let asked = '', written = null;
  w.confirm = q => { asked = q; return true };
  w.alsoLifecyclePdf = { ...LifecyclePdf, buildApprovedPdf: (lib, o) => { written = o.stamps; return LifecyclePdf.buildApprovedPdf(lib, o) } };
  await pick(w, 'approved');
  Object.assign(w.reviewEditor.placing, { pageIndex: 0, x: 0.4, y: 0.7 });
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  t('the Owner is asked first: final, can\'t be undone, stamps where they were placed, comments go into the record file next to the A1 copy', /final step and can't be undone/.test(asked) && /stamps are drawn where they were placed/.test(asked) && /Document Lifecycle Record, its own file next to it: A1_Foundation plan - Lifecycle Record\.pdf/.test(asked) && /A1_Foundation plan\.pdf/.test(asked) && !/printed blank/.test(asked));
  t('the Approved stamp publishes it', await until(() => register.get(plan.id).status === 'published', 15000), toast(w));
  t('the approved copy gets both stamps where they were placed (Reviewed on sheet 2, Approved on sheet 1)', written && written.length === 2 && written.some(x => x.type === 'reviewed' && x.pageIndex === 1 && Math.abs(x.box.x - 0.08) < 1e-9) && written.some(x => x.type === 'approved' && x.pageIndex === 0 && Math.abs(x.box.x - 0.4) < 1e-9 && Math.abs(x.box.y - 0.7) < 1e-9), JSON.stringify(written && written.map(x => [x.type, x.pageIndex, x.box])));
  const a1 = world.files.get(register.get(plan.id).publishedFileId);
  t('A1_<name>.pdf is in the Owner\'s 03 PUBLISHED, owned by the Owner', a1 && a1.name === 'A1_Foundation plan.pdf' && a1.parents[0] === store.config.stages.published && a1.owners[0].emailAddress === 'hendra@gmail.com');
  const back = a1 && await pdfLib.PDFDocument.load(a1.bytes);
  t('the approved copy has just its two sheets (nothing appended)', back && back.getPageCount() === 2);
  const recFile = [...world.files.values()].find(f => f.name === 'A1_Foundation plan - Lifecycle Record.pdf');
  const recDoc = recFile && await pdfLib.PDFDocument.load(recFile.bytes);
  t('the Document Lifecycle Record is its own PDF next to it in 03 PUBLISHED, owned by the Owner', recFile && recFile.parents[0] === store.config.stages.published && recFile.owners[0].emailAddress === 'hendra@gmail.com' && recDoc && recDoc.getPageCount() === 1);
  const rec = lifecycle.get(plan.id);
  t('the whole record is kept in ALSO: both stamps, the markup and its comment', rec && /Reviewed stamp S4-AA · Ari Admin/.test(rec.text) && /Approved stamp A1 · Hendra Nugroho/.test(rec.text) && /Check the pile cap reinforcement at grid B/.test(rec.text) && rec.count === 2);
  t('then the review\'s markups and comments are removed', cleared.includes(plan.id) && !markups.has(plan.id));
  t('the review workspace closes and the Owner is told where the copy is', await until(() => !w.reviewEditor.record) && /03 PUBLISHED/.test(toast(w)));
  w.close();
  // The Rejected stamp (Owner or Admin): placed like the others; it only marks the document (no rename, no move)
  P = loadPage(people[2], { connected: true }); await P.start(); w = P.w;
  $(w, '#ocdaTitle').value = 'Pile layout';
  Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, pdfBytes, 'Pile layout.pdf', 'application/pdf')] });
  w.ocdaDriveRegister('upload');
  await until(() => [...register.values()].some(d => d.title === 'Pile layout'));
  await until(() => w.reviewEditor && w.reviewEditor.record); w.reviewClose(); await sleep(50); w.close();
  const pile = [...register.values()].find(d => d.title === 'Pile layout'), pileName = world.files.get(pile.driveFileId).name;
  P = loadPage(people[1], { connected: true }); await P.start(); w = P.w;
  await openStamp(P, pile.id);
  let askedR = ''; w.confirm = q => { askedR = q; return true };
  await pick(w, 'rejected');
  t('the Rejected stamp is placed the same way', /Tap or drag to place the REJECTED stamp/.test($(w, '#reviewStampPlace').textContent));
  Object.assign(w.reviewEditor.placing, { pageIndex: 0, x: 0.3, y: 0.3 });
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  t('the Admin is told it only marks the document', /keeps its name and stays where it is/.test(askedR));
  t('the Rejected stamp is saved where it was placed', await until(() => (markups.get(pile.id) || []).some(m => m.kind === 'stamp' && m.geometry.type === 'rejected' && m.geometry.code === '' && m.geometry.name === 'Ari Admin' && Math.abs(m.geometry.x - 0.3) < 1e-9)));
  t('…drawn in red with REJECTED on it', !!w.document.querySelector('#reviewOverlay rect.review-stamp-rejected') && /REJECTED/.test(w.document.querySelector('#reviewOverlay').textContent));
  t('the file is not renamed or moved and the document is not passed on', register.get(pile.id).status === 'shared' && world.files.get(pile.driveFileId).name === pileName);
  t('after a Rejected stamp there is no stamp button any more', !$(w, '#reviewStampBtn'));
  // A plain stamp comes off again (owner, 2026-12-25): pick it, move it, delete it, Undo
  const rej = () => w.reviewEditor.markups.find(m => m.kind === 'stamp' && m.geometry.type === 'rejected');
  w.reviewSetTool('select'); w.reviewSelectMarkup(rej().id, 'pop');
  t('a picked plain stamp shows four corner handles', w.document.querySelectorAll('#reviewOverlay [data-sel-ui] [data-handle]').length === 4);
  t('its box offers Delete', !!$(w, '#reviewPop [data-pop-act="delete"]'));
  $(w, '#reviewPop [data-pop-act="delete"]').click();
  t('Delete takes the Rejected stamp off, and it is removed from the review', !rej() && await until(() => !(markups.get(pile.id) || []).some(m => m.kind === 'stamp')));
  t('…so the stamp button is back', !!$(w, '#reviewStampBtn'));
  w.reviewUndo();
  t('Undo puts the Rejected stamp back where it was', !!rej() && Math.abs(rej().geometry.x - 0.3) < 1e-9 && await until(() => (markups.get(pile.id) || []).some(m => m.kind === 'stamp' && m.geometry.type === 'rejected')) && !$(w, '#reviewStampBtn'));
  w.reviewClose(); w.close();
  // APPROVED AS NOTED (Owner) publishes the file as A1, as APPROVED does (owner, 2026-12-25: "Yes, publish as A1")
  P = loadPage(people[2], { connected: true }); await P.start(); w = P.w;
  $(w, '#ocdaTitle').value = 'Column schedule';
  Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, pdfBytes, 'Column schedule.pdf', 'application/pdf')] });
  w.ocdaDriveRegister('upload');
  await until(() => [...register.values()].some(d => d.title === 'Column schedule'));
  await until(() => w.reviewEditor && w.reviewEditor.record); w.reviewClose(); await sleep(50); w.close();
  const beamS = [...register.values()].find(d => d.title === 'Column schedule');
  P = loadPage(people[0], { connected: true }); await P.start(); w = P.w;
  await openStamp(P, beamS.id);
  let askedN = '', writtenN = null; w.confirm = q => { askedN = q; return true };
  w.alsoLifecyclePdf = { ...LifecyclePdf, buildApprovedPdf: (lib, o) => { writtenN = o.stamps; return LifecyclePdf.buildApprovedPdf(lib, o) } };
  await pick(w, 'approved_as_noted');
  Object.assign(w.reviewEditor.placing, { pageIndex: 0, x: 0.5, y: 0.1 });
  $(w, '#reviewStampPlace [data-stamp-confirm]').click();
  t('APPROVED AS NOTED asks the same final question as APPROVED', /Put your APPROVED AS NOTED stamp/.test(askedN) && /final step and can't be undone/.test(askedN));
  t('APPROVED AS NOTED publishes the document as A1', await until(() => register.get(beamS.id).status === 'published', 15000) && world.files.get(register.get(beamS.id).publishedFileId).name === 'A1_Column schedule.pdf', toast(w));
  t('…with the APPROVED AS NOTED stamp, A1, in green where it was placed', writtenN && writtenN.length === 1 && writtenN[0].type === 'approved_as_noted' && writtenN[0].color === 'green' && writtenN[0].lines[0] === 'APPROVED AS NOTED  A1' && Math.abs(writtenN[0].box.x - 0.5) < 1e-9, JSON.stringify(writtenN && writtenN[0]));
  t('the record names the APPROVED AS NOTED stamp', /APPROVED AS NOTED stamp A1 · Hendra Nugroho/.test((lifecycle.get(beamS.id) || {}).text || ''), ((lifecycle.get(beamS.id) || {}).text || '').split('\n').slice(0, 4).join(' | '));
  w.close();
}

// ---- 5. Waiting sharing changes: an Admin's app applies them ----
project = { ...project, roles: { ...project.roles, uB: 'member' }, memberInfo: { ...project.memberInfo, uB: { name: 'Budi', email: 'budi@gmail.com' } } };
P = loadPage(people[1]);
await P.start(); w = P.w;
t('an Admin sees a waiting sharing change with Apply now', /1 sharing change is waiting/.test(text(w, '.ocda-drive')) && !!$(w, '[data-drive-apply]'));
$(w, '[data-drive-apply]').click();
t('one tap shares the folder with the new member', await until(() => perm('budi@gmail.com')?.role === 'reader'));
w.close();

// ---- 6. A new project gets its folder by itself (Drive connected while creating it) ----
const store2 = {}; Object.keys(store).forEach(k => delete store[k]); register.clear();
project = { ...project, id: 'P1', name: 'Gedung KANIM Kerinci' };
P = loadPage(people[0], { query: '&setup=folder', connected: true });
await P.start(); w = P.w;
t('right after creating the project, its folder is created with no extra step', await until(() => store.config && world.files.get(store.config.folderId)?.name === 'ALSO - Gedung KANIM Kerinci') && !/Connect Google Drive/.test(text(w, '#modal.show')));
t('the setup marker is removed from the address', !/setup=/.test(w.location.search));
w.close();

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
