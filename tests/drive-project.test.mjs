// Project folder in the owner's Google Drive (ADR-0002): the app's own logic (assets/js/also-drive-project.js)
// with an in-memory Drive (tests/fake-drive.mjs) and the project's Drive records.
// Owner Hendra connects once and the folder is created and shared by role; role changes, removals, a member
// without a Google account, requests for access, picking only from the folder, uploads into the folder,
// getting a copy, folder health, and what happens without a Drive connection.
// Run: node tests/drive-project.test.mjs
import { createProjectDrive, pendingChanges, wantedDriveRole, folderNameFor, projectDriveErrorText, SUBMIT_FOLDERS, baseName, initialsOf, codeName } from '../assets/js/also-drive-project.js';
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
t('Owner owns, Admin edits, Contributor, Member and Viewer view the Owner\'s folder', wantedDriveRole('owner') === 'owner' && wantedDriveRole('admin') === 'writer' && wantedDriveRole('contributor') === 'reader' && wantedDriveRole('member') === 'reader' && wantedDriveRole('viewer') === 'reader');
t('an approved edit request lifts a Member to Editor', wantedDriveRole('member', 'writer') === 'writer' && wantedDriveRole('viewer', 'writer') === 'writer');
t('folder name is "ALSO - <project>"', folderNameFor('Rusun Kuala Tungkal') === 'ALSO - Rusun Kuala Tungkal' && folderNameFor('') === 'ALSO - Project');
t('before any sharing every non-owner is a waiting change', pendingChanges(project, null).filter(c => c.type === 'add').map(c => c.uid).sort().join() === 'uA,uE,uV');

// ---- the owner: one tap ----
const h = session(H);
await h.pd.load();
t('no folder before setup', !h.pd.hasFolder());
const setup = await h.pd.setupFolder();
const folderId = store.config && store.config.folderId, folder = world.files.get(folderId), publishedId = store.config && store.config.stages && store.config.stages.published;
t('one tap connects Google Drive (Allow screen) and creates the folder', world.calls.some(c => c[0] === 'connect' && c[1] === H.email) && folder && folder.name === 'ALSO - Rusun Kuala Tungkal');
t('the folder is in the owner\'s own Drive; Editors (Admins) may share it', folder.owners[0].emailAddress === H.email && folder.writersCanShare === true);
t('the Owner\'s folder holds the approved documents: 03 PUBLISHED and 04 ARCHIVE inside', ['published','archive'].every(k => world.files.get(store.config.stages[k])?.parents[0] === folderId) && world.files.get(publishedId).name === '03 PUBLISHED');
t('the project keeps the folder record (owner, link)', store.config.ownerUid === H.uid && store.config.ownerEmail === H.email && /^https:\/\/drive\.google\.com\/drive\/folders\//.test(store.config.folderLink) && store.folderLink === store.config.folderLink);
const perm = em => (world.perms.get(folderId) || []).find(p => p.emailAddress === em);
t('Admin gets Editor, Member and Viewer get Viewer, automatically', perm(A.email)?.role === 'writer' && perm(E.email)?.role === 'reader');
t('a person without a Google account is recorded, not retried forever', store.access.people.uV.state === 'needs-google-account' && !perm(V.email));
t('setup reports what was done', setup.done === 2 && setup.failed === 1, JSON.stringify(setup));
t('nothing is waiting after setup', h.pd.pending().length === 0, JSON.stringify(h.pd.pending()));
const tagged = (tag, em) => [...world.files.values()].filter(f => f.tag === tag && f.owners[0].emailAddress === em);
const homeH = tagged('home', H.email), projH = tagged('project-assistant', H.email);
t('nothing loose in My Drive: the project folder sits in My Drive / ALSO / ALSO PROJECT ASSISTANT', homeH.length === 1 && homeH[0].name === 'ALSO' && homeH[0].parents[0] === 'root_' + H.email && projH.length === 1 && projH[0].name === 'ALSO PROJECT ASSISTANT' && projH[0].parents[0] === homeH[0].id && folder.parents[0] === projH[0].id);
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
t('a new Contributor joining is a waiting change the Admin sees', aq.pd.pending().some(c => c.type === 'add' && c.uid === 'uC' && c.role === 'reader'));
r = await aq.pd.applyPending({ interactive: true });
t('the Admin\'s app shares the folder: the Contributor can view it', perm(C.email)?.role === 'reader' && store.access.people.uC.state === 'shared' && r.done === 1);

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

// ---- picking: from the Owner's folder or the person's own submissions folder ----
const inFolder = world.addFile({ name: 'DED STR Rev00.pdf', parents: [folderId], ownerEmail: H.email, bytes: new Uint8Array([7, 7, 7]) });
const outside = world.addFile({ name: 'Personal.pdf', parents: ['root_' + H.email], ownerEmail: H.email });
const trashed = world.addFile({ name: 'Old.pdf', parents: [folderId], trashed: true, ownerEmail: H.email });
const gdoc = world.addFile({ name: 'Notes', parents: [folderId], mimeType: 'application/vnd.google-apps.document', ownerEmail: H.email });
h.drive.next.pick = [inFolder];
let got = await h.pd.pickForRegister();
const lastPick = world.calls.filter(c => c[0] === 'pick').slice(-1)[0][1];
t('the picker opens at the person\'s own submissions folder (02 SHARED)', lastPick.folderId === store.submit.uH.sharedId && world.files.get(store.submit.uH.sharedId).name === '02 SHARED');
t('a file in the Owner\'s project folder is accepted, with its bytes', got && got.file.id === inFolder && new Uint8Array(got.bytes)[0] === 7);
h.drive.next.pick = [outside];
const outErr = await h.pd.pickForRegister().catch(x => x);
t('a file outside the project folders is refused, with a plain reason', outErr.code === 'outside-folder' && /outside the project folder/.test(projectDriveErrorText(outErr)));
h.drive.next.pick = [trashed];
t('a file in the Drive trash is refused', await rejects(h.pd.pickForRegister(), 'trashed'));
h.drive.next.pick = [gdoc];
t('a Google Docs file is refused (save a PDF copy)', await rejects(h.pd.pickForRegister(), 'google-native'));
h.drive.next.pick = [];
t('closing the picker registers nothing', (await h.pd.pickForRegister()) === null);
t('a Member cannot submit (Owner, Admin and Contributor only)', await rejects(e.pd.pickForRegister(), 'not-contributor'));
t('a Member cannot upload', await rejects(e.pd.uploadForRegister({ name: 'x.pdf' }), 'not-contributor'));

// ---- a Contributor submits from her laptop: the file stays in HER Drive ----
const c = session(C); await c.pd.load();
const drawing = { name: 'Column detail.dwg', type: 'application/acad', size: 3, arrayBuffer: async () => new Uint8Array([4, 4, 4]).buffer };
const cg = await c.pd.uploadForRegister(drawing);
const sub = store.submit.uC, subRoot = sub && world.files.get(sub.folderId), cfile = cg && world.files.get(cg.file.id);
t('her first submission makes "ALSO - <project> - SUBMISSIONS" in her own Drive with 01 WIP and 02 SHARED', subRoot && /^ALSO - Rusun Kuala Tungkal - SUBMISSIONS/.test(subRoot.name) && subRoot.owners[0].emailAddress === C.email && world.files.get(sub.wipId).name === '01 WIP' && world.files.get(sub.sharedId).name === '02 SHARED');
t('the drawing goes into her 02 SHARED, owned by her', cfile && cfile.parents[0] === sub.sharedId && cfile.owners[0].emailAddress === C.email);
const projC = tagged('project-assistant', C.email);
t('her submissions folder sits in her own My Drive / ALSO / ALSO PROJECT ASSISTANT', projC.length === 1 && subRoot.parents[0] === projC[0].id && world.files.get(projC[0].parents[0]).name === 'ALSO');
const subPerm = em => (world.perms.get(sub.sharedId) || []).find(p => p.emailAddress === em);
t('her 02 SHARED: the Owner and the Admins may edit (the Admin\'s review renames and moves the file), not Members', subPerm(H.email)?.role === 'writer' && subPerm(A.email)?.role === 'writer' && !subPerm(V.email) && sub.sharedWith.includes(H.email + '#writer'));
t('her file is named with the ISO 19650 code S3 (shared for review)', world.files.get(cg.file.id).name === 'S3_Column detail.dwg');
t('the bytes kept for review are the device file', new Uint8Array(cg.bytes)[0] === 4);
const cg2 = await c.pd.uploadForRegister({ ...drawing, name: 'Beam detail.dwg' });
t('her next submission uses the same folder (no second folder)', [...world.files.values()].filter(f => /SUBMISSIONS/.test(f.name || '') && f.owners[0].emailAddress === C.email).length === 1 && world.files.get(cg2.file.id).parents[0] === sub.sharedId);
// A new Admin joins later: her next submission shares 02 SHARED with him too
const A2 = { uid: 'uA2', name: 'Dedi Site Manager', email: 'dedi@gmail.com' };
project = { ...project, roles: { ...project.roles, uA2: 'admin' }, memberInfo: { ...project.memberInfo, uA2: { name: A2.name, email: A2.email } } };
await c.pd.uploadForRegister({ ...drawing, name: 'Slab detail.dwg' });
t('a new Admin gets access to her submissions with her next submission', subPerm(A2.email)?.role === 'writer');
// Owner's rule: Owner, Admins and Contributors all see submissions, without anyone sharing by hand
const C2 = { uid: 'uC2', name: 'Dodi Engineer', email: 'dodi@gmail.com' };
project = { ...project, roles: { ...project.roles, uC2: 'contributor' }, memberInfo: { ...project.memberInfo, uC2: { name: C2.name, email: C2.email } } };
t('before she opens ALSO again, the new Contributor has no access yet', !subPerm(C2.email));
const addedNow = await c.pd.syncSubmissionSharing();
t('when she next opens ALSO, a new Contributor gets view access to her submissions by itself', addedNow === 1 && subPerm(C2.email)?.role === 'reader' && store.submit.uC.sharedWith.includes(C2.email));
t('Members and Viewers still do not see submissions before the Owner publishes them', !subPerm(E.email) && !subPerm(V.email));
t('running it again shares nothing twice', (await c.pd.syncSubmissionSharing()) === 0);
const c2 = session(C2, { connected: true }); await c2.pd.load();
const otherEntry = { id: 'D-C', driveFileId: cg.file.id, ownerUid: C.uid, title: 'Column detail', fileName: 'Column detail.dwg' };
c2.drive.next.pick = [cg.file.id];
const seen2 = await c2.pd.getCopy(otherEntry);
t('another Contributor can open a submission before it is published (shared, so Google shows it)', seen2 && seen2.file.id === cg.file.id);
// Drive connected with another Google account than the ALSO account: refused with a plain message
const a3 = session({ ...A, email: 'ari@gmail.com' }); const wrong = world.account('somebody.else@gmail.com', { connected: true });
const pdWrong = createProjectDrive({ drive: wrong, data: createDriveData(store, A, () => project), getProject: () => project, getUser: () => A, getRole: () => 'admin' });
await pdWrong.load();
t('Drive connected with another Google account is refused (it would see "No documents")', await rejects(pdWrong.getCopy(otherEntry), 'wrong-google-account') && pdWrong.accountMismatch() && /another Google account/.test(projectDriveErrorText({ code: 'wrong-google-account' })));
t('it never shares or changes anything with the other account', (await pdWrong.syncSubmissionSharing()) === 0);

// ---- an Admin submits too: into the Admin's own Drive ----
await a.pd.load();
const local = { name: 'Site photo.jpg', type: 'image/jpeg', size: 4, arrayBuffer: async () => new Uint8Array([9, 8, 7, 6]).buffer };
got = await a.pd.uploadForRegister(local);
t('an Admin\'s upload goes into the Admin\'s own submissions folder', got && world.files.get(got.file.id).parents[0] === store.submit.uA.sharedId && world.files.get(got.file.id).owners[0].emailAddress === A.email);

// ---- ISO 19650 status codes in the file name (UK National Annex): S3 -> S4-<initials> -> A1 ----
t('initials come from the person\'s name (Hendra Nugroho = HN)', initialsOf('Hendra Nugroho') === 'HN' && initialsOf('Elfaza Athika') === 'EA' && initialsOf('', 'ari@gmail.com') === 'AR');
t('a code replaces an earlier one, the original name stays', codeName('S4', 'S3_Foundation Details.pdf', 'HN') === 'S4-HN_Foundation Details.pdf' && codeName('A1', 'S4-HN_Foundation Details.pdf') === 'A1_Foundation Details.pdf' && baseName('S3_x.pdf') === 'x.pdf');
// ---- the Admin reviews: the file moves to the Owner's 02 REVIEWED as S4-<initials> ----
const shared = { id: 'D-1', title: 'Column detail', fileName: 'Column detail.dwg', driveFileId: cg.file.id, driveParentId: sub.sharedId, ownerUid: C.uid, status: 'shared' };
t('the Owner cannot do the Admin\'s review', await rejects(h.pd.review(shared), 'not-admin'));
t('a Contributor cannot review', await rejects(c.pd.review(shared), 'not-admin'));
const rv = await a.pd.review(shared);
const reviewedDir = [...world.files.values()].find(f => f.tag === 'reviewed');
t('the Admin\'s review moves the file into 02 REVIEWED inside the Owner\'s project folder', rv && rv.moved && reviewedDir && reviewedDir.name === '02 REVIEWED' && reviewedDir.parents[0] === folderId && world.files.get(cg.file.id).parents[0] === reviewedDir.id);
t('and renames it S4-<the Admin\'s initials>_<name> (Ari Admin = AA)', world.files.get(cg.file.id).name === 'S4-AA_Column detail.dwg' && rv.file.id === cg.file.id);
t('it is still the submitter\'s file (nothing copied)', world.files.get(cg.file.id).owners[0].emailAddress === C.email && [...world.files.values()].filter(f => /Column detail/.test(f.name || '')).length === 1);
// If Google refuses to move another person's file, a copy with the S4 name goes to 02 REVIEWED instead
world.onlyOwnerMoves = true;
const beam = { id: 'D-2', title: 'Beam detail', fileName: 'Beam detail.dwg', driveFileId: cg2.file.id, driveParentId: sub.sharedId, ownerUid: C.uid, status: 'shared' };
const rv2 = await a.pd.review(beam);
world.onlyOwnerMoves = false;
t('when Google refuses the move, ALSO puts an S4 copy in 02 REVIEWED and the submission stays', rv2 && !rv2.moved && world.files.get(rv2.file.id).parents[0] === reviewedDir.id && world.files.get(rv2.file.id).name === 'S4-AA_Beam detail.dwg' && world.files.get(cg2.file.id).parents[0] === sub.sharedId);

// ---- the Owner approves: the official copy is made in the Owner's 03 PUBLISHED, named A1 ----
const entry = { id: 'D-1', title: 'Column detail', fileName: 'Column detail.dwg', driveFileId: cg.file.id, driveParentId: sub.sharedId, ownerUid: C.uid, status: 'reviewed', reviewedFileId: cg.file.id };
t('an Admin cannot approve', await rejects(a.pd.approve(entry)));
t('a Contributor cannot approve', await rejects(c.pd.approve(entry)));
const ap = await h.pd.approve(entry);
const official = ap && world.files.get(ap.copy.id);
t('Approve copies the submission into 03 PUBLISHED of the Owner\'s folder', official && official.parents[0] === publishedId && official.name === 'A1_Column detail.dwg');
t('the Owner owns the official copy (the Owner\'s storage, not the submitter\'s)', official.owners[0].emailAddress === H.email && world.files.get(cg.file.id).owners[0].emailAddress === C.email);
t('the copy is the same file, and the approval reports where it came from', official.bytes[0] === 4 && ap.from === 'reviewed');
const published = { ...entry, status: 'published', publishedFileId: ap.copy.id };

// ---- a Member opens documents ----
e.drive.expire();
t('a Member cannot open a submission that is not published yet', await rejects(e.pd.getCopy(entry), 'not-published'));
const picksBefore = world.calls.filter(x => x[0] === 'pick').length;
got = await e.pd.getCopy(published);
t('a published document opens from the Owner\'s folder (Drive connects for her), with no Google picker window', world.calls.some(x => x[0] === 'connect' && x[1] === E.email) && world.calls.filter(x => x[0] === 'pick').length === picksBefore && got && new Uint8Array(got.bytes)[0] === 4);
// A file ALSO can't see yet (added through Google Drive itself): Google's window comes up for just that file
const outsideApp = world.addFile({ name: 'Added in Drive.pdf', parents: [publishedId], ownerEmail: H.email, byApp: false });
e.drive.next.pick = [outsideApp];
got = await e.pd.getCopy({ ...published, publishedFileId: outsideApp });
const memberPick = world.calls.filter(x => x[0] === 'pick').slice(-1)[0][1];
t('only a file ALSO cannot see yet asks Google\'s window, for just that file', JSON.stringify(memberPick.fileIds) === JSON.stringify([outsideApp]) && !!got);
a.drive.next.pick = [cg.file.id];
t('an Admin can open the submission to review it', !!(await a.pd.getCopy(entry)));

// ---- a newer revision is approved: the older published copy moves to 04 ARCHIVE ----
await h.pd.archiveCopy(published);
t('the superseded published copy moves to 04 ARCHIVE', world.files.get(ap.copy.id).parents[0] === store.config.stages.archive);
world.files.get(ap.copy.id).parents = [publishedId];

// ---- folder health ----
const ownerEntry = { id: 'D-1', driveFileId: inFolder, ownerUid: H.uid };
const entries = [ownerEntry, { id: 'D-2', driveFileId: outside, ownerUid: H.uid, driveStatus: 'ok' }, { id: 'D-3', driveFileId: trashed, ownerUid: H.uid }, { id: 'D-4', driveFileId: world.addFile({ name: 'Admin.pdf', parents: [folderId] }), ownerUid: A.uid }];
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

// ---- a second project reuses the same ALSO / ALSO PROJECT ASSISTANT ----
{
  const w2 = createDriveWorld(), st2 = {};
  let pj = { id: 'P2', name: 'Gedung KANIM', ownerUid: H.uid, roles: { uH: 'owner' }, memberInfo: { uH: { name: H.name, email: H.email } } };
  const mk = (proj) => { const drive = w2.account(H.email); const data = createDriveData(st2, H, () => proj); return { drive, pd: createProjectDrive({ drive, data, getProject: () => proj, getUser: () => H, getRole: () => 'owner' }) } };
  const a = mk(pj); await a.pd.load(); await a.pd.setupFolder();
  const firstFolder = st2.config.folderId; st2.config = null;
  const pj3 = { ...pj, id: 'P3', name: 'Sekolah Rakyat' }; const b = mk(pj3); await b.pd.load(); await b.pd.setupFolder();
  const homes = [...w2.files.values()].filter(f => f.tag === 'home'), projs = [...w2.files.values()].filter(f => f.tag === 'project-assistant');
  t('a second project goes into the same ALSO / ALSO PROJECT ASSISTANT (no second ALSO folder)', homes.length === 1 && projs.length === 1 && w2.files.get(firstFolder).parents[0] === projs[0].id && w2.files.get(st2.config.folderId).parents[0] === projs[0].id);
  // A folder called "ALSO" that the person made themselves is never taken over (ALSO only finds its own, by tag)
  const w3 = createDriveWorld(), st3 = {}; w3.addFile({ id: 'myOwnAlso', name: 'ALSO', mimeType: 'application/vnd.google-apps.folder', parents: ['root_' + H.email], ownerEmail: H.email });
  const d3 = w3.account(H.email); const p3 = createProjectDrive({ drive: d3, data: createDriveData(st3, H, () => pj), getProject: () => pj, getUser: () => H, getRole: () => 'owner' });
  await p3.load(); await p3.setupFolder();
  t('the person\'s own "ALSO" folder is left alone; ALSO makes its own', w3.files.get(st3.config.folderId).parents[0] !== 'myOwnAlso' && [...w3.files.values()].filter(f => f.tag === 'home').length === 1);
}

// ---- folders made loose in My Drive before this fix move in by themselves ----
{
  const w4 = createDriveWorld(), st4 = {};
  const pj = { id: 'P4', name: 'Project Beta', ownerUid: H.uid, roles: { uH: 'owner' }, memberInfo: { uH: { name: H.name, email: H.email } } };
  const d4 = w4.account(H.email, { connected: true });
  // what the first build made: loose at the root of My Drive
  const looseP = (await d4.createFolder('ALSO - Project Beta')).id, looseS = (await d4.createFolder('ALSO - Project Beta - SUBMISSIONS (Hendra)')).id;
  const wip = (await d4.createFolder('01 WIP', looseS)).id, shared = (await d4.createFolder('02 SHARED', looseS)).id;
  st4.config = { folderId: looseP, folderLink: 'x', folderName: 'ALSO - Project Beta', ownerUid: H.uid, ownerEmail: H.email, stages: {}, subfolders: {} };
  st4.submit = { uH: { folderId: looseS, wipId: wip, sharedId: shared, sharedWith: [] } };
  const p4 = createProjectDrive({ drive: d4, data: createDriveData(st4, H, () => pj), getProject: () => pj, getUser: () => H, getRole: () => 'owner' });
  await p4.load();
  const r = await p4.tidyFolders();
  const proj = [...w4.files.values()].find(f => f.tag === 'project-assistant');
  t('the loose project folder and submissions folder move into ALSO / ALSO PROJECT ASSISTANT', r.moved === 2 && w4.files.get(looseP).parents[0] === proj.id && w4.files.get(looseS).parents[0] === proj.id, JSON.stringify(r));
  t('moving keeps the same folders (same links, same sharing)', st4.config.folderId === looseP && st4.submit.uH.folderId === looseS);
  t('running it again moves nothing', (await p4.tidyFolders()).moved === 0);
  // A folder the person moved somewhere else themselves stays there
  const elsewhere = (await d4.createFolder('My projects')).id; w4.files.get(looseP).parents = [elsewhere];
  t('a folder the person moved elsewhere is left where they put it', (await p4.tidyFolders()).moved === 0 && w4.files.get(looseP).parents[0] === elsewhere);

  // ---- ALSO's own list of the person's submission files ----
  const inShared = w4.addFile({ name: 'Plan.pdf', parents: [shared], ownerEmail: H.email, byApp: true, modifiedTime: '2026-12-24T01:00:00Z' });
  const inWip = w4.addFile({ name: 'Draft section.pdf', parents: [wip], ownerEmail: H.email, byApp: true, modifiedTime: '2026-12-24T02:00:00Z' });
  w4.addFile({ name: 'Added in Drive app.pdf', parents: [wip], ownerEmail: H.email });
  const list = await p4.mySubmissionFiles();
  t('ALSO lists the files it can see in 01 WIP and 02 SHARED, newest first, with their stage', list.map(f => f.name + ':' + f.stage).join() === 'Draft section.pdf:wip,Plan.pdf:shared', JSON.stringify(list.map(f => f.name)));
  t('a file added only through Google Drive stays hidden until picked once in Google\'s window', !list.some(f => f.name === 'Added in Drive app.pdf'));
  const used = await p4.useFile(inWip);
  t('submitting a file from 01 WIP moves it to 02 SHARED (ISO 19650: a submission is shared)', w4.files.get(inWip).parents[0] === shared && used.file.parents.includes(shared) && new Uint8Array(used.bytes).length === 3);
  const used2 = await p4.useFile(inShared);
  t('a file already in 02 SHARED is submitted where it is', w4.files.get(inShared).parents[0] === shared && used2.file.id === inShared);
  t('a file outside the submissions folders is refused', await rejects(p4.useFile(w4.addFile({ name: 'Elsewhere.pdf', parents: [elsewhere], ownerEmail: H.email, byApp: true })), 'outside-folder'));
}

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
