// Project folder in the owner's Google Drive (ADR-0002): the app's own logic (assets/js/also-drive-project.js)
// with an in-memory Drive (tests/fake-drive.mjs) and the project's Drive records.
// Owner Hendra connects once and the folder is created and shared by role; role changes, removals, a member
// without a Google account, requests for access, picking only from the folder, uploads into the folder,
// getting a copy, folder health, and what happens without a Drive connection.
// Run: node tests/drive-project.test.mjs
import { createProjectDrive, pendingChanges, wantedDriveRole, folderNameFor, projectDriveErrorText } from '../assets/js/also-drive-project.js';
import { createDriveWorld, createDriveData } from './fake-drive.mjs';

let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const rejects = async (p, code) => { try { await p; return false } catch (e) { return code ? e.code === code : true } };

const H = { uid: 'uH', name: 'Hendra Nugroho', email: 'hendra@gmail.com' },
  E = { uid: 'uE', name: 'Elfaza Athika', email: 'elfaza@gmail.com' },
  A = { uid: 'uA', name: 'Ari Admin', email: 'ari@gmail.com' },
  V = { uid: 'uV', name: 'Vina', email: 'vina@company.co.id' },
  B = { uid: 'uB', name: 'Budi', email: 'budi@gmail.com' };
let project = { id: 'P1', name: 'Rusun Kuala Tungkal', ownerUid: H.uid,
  roles: { uH: 'owner', uE: 'member', uA: 'admin', uV: 'viewer' },
  memberInfo: { uH: { name: H.name, email: H.email }, uE: { name: E.name, email: E.email }, uA: { name: A.name, email: A.email }, uV: { name: V.name, email: V.email } } };
const world = createDriveWorld({ noGoogle: ['vina@company.co.id'] });
const store = {};
const session = (me, opts) => { const drive = world.account(me.email, opts); const data = createDriveData(store, me, () => project);
  return { drive, data, pd: createProjectDrive({ drive, data, getProject: () => project, getUser: () => me, getRole: () => project.roles[me.uid] || '' }) } };

// ---- pure rules ----
t('Owner owns, Admin and Contributor edit, Member and Viewer view', wantedDriveRole('owner') === 'owner' && wantedDriveRole('admin') === 'writer' && wantedDriveRole('contributor') === 'writer' && wantedDriveRole('member') === 'reader' && wantedDriveRole('viewer') === 'reader');
t('an approved edit request lifts a Member to Editor', wantedDriveRole('member', 'writer') === 'writer' && wantedDriveRole('viewer', 'writer') === 'writer');
t('folder name is "ALSO - <project>"', folderNameFor('Rusun Kuala Tungkal') === 'ALSO - Rusun Kuala Tungkal' && folderNameFor('') === 'ALSO - Project');
t('before any sharing every non-owner is a waiting change', pendingChanges(project, null).filter(c => c.type === 'add').map(c => c.uid).sort().join() === 'uA,uE,uV');

// ---- the owner: one tap ----
const h = session(H);
await h.pd.load();
t('no folder before setup', !h.pd.hasFolder());
const setup = await h.pd.setupFolder();
const folderId = store.config && store.config.folderId, folder = world.files.get(folderId), sharedId = store.config && store.config.stages && store.config.stages.shared;
t('one tap connects Google Drive (Allow screen) and creates the folder', world.calls.some(c => c[0] === 'connect' && c[1] === H.email) && folder && folder.name === 'ALSO - Rusun Kuala Tungkal');
t('the folder is in the owner\'s own Drive; Editors (Admins) may share it', folder.owners[0].emailAddress === H.email && folder.writersCanShare === true);
t('the ISO 19650 folders are made inside: 01 WIP, 02 SHARED, 03 PUBLISHED, 04 ARCHIVE', ['wip','shared','published','archive'].every(k => world.files.get(store.config.stages[k])?.parents[0] === folderId) && world.files.get(sharedId).name === '02 SHARED');
t('the project keeps the folder record (owner, link)', store.config.ownerUid === H.uid && store.config.ownerEmail === H.email && /^https:\/\/drive\.google\.com\/drive\/folders\//.test(store.config.folderLink) && store.folderLink === store.config.folderLink);
const perm = em => (world.perms.get(folderId) || []).find(p => p.emailAddress === em);
t('Admin gets Editor, Member and Viewer get Viewer, automatically', perm(A.email)?.role === 'writer' && perm(E.email)?.role === 'reader');
t('a person without a Google account is recorded, not retried forever', store.access.people.uV.state === 'needs-google-account' && !perm(V.email));
t('setup reports what was done', setup.done === 2 && setup.failed === 1, JSON.stringify(setup));
t('nothing is waiting after setup', h.pd.pending().length === 0, JSON.stringify(h.pd.pending()));
t('a second setup tap does not create a second folder', (await h.pd.setupFolder(), [...world.files.values()].filter(f => f.name === 'ALSO - Rusun Kuala Tungkal').length === 1));

// ---- role changes, joins, removals: waiting changes applied by the owner's app ----
project = { ...project, roles: { ...project.roles, uE: 'admin', uB: 'member' }, memberInfo: { ...project.memberInfo, uB: { name: B.name, email: B.email } } };
let pend = h.pd.pending();
t('promoting a Member to Admin and a new member joining are waiting changes', pend.some(c => c.type === 'role' && c.uid === 'uE' && c.role === 'writer') && pend.some(c => c.type === 'add' && c.uid === 'uB'));
h.drive.expire();
let r = await h.pd.applyPending();
t('without a Drive connection in this tab, changes wait for a tap (no Google window opened by itself)', r.needsTap && r.waiting === 2 && !world.calls.slice(-1)[0][0].startsWith('connect'));
r = await h.pd.applyPending({ interactive: true });
t('one tap applies them: Elfaza now Editor, Budi Viewer', perm(E.email)?.role === 'writer' && perm(B.email)?.role === 'reader' && r.done === 2);
const { uB, ...rolesNoB } = project.roles; project = { ...project, roles: rolesNoB };
r = await h.pd.applyPending({ interactive: true });
t('removing a person from the project removes their Drive access', !perm(B.email) && !store.access.people.uB);
// Someone removed in Drive by hand: sharing again instead of failing
const pE = perm(E.email); world.perms.set(folderId, world.perms.get(folderId).filter(p => p !== pE));
project = { ...project, roles: { ...project.roles, uE: 'member' } };
r = await h.pd.applyPending({ interactive: true });
t('a permission removed by hand in Drive is shared again on the next change', perm(E.email)?.role === 'reader');
t('a Member cannot apply sharing changes', await rejects(session(E).pd.applyPending({ interactive: true }), 'not-manager'));
// An Admin's app applies waiting changes too, so they don't wait for a rarely active owner.
const C = { uid: 'uC', name: 'Citra Drafter', email: 'citra@gmail.com' };
project = { ...project, roles: { ...project.roles, uC: 'contributor' }, memberInfo: { ...project.memberInfo, uC: { name: C.name, email: C.email } } };
const aq = session(A); await aq.pd.load();
t('a new Contributor joining is a waiting change the Admin sees', aq.pd.pending().some(c => c.type === 'add' && c.uid === 'uC' && c.role === 'writer'));
r = await aq.pd.applyPending({ interactive: true });
t('the Admin\'s app shares the folder: the Contributor gets Editor', perm(C.email)?.role === 'writer' && store.access.people.uC.state === 'shared' && r.done === 1);

// ---- requests for access ----
const e = session(E);
await e.pd.load();
t('a member sees her own Drive access', e.pd.myAccess()?.state === 'shared' && e.pd.myAccess()?.role === 'reader');
await e.pd.requestAccess('edit', 'I update the drawings');
t('a member asks for edit access; the owner is told in the bell', store.requests.uE.state === 'pending' && store.requests.uE.want === 'edit' && store.bell.some(b => b.to === H.uid && b.from === E.uid));
const a = session(A); await a.pd.load();
t('an Admin cannot approve', await rejects(a.pd.decide('uE', true), 'not-owner'));
await h.pd.load();
r = await h.pd.decide('uE', true);
t('the owner approves and Elfaza gets Editor in Drive', perm(E.email)?.role === 'writer' && store.access.people.uE.override === 'writer' && store.requests.uE.state === 'approved');
await h.pd.removeEditOverride('uE');
t('the owner can take the edit access back', perm(E.email)?.role === 'reader' && !store.access.people.uE.override);
t('the owner never sends a request', (await h.pd.requestAccess('view')) === false);

// ---- picking: only from the project folder ----
const inFolder = world.addFile({ name: 'DED STR Rev00.pdf', parents: [folderId], ownerEmail: H.email, bytes: new Uint8Array([7, 7, 7]) });
const outside = world.addFile({ name: 'Personal.pdf', parents: ['root_' + H.email], ownerEmail: H.email });
const trashed = world.addFile({ name: 'Old.pdf', parents: [folderId], trashed: true, ownerEmail: H.email });
const gdoc = world.addFile({ name: 'Notes', parents: [folderId], mimeType: 'application/vnd.google-apps.document', ownerEmail: H.email });
h.drive.next.pick = [inFolder];
let got = await h.pd.pickForRegister();
const lastPick = world.calls.filter(c => c[0] === 'pick').slice(-1)[0][1];
t('the picker opens at the project folder', lastPick.folderId === folderId && lastPick.upload === true);
t('a file in the project folder is accepted, with its bytes', got && got.file.id === inFolder && new Uint8Array(got.bytes)[0] === 7);
h.drive.next.pick = [outside];
const outErr = await h.pd.pickForRegister().catch(x => x);
t('a file outside the project folder is refused, with a plain reason', outErr.code === 'outside-folder' && /outside the project folder/.test(projectDriveErrorText(outErr)));
h.drive.next.pick = [trashed];
t('a file in the Drive trash is refused', await rejects(h.pd.pickForRegister(), 'trashed'));
h.drive.next.pick = [gdoc];
t('a Google Docs file is refused (save a PDF copy)', await rejects(h.pd.pickForRegister(), 'google-native'));
h.drive.next.pick = [];
t('closing the picker registers nothing', (await h.pd.pickForRegister()) === null);
t('a Member cannot register (Owner, Admin and Contributor only)', await rejects(e.pd.pickForRegister(), 'not-contributor'));
t('a Member cannot upload into the folder', await rejects(e.pd.uploadForRegister({ name: 'x.pdf' }), 'not-contributor'));
const c = session(C); await c.pd.load();
const drawing = { name: 'Column detail.dwg', type: 'application/acad', size: 3, arrayBuffer: async () => new Uint8Array([4, 4, 4]).buffer };
const cg = await c.pd.uploadForRegister(drawing);
t('a Contributor (drafter) uploads a drawing into the project folder', cg && world.files.get(cg.file.id).parents[0] === sharedId && world.files.get(cg.file.id).owners[0].emailAddress === C.email);

// ---- uploading from a phone, tablet or laptop into the project folder ----
const local = { name: 'Site photo.jpg', type: 'image/jpeg', size: 4, arrayBuffer: async () => new Uint8Array([9, 8, 7, 6]).buffer };
got = await a.pd.uploadForRegister(local);
const up = world.files.get(got.file.id);
t('an Admin uploads a device file straight into the project folder (02 SHARED, submitted for checking)', up && up.parents[0] === sharedId && up.name === 'Site photo.jpg' && world.calls.some(c => c[0] === 'upload' && c[2] === sharedId));
t('the uploaded file is owned by the Admin who uploaded it (free Gmail)', up.owners[0].emailAddress === A.email);
t('the bytes kept for review are the device file', new Uint8Array(got.bytes)[0] === 9);

// If Google does not yet let the Admin's ALSO write into the owner's folder, she confirms the folder once in the picker.
const a2 = session(A); await a2.pd.load();
world.files.get(sharedId).byApp = false;
got = await a2.pd.uploadForRegister({ ...local, name: 'Beam detail.pdf', type: 'application/pdf' });
const grant = world.calls.filter(c => c[0] === 'pick').slice(-1)[0][1];
t('upload refused by Google at first: the Admin confirms the project folder once, then it uploads', grant.selectFolder === true && JSON.stringify(grant.fileIds) === JSON.stringify([sharedId]) && got && world.files.get(got.file.id).parents[0] === sharedId);
const a3 = session(A); await a3.pd.load(); a3.drive.next.refuseFolder = true;
t('if she closes that picker, nothing is uploaded', (await a3.pd.uploadForRegister({ ...local, name: 'Never.pdf' })) === null && ![...world.files.values()].some(f => f.name === 'Never.pdf'));
world.files.get(sharedId).byApp = true;

// ---- a member gets her own copy of a registered file ----
const entry = { id: 'D-1', title: 'DED STR', driveFileId: inFolder, ownerUid: H.uid };
e.drive.expire();
e.drive.next.pick = [inFolder];
got = await e.pd.getCopy(entry);
const memberPick = world.calls.filter(c => c[0] === 'pick').slice(-1)[0][1];
t('getting a copy connects Drive for the member and shows just that file', world.calls.some(c => c[0] === 'connect' && c[1] === E.email) && JSON.stringify(memberPick.fileIds) === JSON.stringify([inFolder]));
t('the member downloads the same bytes', got && new Uint8Array(got.bytes)[0] === 7);

// ---- folder health ----
const entries = [entry, { id: 'D-2', driveFileId: outside, ownerUid: H.uid, driveStatus: 'ok' }, { id: 'D-3', driveFileId: trashed, ownerUid: H.uid }, { id: 'D-4', driveFileId: world.addFile({ name: 'Admin.pdf', parents: [folderId] }), ownerUid: A.uid }];
world.seen = null;
let health = await h.pd.checkFiles(entries);
const st = id => health.find(x => x.id === id)?.status;
t('health: a file in the folder is OK', st('D-1') === 'ok');
t('health: a file moved out of the folder is flagged', st('D-2') === 'moved' && store.docs['D-2'].driveStatus === 'moved');
t('health: a file in the trash is flagged', st('D-3') === 'trashed');
t('health: a file ALSO cannot see (registered by someone else) is "unknown", not "deleted"', st('D-4') === 'unknown' && !store.docs['D-4']);
h.drive.next.pick = o => (o.multi && o.folderId === folderId) ? [...world.files.values()].filter(f => f.parents.includes(folderId) && !f.trashed).map(f => f.id) : [];
health = await h.pd.checkAll(entries);
t('"Check all files": the owner selects the folder once and every file can be checked', health.find(x => x.id === 'D-4')?.status === 'ok');
world.files.delete(inFolder);
health = await h.pd.checkFiles(entries);
t('health: a registered file deleted in Drive is flagged', health.find(x => x.id === 'D-1')?.status === 'deleted');
let fh = await h.pd.folderHealth();
t('health: who has access in Drive (owner, Editors, Viewers)', fh.folder === 'ok' && fh.permissions.some(p => p.role === 'owner' && p.emailAddress === H.email) && fh.permissions.some(p => p.emailAddress === A.email && p.role === 'writer'));
world.files.get(folderId).trashed = true;
fh = await h.pd.folderHealth();
t('health: the project folder in the Drive trash is flagged', fh.folder === 'trashed');
world.files.delete(folderId);
fh = await h.pd.folderHealth();
t('health: a deleted project folder is flagged', fh.folder === 'missing');
const old = store.config.folderId;
await h.pd.recreateFolder();
const nf = store.config.folderId;
t('the owner makes a new project folder and everyone is shared again', nf !== old && world.files.has(nf) && (world.perms.get(nf) || []).some(p => p.emailAddress === A.email && p.role === 'writer') && (world.perms.get(nf) || []).some(p => p.emailAddress === E.email));

// ---- connection lost while applying ----
project = { ...project, roles: { ...project.roles, uE: 'admin' } };
const before = JSON.stringify(store.access);
const h2 = session(H); await h2.pd.load();
h2.drive.connect = async () => { throw Object.assign(new Error('closed'), { code: 'popup-closed' }) };
t('if the owner closes Google\'s window, nothing changes and the change keeps waiting', await rejects(h2.pd.applyPending({ interactive: true }), 'popup-closed') && JSON.stringify(store.access) === before && h2.pd.pending().length === 1);

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
