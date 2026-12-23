// The Documents screen with the project's Google Drive folder (ADR-0002), in the real workspace page (jsdom):
// the owner's one tap, the ISO 19650 note and life-cycle labels, uploading from the device into the project folder,
// picking only from the folder, a Member's view (no upload, Open gets the file from Drive, Request access), folder
// health with Approve, and a new project getting its folder by itself. Google Drive is the in-memory fake
// (tests/fake-drive.mjs) behind the app's own logic (assets/js/also-drive-project.js).
// Needs: npm i --no-save jsdom@26 fake-indexeddb@6
import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { createProjectDrive, projectDriveErrorText } from '../assets/js/also-drive-project.js';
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
const world = createDriveWorld(), store = {}, register = new Map();
const deny = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
const clone = x => JSON.parse(JSON.stringify(x));
function docsDb(me) {
  const mgr = ['owner', 'admin'].includes(me.role), canAdd = ['owner', 'admin', 'contributor'].includes(me.role);
  const see = d => mgr || (d.visibleTo || []).includes(me.role === 'contributor' ? 'member' : me.role) || d.ownerUid === me.uid;
  return {
    role: () => me.role, uid: () => me.uid, name: () => me.name, canWrite: () => me.role !== 'viewer',
    list: async () => [...register.values()].filter(see).map(d => ({ ...clone(d), shared: true })),
    register: async r => { if (!canAdd) throw deny(); if (store.config && !r.driveFileId) throw deny(); register.set(r.id, { ...clone(r), status: 'shared', projectId: 'P1', ownerUid: me.uid, ownerName: me.name, createdAt: new Date().toISOString() }) },
    share: async () => {}, remove: async id => register.delete(id), load: async () => ({ list: [], scales: {}, pageOrder: null, log: [] }),
    saveMarkup: async () => {}, deleteMarkup: async () => {}, saveState: async () => {},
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
t('one tap: the folder is created in the owner\'s Drive, with the ISO 19650 folders inside', await until(() => store.config && /Project folder ready/.test(toast(w))) && world.files.get(store.config.folderId).name === 'ALSO - Rusun Kuala Tungkal' && ['01 WIP', '02 SHARED', '03 PUBLISHED', '04 ARCHIVE'].every(n => [...world.files.values()].some(f => f.name === n && f.parents[0] === store.config.folderId)));
const folderId = store.config.folderId, sharedId = store.config.stages.shared;
const perm = em => (world.perms.get(folderId) || []).find(p => p.emailAddress === em);
t('the team is shared automatically: Admin and Contributor edit, Member views', perm('ari@gmail.com')?.role === 'writer' && perm('citra@gmail.com')?.role === 'writer' && perm('elfaza@gmail.com')?.role === 'reader');
w.eval('render()'); await sleep(30);
t('the folder bar shows the folder, Open in Google Drive and Folder health', /ALSO - Rusun Kuala Tungkal/.test(text(w, '.ocda-drive')) && /Open in Google Drive/.test(text(w, '.ocda-drive')) && !!$(w, '[data-drive-health]'));
t('the register form offers Upload from this device and Pick from the project folder only', !!$(w, '#ocdaDriveFile') && !!$(w, '[data-drive-pick]') && !$(w, '#ocdaFile') && !$(w, '#ocdaLink'));

// ---- 2. Upload a drawing from the device: it goes into 02 SHARED and is registered ----
const dwg = new Uint8Array([68, 87, 71, 1, 2, 3, 4]);
$(w, '#ocdaTitle').value = 'Column detail';
Object.defineProperty($(w, '#ocdaDriveFile'), 'files', { configurable: true, value: [fileOf(w, dwg, 'K2 column detail.dwg')] });
w.ocdaDriveRegister('upload');
t('the upload lands in the project folder\'s 02 SHARED folder in Google Drive', await until(() => [...world.files.values()].some(f => f.name === 'K2 column detail.dwg' && f.parents[0] === sharedId)));
t('it is registered with its Drive file, fingerprint and link', await until(() => [...register.values()].some(d => d.title === 'Column detail' && d.driveFileId && d.driveParentId === sharedId && d.sha256 === sha(dwg) && /^https:\/\/drive\.google\.com\/file\//.test(d.fileLink))));
w.eval('render()'); await sleep(30);
t('the register row shows its life-cycle stage', /Shared · awaiting review/.test(text(w, 'table')));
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
P.drive.next.pick = [entry.driveFileId];
w.ocdaDriveCopy(entry.id);
t('Open gets her own copy from Google Drive (same fingerprint) for markup', await until(() => /Got your copy/.test(toast(w))) && w.eval(`ocdaDocs.find(d=>d.id==="${entry.id}").localCopy`) === true);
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
w.close();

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
