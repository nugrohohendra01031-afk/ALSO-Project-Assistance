// Project folder in the owner's Google Drive (ADR-0002): the app's own logic (assets/js/also-drive-project.js)
// with an in-memory Drive (tests/fake-drive.mjs) and the project's Drive records.
// Owner Hendra connects once and the folder is created and shared by role; role changes, removals, a member
// without a Google account, requests for access, picking only from the folder, uploads into the folder,
// getting a copy, folder health, and what happens without a Drive connection.
// Run: node tests/drive-project.test.mjs
import { createProjectDrive, pendingChanges, wantedDriveRole, wantedReviewRole, wantedUploadRole, wantedArchiveRole, dateStampYYMMDD, folderNameFor, reviewFolderNameFor, archiveFolderNameFor, projectDriveErrorText, SUBMIT_FOLDERS, baseName, initialsOf, codeName, pdfName, recordName, packProjectArchiveInDrive, unpackProjectArchiveInDrive, trashProjectInDrive } from '../assets/js/also-drive-project.js';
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
t('the review folder: Admins edit, Contributors view and add to 01 UNREVIEWED, Members and Viewers nothing', wantedReviewRole('admin') === 'writer' && wantedReviewRole('contributor') === 'reader' && wantedReviewRole('member') === '' && wantedReviewRole('viewer') === '' && wantedUploadRole('contributor') === 'writer' && wantedUploadRole('admin') === '' && wantedUploadRole('member') === '');
t('the sibling archive folder: Admins and Contributors edit, Members and Viewers nothing', wantedArchiveRole('admin') === 'writer' && wantedArchiveRole('contributor') === 'writer' && wantedArchiveRole('member') === '' && wantedArchiveRole('viewer') === '');
t('chronological YYMMDD date prefix works for project, review, and archive folders', dateStampYYMMDD('2026-12-27T00:00:00Z') === '261227' && folderNameFor('Rusun Kuala Tungkal', '2026-12-27T00:00:00Z') === '261227 ALSO - Rusun Kuala Tungkal' && folderNameFor('', '2026-12-27T00:00:00Z') === '261227 ALSO - Project' && reviewFolderNameFor('Rusun Kuala Tungkal', '2026-12-27T00:00:00Z') === '261227 ALSO - Rusun Kuala Tungkal - REVIEW' && archiveFolderNameFor('Rusun Kuala Tungkal', '2026-12-27T00:00:00Z') === '261227 ALSO - Rusun Kuala Tungkal - ARCHIVE' && folderNameFor('261227 ALSO - Already Prefixed') === '261227 ALSO - Already Prefixed');
t('before any sharing every non-owner is a waiting change', pendingChanges(project, null).filter(c => c.type === 'add').map(c => c.uid).sort().join() === 'uA,uE,uV');

// ---- the owner: one tap ----
const h = session(H);
await h.pd.load();
t('no folder before setup', !h.pd.hasFolder());
const setup = await h.pd.setupFolder();
const folderId = store.config && store.config.folderId, folder = world.files.get(folderId), archiveId = store.config && store.config.stages && store.config.stages.archive;
const expectedName = folderNameFor('Rusun Kuala Tungkal', project.createdAt);
t('one tap connects Google Drive (Allow screen) and creates the YYMMDD-prefixed project folder', world.calls.some(c => c[0] === 'connect' && c[1] === H.email) && folder && folder.name === expectedName && /^\d{6} ALSO - Rusun Kuala Tungkal$/.test(folder.name));
t('the folder is in the owner\'s own Drive; Editors (Admins) may share it', folder.owners[0].emailAddress === H.email && folder.writersCanShare === true);
t('no 03 PUBLISHED or 04 ARCHIVE clutter inside the deliverable folder; one sibling "- ARCHIVE" folder sits beside it', !store.config.stages.published && archiveId && world.files.get(archiveId).name === archiveFolderNameFor('Rusun Kuala Tungkal', project.createdAt) && world.files.get(archiveId).parents[0] === folder.parents[0] && world.files.get(archiveId).parents[0] !== folderId && ![...world.files.values()].some(f => f.parents[0] === folderId && /03 PUBLISHED|04 ARCHIVE/.test(f.name || '')));
t('the project keeps the folder record (owner, link)', store.config.ownerUid === H.uid && store.config.ownerEmail === H.email && /^https:\/\/drive\.google\.com\/drive\/folders\//.test(store.config.folderLink) && store.folderLink === store.config.folderLink);
const perm = em => (world.perms.get(folderId) || []).find(p => p.emailAddress === em);
t('Admin gets Editor, Member and Viewer get Viewer, automatically', perm(A.email)?.role === 'writer' && perm(E.email)?.role === 'reader');
t('a person without a Google account is recorded, not retried forever', store.access.people.uV.state === 'needs-google-account' && !perm(V.email));
t('setup reports what was done (the Admin also gets the review and sibling archive folders)', setup.done === 4 && setup.failed === 1, JSON.stringify(setup));
const RV = store.config.review, rperm = (id, em) => (world.perms.get(id) || []).find(p => p.emailAddress === em);
const nested = await h.drive.createFolder("01 DESIGN", folderId);
world.addFile({ name: "Structural.pdf", parents: [nested.id], ownerEmail: H.email, byApp: true });
let browse = await h.pd.browseProjectFolder();
t('the browser lists only immediate children of the project root', browse.folder.id === folderId && browse.items.some(x => x.id === nested.id) && browse.items.every(x => x.parents.includes(folderId)));
browse = await h.pd.browseProjectFolder(nested.id);
t('nested navigation is allowed for a verified descendant folder', browse.folder.id === nested.id && browse.items.some(x => x.name === 'Structural.pdf'));
world.addFile({ name: "Linked specification", parents: [nested.id], mimeType: "application/vnd.google-apps.shortcut", byApp: true, ownerEmail: H.email });
browse = await h.pd.browseProjectFolder(nested.id);
t('the browser lists Drive shortcuts as ordinary file entries without following external targets', browse.items.some(x => x.name === 'Linked specification' && x.mimeType === 'application/vnd.google-apps.shortcut'));
const foreignFolder = await h.drive.createFolder("Personal", "");
t('a folder outside the project root is rejected', await rejects(h.pd.browseProjectFolder(foreignFolder.id), 'outside-folder'));
t('the separate review folder is rejected by the project browser', await rejects(h.pd.browseProjectFolder(store.config.review.folderId), 'outside-folder'));
t('the sibling archive folder IS browsable by the project browser (for Document Archive access)', (await h.pd.browseProjectFolder(archiveId)).folder.id === archiveId);
const memberBrowse = session(E);
await memberBrowse.pd.load();
// Simulate Drive's per-file app allowlist: the folder is shared with this member in Google Drive,
// but the member has not yet picked it for ALSO. The browser must request confirmation of this folder only.
const memberGetFile = memberBrowse.drive.getFile.bind(memberBrowse.drive);
let firstRootRead = true;
memberBrowse.drive.getFile = async id => {
  if (id === folderId && firstRootRead) { firstRootRead = false; const e = new Error('File not found'); e.code = 'not-found'; throw e; }
  return memberGetFile(id);
};
memberBrowse.drive.next.pick = [folderId];
browse = await memberBrowse.pd.browseProjectFolder();
t('a Member explicitly confirms the already-shared project folder in Picker when drive.file has not yet authorised it', browse.folder.id === folderId && memberBrowse.drive.calls.some(x => x[0] === 'pick' && x[1].fileIds[0] === folderId));
t('after folder confirmation, the Member can browse the shared project root as a reader', browse.folder.id === folderId);

t('setup also makes "YYMMDD ALSO - <project> - REVIEW" with 01 UNREVIEWED and 02 REVIEWED in the Owner\'s Drive', RV && world.files.get(RV.folderId)?.name === reviewFolderNameFor('Rusun Kuala Tungkal', project.createdAt) && world.files.get(RV.unreviewedId)?.name === '01 UNREVIEWED' && world.files.get(RV.reviewedId)?.name === '02 REVIEWED' && world.files.get(RV.unreviewedId).parents[0] === RV.folderId && world.files.get(RV.folderId).owners[0].emailAddress === H.email);
t('the review folder is not inside the project folder (Members and Viewers view the project folder)', world.files.get(RV.folderId).parents[0] === folder.parents[0] && world.files.get(RV.folderId).parents[0] !== folderId);
t('the Admin may edit the review and sibling archive folders; the Member and the Viewer get nothing', rperm(RV.folderId, A.email)?.role === 'writer' && !rperm(RV.folderId, E.email) && !rperm(RV.folderId, V.email) && store.reviewAccess.people.uA.state === 'shared' && rperm(archiveId, A.email)?.role === 'writer' && !rperm(archiveId, E.email) && !rperm(archiveId, V.email) && store.archiveAccess.people.uA.state === 'shared');
t('nothing is waiting after setup', h.pd.pending().length === 0, JSON.stringify(h.pd.pending()));
const tagged = (tag, em) => [...world.files.values()].filter(f => f.tag === tag && f.owners[0].emailAddress === em);
const homeH = tagged('home', H.email), projH = tagged('project-assistant', H.email);
t('nothing loose in My Drive: the project folder sits in My Drive / ALSO / ALSO PROJECT ASSISTANT', homeH.length === 1 && homeH[0].name === 'ALSO' && homeH[0].parents[0] === 'root_' + H.email && projH.length === 1 && projH[0].name === 'ALSO PROJECT ASSISTANT' && projH[0].parents[0] === homeH[0].id && folder.parents[0] === projH[0].id);
t('a second setup tap does not create a second folder', (await h.pd.setupFolder(), [...world.files.values()].filter(f => f.name === expectedName).length === 1));

// ---- role changes, joins, removals: waiting changes applied by the owner's app ----
project = { ...project, roles: { ...project.roles, uE: 'admin', uB: 'member' }, memberInfo: { ...project.memberInfo, uB: { name: B.name, email: B.email } } };
let pend = h.pd.pending();
t('promoting a Member to Admin and a new member joining are waiting changes', pend.some(c => c.type === 'role' && c.uid === 'uE' && c.role === 'writer') && pend.some(c => c.type === 'add' && c.uid === 'uB'));
h.drive.expire();
let r = await h.pd.applyPending();
t('without a Drive connection in this tab, changes wait for a tap (no Google window opened by itself)', r.needsTap && r.waiting === 4 && !world.calls.slice(-1)[0][0].startsWith('connect'));
r = await h.pd.applyPending({ interactive: true });
t('one tap applies them: Elfaza now Editor (plus Review & Archive), Budi Viewer', perm(E.email)?.role === 'writer' && perm(B.email)?.role === 'reader' && rperm(RV.folderId, E.email)?.role === 'writer' && rperm(archiveId, E.email)?.role === 'writer' && !rperm(RV.folderId, B.email) && r.done === 4);
const { uB, ...rolesNoB } = project.roles; project = { ...project, roles: rolesNoB };
r = await h.pd.applyPending({ interactive: true });
t('removing a person from the project removes their Drive access', !perm(B.email) && !store.access.people.uB);
// Someone removed in Drive by hand: sharing again instead of failing
const pE = perm(E.email); world.perms.set(folderId, world.perms.get(folderId).filter(p => p !== pE));
project = { ...project, roles: { ...project.roles, uE: 'member' } };
r = await h.pd.applyPending({ interactive: true });
t('a permission removed by hand in Drive is shared again on the next change', perm(E.email)?.role === 'reader');
t('back to Member: her review & archive folder access is removed', !rperm(RV.folderId, E.email) && !store.reviewAccess.people.uE && !rperm(archiveId, E.email) && !store.archiveAccess.people.uE);
t('a Member cannot apply sharing changes', await rejects(session(E).pd.applyPending({ interactive: true }), 'not-manager'));
// Admins can see pending access but cannot execute Google Drive permission changes.
const C = { uid: 'uC', name: 'Citra Drafter', email: 'citra@gmail.com' };
project = { ...project, roles: { ...project.roles, uC: 'contributor' }, memberInfo: { ...project.memberInfo, uC: { name: C.name, email: C.email } } };
const aq = session(A); await aq.pd.load();
t('a new Contributor joining is a waiting change the Admin can see', aq.pd.pending().some(c => c.type === 'add' && c.uid === 'uC' && c.role === 'reader') && aq.pd.pendingAll().filter(c => c.uid === 'uC').length === 4);
t('Admin cannot apply pending Google Drive sharing changes', await rejects(aq.pd.applyPending({ interactive: true }), 'not-owner'));
r = await h.pd.applyPending({ interactive: true });
t('the Owner applies sharing: the Contributor gets only the role-based project/review permissions', perm(C.email)?.role === 'reader' && store.access.people.uC.state === 'shared' && rperm(RV.folderId, C.email)?.role === 'reader' && rperm(RV.unreviewedId, C.email)?.role === 'writer' && rperm(archiveId, C.email)?.role === 'writer' && store.uploadAccess.people.uC.state === 'shared' && store.archiveAccess.people.uC.state === 'shared' && r.done === 4);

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

// ---- picking: from the Owner's folders (or an older own submissions folder) ----
const inFolder = world.addFile({ name: 'DED STR Rev00.pdf', parents: [folderId], ownerEmail: H.email, bytes: new Uint8Array([7, 7, 7]) });
const outside = world.addFile({ name: 'Personal.pdf', parents: ['root_' + H.email], ownerEmail: H.email });
const personalSource = world.addFile({ name: 'My private drawing.pdf', parents: ['root_' + H.email], ownerEmail: H.email, bytes: new Uint8Array([8, 6, 4]) });
t('another project member cannot inspect the Owner\'s unshared personal Drive file', await rejects(memberBrowse.drive.getFile(personalSource), 'not-found'));
h.drive.next.pick = [personalSource];
const personalSubmission = await h.pd.pickPersonalDriveFileForRegister();
const personalCopy = personalSubmission && world.files.get(personalSubmission.file.id);
t('personal Drive picker opens at My Drive root with navigation (not restricted to the project folder)', world.calls.filter(c => c[0] === 'pick').slice(-1)[0][1].folderId === 'root' && world.calls.filter(c => c[0] === 'pick').slice(-1)[0][1].showNav === true);
t('only the explicitly selected personal file is copied into the project review folder', personalCopy && personalCopy.id !== personalSource && personalCopy.parents.includes(RV.unreviewedId) && new Uint8Array(personalSubmission.bytes)[0] === 8);
t('the original personal Drive file remains in its original folder and is not moved or shared', world.files.get(personalSource).parents[0] === 'root_' + H.email && !(world.perms.get(personalSource) || []).some(p => p.emailAddress !== H.email));
const trashed = world.addFile({ name: 'Old.pdf', parents: [folderId], trashed: true, ownerEmail: H.email });
const gdoc = world.addFile({ name: 'Notes', parents: [folderId], mimeType: 'application/vnd.google-apps.document', ownerEmail: H.email });
h.drive.next.pick = [inFolder];
let got = await h.pd.pickForRegister();
const lastPick = world.calls.filter(c => c[0] === 'pick').slice(-1)[0][1];
t('the picker opens at the Owner\'s 01 UNREVIEWED', lastPick.folderId === RV.unreviewedId);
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

// ---- older projects (before this update): submissions go to the submitter's own Drive, as before ----
const keepReview = store.config.review; delete store.config.review;
const cl = session(C); await cl.pd.load();
const drawing = { name: 'Column detail.dwg', type: 'application/acad', size: 3, arrayBuffer: async () => new Uint8Array([4, 4, 4]).buffer };
t('without the review folder a Contributor is not "review ready"', !cl.pd.reviewReady());
const lg = await cl.pd.uploadForRegister({ ...drawing, name: 'Old detail.dwg' });
const sub = store.submit.uC, subRoot = sub && world.files.get(sub.folderId), lfile = lg && world.files.get(lg.file.id);
t('older project: the first submission makes "YYMMDD ALSO - <project> - SUBMISSIONS" in her own Drive with 01 WIP and 02 SHARED', subRoot && /^\d{6} ALSO - Rusun Kuala Tungkal - SUBMISSIONS/.test(subRoot.name) && subRoot.owners[0].emailAddress === C.email && world.files.get(sub.wipId).name === '01 WIP' && world.files.get(sub.sharedId).name === '02 SHARED');
t('older project: the drawing goes into her 02 SHARED, owned by her, with its own name (no code on submit)', lfile && lfile.parents[0] === sub.sharedId && lfile.owners[0].emailAddress === C.email && lfile.name === 'Old detail.dwg');
const projC = tagged('project-assistant', C.email);
t('her submissions folder sits in her own My Drive / ALSO / ALSO PROJECT ASSISTANT', projC.length === 1 && subRoot.parents[0] === projC[0].id && world.files.get(projC[0].parents[0]).name === 'ALSO');
const subPerm = em => (world.perms.get(sub.sharedId) || []).find(p => p.emailAddress === em);
t('her 02 SHARED: the Owner and the Admins may edit, not Members', subPerm(H.email)?.role === 'writer' && subPerm(A.email)?.role === 'writer' && !subPerm(V.email) && sub.sharedWith.includes(H.email + '#writer'));
const C2 = { uid: 'uC2', name: 'Dodi Engineer', email: 'dodi@gmail.com' };
project = { ...project, roles: { ...project.roles, uC2: 'contributor' }, memberInfo: { ...project.memberInfo, uC2: { name: C2.name, email: C2.email } } };
t('older project: when she next opens ALSO, a new Contributor gets view access to her submissions by itself', (await cl.pd.syncSubmissionSharing()) === 1 && subPerm(C2.email)?.role === 'reader');
t('running it again shares nothing twice', (await cl.pd.syncSubmissionSharing()) === 0);
store.config.review = keepReview;

// ---- a Contributor submits from her laptop: straight into the Owner's 01 UNREVIEWED (owner's decision, 22:06) ----
const c = session(C); await c.pd.load();
t('once the Owner\'s or an Admin\'s app has shared the review folder, she is "review ready"', c.pd.reviewReady());
const cg = await c.pd.uploadForRegister(drawing);
const cfile = cg && world.files.get(cg.file.id);
t('the drawing goes into the Owner\'s 01 UNREVIEWED', cfile && cfile.parents[0] === RV.unreviewedId);
t('it keeps the name it was submitted with until it is stamped', cfile.name === 'Column detail.dwg');
t('no submissions folder of her own is made for it', [...world.files.values()].filter(f => /SUBMISSIONS/.test(f.name || '') && f.owners[0].emailAddress === C.email).length === 1);
t('the bytes kept for review are the device file', new Uint8Array(cg.bytes)[0] === 4);
const cg2 = await c.pd.uploadForRegister({ ...drawing, name: 'Beam detail.dwg' });
t('her next submission goes to the same 01 UNREVIEWED', world.files.get(cg2.file.id).parents[0] === RV.unreviewedId);
// Owner's rule: Owner, Admins and Contributors all see submissions, and nobody's app (not even hers) has to be open
const pendNew = h.pd.pendingAll().filter(x => x.uid === 'uC2');
t('the new Contributor is a waiting change for the review folder too', pendNew.some(x => x.target === 'reviewAccess' && x.role === 'reader') && pendNew.some(x => x.target === 'uploadAccess' && x.role === 'writer'));
await h.pd.applyPending({ interactive: true });
const c2 = session(C2, { connected: true }); await c2.pd.load();
const otherEntry = { id: 'D-C', driveFileId: cg.file.id, ownerUid: C.uid, title: 'Column detail', fileName: 'Column detail.dwg' };
const picks0 = world.calls.filter(x => x[0] === 'pick').length;
const seen2 = await c2.pd.getCopy(otherEntry);
t('another Contributor opens her submission from the Owner\'s folder, with no Google picker window', seen2 && seen2.file.id === cg.file.id && world.calls.filter(x => x[0] === 'pick').length === picks0);
const a0 = session(A, { connected: true }); await a0.pd.load();
t('the Admin opens it too, though her app is closed (Google gives the Admin the review folder\'s access)', !!(await a0.pd.getCopy(otherEntry)));
t('Members and Viewers have no access to 01 UNREVIEWED', !rperm(RV.folderId, E.email) && !rperm(RV.unreviewedId, E.email) && !rperm(RV.folderId, V.email));
// Drive connected with another Google account than the ALSO account: immediately detached on load and on connect (never reused!)
const wrong = world.account('somebody.else@gmail.com', { connected: true });
const pdWrong = createProjectDrive({ drive: wrong, data: createDriveData(store, A, () => project), getProject: () => project, getUser: () => A, getRole: () => 'admin' });
await pdWrong.load();
t('load() automatically detaches any stale Drive token belonging to a different account', !wrong.connected() && !pdWrong.accountMismatch());
// Even if Google returns a different account during a fresh connect, ALSO immediately disconnects it and refuses
t('connecting with a mismatched Google account immediately disconnects it and refuses with wrong-google-account',
  await rejects(pdWrong.getCopy(otherEntry), 'wrong-google-account') &&
  !wrong.connected() &&
  /signed-in ALSO account/.test(projectDriveErrorText({ code: 'wrong-google-account' })));
t('it never shares or changes anything with the other account', (await pdWrong.syncSubmissionSharing()) === 0);

// ---- an Admin submits too: into the Owner's 01 UNREVIEWED ----
await a.pd.load();
const local = { name: 'Site photo.jpg', type: 'image/jpeg', size: 4, arrayBuffer: async () => new Uint8Array([9, 8, 7, 6]).buffer };
got = await a.pd.uploadForRegister(local);
t('an Admin\'s upload goes into the Owner\'s 01 UNREVIEWED', got && world.files.get(got.file.id).parents[0] === RV.unreviewedId && world.files.get(got.file.id).name === 'Site photo.jpg');

// ---- ISO 19650 status codes in the file name (UK National Annex): S3 -> S4-<initials> -> A1 ----
t('initials come from the person\'s name (Hendra Nugroho = HN)', initialsOf('Hendra Nugroho') === 'HN' && initialsOf('Elfaza Athika') === 'EA' && initialsOf('', 'ari@gmail.com') === 'AR');
t('a code replaces an earlier one, the original name stays', codeName('S4', 'S3_Foundation Details.pdf', 'HN') === 'S4-HN_Foundation Details.pdf' && codeName('A1', 'S4-HN_Foundation Details.pdf') === 'A1_Foundation Details.pdf' && baseName('S3_x.pdf') === 'x.pdf');
t('the approved copy is a PDF', pdfName('Column detail.dwg') === 'Column detail.pdf' && codeName('A1', pdfName('S4-AA_Site photo.jpg')) === 'A1_Site photo.pdf');
// ---- the Admin's Reviewed stamp: the file moves to the Owner's 02 REVIEWED as S4-<initials> ----
const shared = { id: 'D-1', title: 'Column detail', fileName: 'Column detail.dwg', driveFileId: cg.file.id, driveParentId: RV.unreviewedId, ownerUid: C.uid, status: 'shared' };
t('the Owner cannot do the Admin\'s review', await rejects(h.pd.review(shared), 'not-admin'));
t('a Contributor cannot review', await rejects(c.pd.review(shared), 'not-admin'));
const rv = await a.pd.review(shared);
t('the Reviewed stamp moves the file from 01 UNREVIEWED into 02 REVIEWED', rv && rv.moved && world.files.get(cg.file.id).parents[0] === RV.reviewedId);
t('and renames it S4-<the Admin\'s initials>_<name> (Ari Admin = AA)', world.files.get(cg.file.id).name === 'S4-AA_Column detail.dwg' && rv.file.id === cg.file.id);
t('it is still the submitter\'s file (nothing copied)', world.files.get(cg.file.id).owners[0].emailAddress === C.email && [...world.files.values()].filter(f => /Column detail/.test(f.name || '')).length === 1);
// If Google refuses to move another person's file, a copy with the S4 name goes to 02 REVIEWED instead
world.onlyOwnerMoves = true;
const beam = { id: 'D-2', title: 'Beam detail', fileName: 'Beam detail.dwg', driveFileId: cg2.file.id, driveParentId: RV.unreviewedId, ownerUid: C.uid, status: 'shared' };
const rv2 = await a.pd.review(beam);
world.onlyOwnerMoves = false;
t('when Google refuses the move, ALSO puts an S4 copy in 02 REVIEWED and the submission stays', rv2 && !rv2.moved && world.files.get(rv2.file.id).parents[0] === RV.reviewedId && world.files.get(rv2.file.id).name === 'S4-AA_Beam detail.dwg' && world.files.get(cg2.file.id).parents[0] === RV.unreviewedId);
// An older submission in a submitter's own 02 SHARED goes to the same 02 REVIEWED
const oldEntry = { id: 'D-0', title: 'Old detail', fileName: 'Old detail.dwg', driveFileId: lg.file.id, driveParentId: sub.sharedId, ownerUid: C.uid, status: 'shared' };
const rv0 = await a.pd.review(oldEntry);
t('an older submission (in the submitter\'s own Drive) also goes to the Owner\'s 02 REVIEWED', rv0 && world.files.get(rv0.file.id).parents[0] === RV.reviewedId && world.files.get(rv0.file.id).name === 'S4-AA_Old detail.dwg');
t('no 02 REVIEWED is made inside the project folder (Members would see it)', ![...world.files.values()].some(f => f.tag === 'reviewed'));

// ---- the Owner's Approved stamp: A1 in the Owner's project folder (or home working folder), Lifecycle Record in sibling - ARCHIVE ----
const entry = { id: 'D-1', title: 'Column detail', fileName: 'Column detail.dwg', driveFileId: cg.file.id, driveParentId: RV.unreviewedId, ownerUid: C.uid, status: 'reviewed', reviewedFileId: cg.file.id };
t('an Admin cannot approve', await rejects(a.pd.approve(entry)));
t('a Contributor cannot approve', await rejects(c.pd.approve(entry)));
const ap = await h.pd.approve(entry);
const official = ap && world.files.get(ap.copy.id);
t('a file without a home working folder is copied into the project root as A1_<name>', official && official.parents[0] === folderId && official.name === 'A1_Column detail.dwg');
t('the Owner owns the official copy (the Owner\'s storage, not the submitter\'s)', official.owners[0].emailAddress === H.email && world.files.get(cg.file.id).owners[0].emailAddress === C.email);
t('the copy is the same file, and the approval reports where it came from', official.bytes[0] === 4 && ap.from === 'reviewed');
const stampedPdf = new Blob([new Uint8Array([37, 80, 68, 70])], { type: 'application/pdf' });
const recordPdf = new Blob([new Uint8Array([37, 80, 68, 70, 45])], { type: 'application/pdf' });
t('the record file is named after the approved copy', recordName('S4-AA_Site photo.jpg') === 'A1_Site photo - Lifecycle Record.pdf');
const photoEntry = { ...entry, id: 'D-5', fileName: 'Site photo.jpg', driveFileId: got.file.id, reviewedFileId: '' };
const ap2 = await h.pd.approve(photoEntry, { pdf: stampedPdf, recordPdf });
const official2 = ap2 && world.files.get(ap2.copy.id), rec2 = ap2 && ap2.record && world.files.get(ap2.record.id);
t('with the Approved stamp the stamped PDF is uploaded as A1_<name>.pdf in the project folder', official2 && official2.parents[0] === folderId && official2.name === 'A1_Site photo.pdf' && official2.bytes[0] === 37 && official2.owners[0].emailAddress === H.email);
t('the Document Lifecycle Record goes to the sibling - ARCHIVE folder, owned by the Owner', rec2 && rec2.parents[0] === archiveId && rec2.name === 'A1_Site photo - Lifecycle Record.pdf' && rec2.bytes.length === 5 && rec2.owners[0].emailAddress === H.email);
await h.pd.archiveCopy({ ...photoEntry, publishedFileId: ap2.copy.id });
t('when the revision is superseded, its official copy moves to the sibling - ARCHIVE folder (where its record already lives)', world.files.get(ap2.copy.id).parents[0] === archiveId && world.files.get(ap2.record.id).parents[0] === archiveId);
const published = { ...entry, status: 'published', publishedFileId: ap.copy.id };

// ---- per-sheet review (owner's plan, 2026-12-25): revision codes in the names, B1, reopen, SUPERSEDED on the archived copy ----
{
  const fid = world.addFile({ name: 'Denah Pondasi_P02.pdf', parents: [RV.unreviewedId], ownerEmail: C.email, byApp: true, bytes: new Uint8Array([37, 80, 68, 70, 1]) });
  const e2 = { id: 'D-9', title: 'Denah Pondasi', fileName: 'Denah Pondasi_P02.pdf', driveFileId: fid, driveParentId: RV.unreviewedId, ownerUid: C.uid, status: 'shared', revCode: 'P02', pNo: 2, cNo: 0 };
  const r9 = await a.pd.review(e2, { rev: 'P02' });
  t('Admin closes review: S4-<initials>_<name>_P02 in 02 REVIEWED', r9 && world.files.get(fid).name === 'S4-AA_Denah Pondasi_P02.pdf' && world.files.get(fid).parents[0] === RV.reviewedId);
  t('only an Admin reopens a closed review', await rejects(h.pd.reopen({ ...e2, reviewedFileId: fid }), 'not-admin'));
  await a.pd.reopen({ ...e2, reviewedFileId: fid });
  t('Admin reopens: the file goes back to 01 UNREVIEWED with its submitted name', world.files.get(fid).name === 'Denah Pondasi_P02.pdf' && world.files.get(fid).parents[0] === RV.unreviewedId);
  world.onlyOwnerMoves = true;
  const r9b = await a.pd.review(e2, { rev: 'P02' });
  world.onlyOwnerMoves = false;
  await a.pd.reopen({ ...e2, reviewedFileId: r9b.file.id });
  t('a copy ALSO made in place of a move goes to the trash on reopen; the submission stays', world.files.get(r9b.file.id).trashed && !world.files.get(fid).trashed && world.files.get(fid).parents[0] === RV.unreviewedId);
  const pdf = new Blob([new Uint8Array([37, 80, 68, 70, 2])], { type: 'application/pdf' }), rec = new Blob([new Uint8Array([37, 80, 68, 70, 3])], { type: 'application/pdf' });
  const b1 = await h.pd.approve(e2, { pdf, recordPdf: rec, prefix: 'B1', rev: 'P02' });
  t('partial sign-off: B1_<name>_P02.pdf in project folder and its Lifecycle Record in sibling - ARCHIVE', world.files.get(b1.copy.id).name === 'B1_Denah Pondasi_P02.pdf' && world.files.get(b1.copy.id).parents[0] === folderId && world.files.get(b1.record.id).name === 'B1_Denah Pondasi_P02 - Lifecycle Record.pdf' && world.files.get(b1.record.id).parents[0] === archiveId);
  const a1 = await h.pd.approve({ ...e2, fileName: 'S4-AA_Denah Pondasi_P03.pdf' }, { pdf, recordPdf: rec, prefix: 'A1', rev: 'C01' });
  t('approval: A1_<name>_C01.pdf and A1_<name>_C01 - Lifecycle Record.pdf', world.files.get(a1.copy.id).name === 'A1_Denah Pondasi_C01.pdf' && world.files.get(a1.record.id).name === 'A1_Denah Pondasi_C01 - Lifecycle Record.pdf');
  let seen = null;
  await h.pd.archiveCopy({ ...e2, status: 'partial', publishedFileId: b1.copy.id }, { stamp: async bytes => { seen = new Uint8Array(bytes); return new Uint8Array([37, 80, 68, 70, 9, 9]) } });
  t('the superseded B1 goes to sibling - ARCHIVE with its record', world.files.get(b1.copy.id).parents[0] === archiveId && world.files.get(b1.record.id).parents[0] === archiveId);
  t('the archived copy is stamped SUPERSEDED in place (same file, new content)', seen && seen[4] === 2 && world.files.get(b1.copy.id).bytes.length === 6 && world.calls.some(x => x[0] === 'updateContent' && x[1] === b1.copy.id));
  await h.pd.archiveCopy({ ...e2, status: 'published', revCode: 'C01', publishedFileId: a1.copy.id }, { stamp: async () => { throw new Error('broken PDF') } });
  t('a copy that can\'t be stamped is still archived', world.files.get(a1.copy.id).parents[0] === archiveId);
}

// ---- a Member opens documents ----
e.drive.expire();
t('a Member cannot open a submission that is not published yet', await rejects(e.pd.getCopy(entry), 'not-published'));
const picksBefore = world.calls.filter(x => x[0] === 'pick').length;
got = await e.pd.getCopy(published);
t('a published document opens from the Owner\'s folder (Drive connects for her), with no Google picker window', world.calls.some(x => x[0] === 'connect' && x[1] === E.email) && world.calls.filter(x => x[0] === 'pick').length === picksBefore && got && new Uint8Array(got.bytes)[0] === 4);
// A file ALSO can't see yet (added through Google Drive itself): Google's window comes up for just that file
const outsideApp = world.addFile({ name: 'Added in Drive.pdf', parents: [folderId], ownerEmail: H.email, byApp: false });
e.drive.next.pick = [outsideApp];
got = await e.pd.getCopy({ ...published, publishedFileId: outsideApp });
const memberPick = world.calls.filter(x => x[0] === 'pick').slice(-1)[0][1];
t('only a file ALSO cannot see yet asks Google\'s window, for just that file', JSON.stringify(memberPick.fileIds) === JSON.stringify([outsideApp]) && !!got);
a.drive.next.pick = [cg.file.id];
t('an Admin can open the submission to review it', !!(await a.pd.getCopy(entry)));

// ---- a newer revision is approved: the older published copy moves to sibling - ARCHIVE ----
await h.pd.archiveCopy(published);
t('the superseded published copy moves to sibling - ARCHIVE', world.files.get(ap.copy.id).parents[0] === archiveId);
world.files.get(ap.copy.id).parents = [folderId];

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
  const unrev = st4.config.review && st4.config.review.unreviewedId;
  t('a project made before this update gets its review folder on the Owner\'s first connect (nothing to set up)', unrev && /^\d{6} ALSO - Project Beta - REVIEW$/.test(w4.files.get(st4.config.review.folderId).name) && w4.files.get(unrev).name === '01 UNREVIEWED');
  t('submitting a file from the own submissions folder moves it into the Owner\'s 01 UNREVIEWED, name unchanged', unrev && w4.files.get(inWip).parents[0] === unrev && used.file.parents.includes(unrev) && w4.files.get(inWip).name === 'Draft section.pdf' && new Uint8Array(used.bytes).length === 3);
  const used2 = await p4.useFile(inShared);
  t('so does a file from 02 SHARED', w4.files.get(inShared).parents[0] === unrev && used2.file.id === inShared);
  t('a file outside the submissions folders is refused', await rejects(p4.useFile(w4.addFile({ name: 'Elsewhere.pdf', parents: [elsewhere], ownerEmail: H.email, byApp: true })), 'outside-folder'));
}

// ---- working folders blueprint, folder signature on personal/shared register, and superseding rejected submissions ----
{
  const w5 = createDriveWorld(), st5 = {};
  const pj5 = {
    id: 'P5', name: 'RSUD Merangin', ownerUid: H.uid,
    roles: { uH: 'owner', uA: 'admin', uC: 'contributor', uE: 'member' },
    memberInfo: { uH: { name: H.name, email: H.email }, uA: { name: A.name, email: A.email }, uC: { name: 'Citra', email: 'citra@gmail.com' }, uE: { name: E.name, email: E.email } },
    folderBlueprint: [
      { path: '04. Gambar DED/Struktur', code: 'DED-STR' },
      { path: '04. Gambar DED/Arsitektur', code: 'DED-ARS' }
    ]
  };
  const mk5 = (me) => {
    const drive = w5.account(me.email, { connected: true });
    const data = createDriveData(st5, me, () => pj5);
    return { drive, pd: createProjectDrive({ drive, data, getProject: () => pj5, getUser: () => me, getRole: () => pj5.roles[me.uid] || '' }) };
  };
  const o5 = mk5(H); await o5.pd.load();
  await o5.pd.setupFolder();
  const wfs = o5.pd.workingFolders();
  const strEntry = Object.entries(wfs).find(([, v]) => v.code === 'DED-STR');
  const arsEntry = Object.entries(wfs).find(([, v]) => v.code === 'DED-ARS');
  t('setupFolder auto-provisions project.folderBlueprint nested working folders in Owner Drive',
    o5.pd.hasWorkingFolders() && !!strEntry && !!arsEntry &&
    w5.files.get(strEntry[0])?.name === 'Struktur' &&
    w5.files.get(w5.files.get(strEntry[0]).parents[0])?.name === '04. Gambar DED' &&
    w5.files.get(arsEntry[0]).parents[0] === w5.files.get(strEntry[0]).parents[0]);

  const a5 = mk5(A); await a5.pd.load();
  await a5.pd.prepareWorkingFolders([
    { path: '04. Gambar DED/Struktur', code: 'DED-STR' },
    { path: '05. RAB & Spektek', code: 'RAB' }
  ]);
  const dedFolders = [...w5.files.values()].filter(f => f.name === '04. Gambar DED');
  t('Admin prepareWorkingFolders reuses existing nested folders without creating duplicates and adds new ones',
    dedFolders.length === 1 && Object.values(st5.config.workingFolders).some(v => v.code === 'RAB'));

  const c5 = mk5({ uid: 'uC', name: 'Citra', email: 'citra@gmail.com' }); await c5.pd.load();
  t('Contributor cannot prepareWorkingFolders (Owner/Admin only)', await rejects(c5.pd.prepareWorkingFolders([{ path: 'X', code: 'XX' }]), 'not-manager'));

  const sharedSrc = w5.addFile({ name: 'Denah Balok.pdf', parents: [strEntry[0]], ownerEmail: H.email, byApp: true, bytes: new Uint8Array([37, 80, 68, 70, 5]) });
  const regShared = await c5.pd.registerProjectFile(sharedSrc, { rev: 'P01', code: 'DED-STR' });
  t('registerProjectFile applies folder signature and revision code in 01 UNREVIEWED',
    regShared && regShared.file.name === 'DED-STR_Denah Balok_P01.pdf' && w5.files.get(regShared.file.id).parents[0] === st5.config.review.unreviewedId);

  const personalSrc5 = w5.addFile({ name: 'Pondasi.pdf', parents: ['root_citra@gmail.com'], ownerEmail: 'citra@gmail.com', bytes: new Uint8Array([37, 80, 68, 70, 6]) });
  c5.drive.next.pick = [personalSrc5];
  const regPersonal = await c5.pd.pickPersonalDriveFileForRegister({ rev: 'P01', code: 'DED-STR' });
  t('pickPersonalDriveFileForRegister applies folder signature and revision code in 01 UNREVIEWED',
    regPersonal && regPersonal.file.name === 'DED-STR_Pondasi_P01.pdf' && w5.files.get(regPersonal.file.id).parents[0] === st5.config.review.unreviewedId);

  let stampedBytes = null;
  const movedSup = await c5.pd.supersedeSubmission({ id: 'D-REJ', driveFileId: regPersonal.file.id, status: 'returned' }, {
    stamp: async b => { stampedBytes = new Uint8Array(b); return new Uint8Array([37, 80, 68, 70, 99, 99]); }
  });
  t('supersedeSubmission stamps rejected PDF in place and moves it from 01 UNREVIEWED to 04 ARCHIVE',
    movedSup === true && stampedBytes && stampedBytes[4] === 6 &&
    w5.files.get(regPersonal.file.id).bytes.length === 6 &&
    w5.files.get(regPersonal.file.id).parents[0] === st5.config.stages.archive);

  // Finalized A1 publishes directly into its home working folder (sourceFolderId), with Lifecycle Record in 04 ARCHIVE.
  const a1Pdf5 = new Blob([new Uint8Array([37, 80, 68, 70, 1, 2])], { type: 'application/pdf' });
  const a1Rec5 = new Blob([new Uint8Array([37, 80, 68, 70, 3, 4])], { type: 'application/pdf' });
  const homeEntry5 = { id: 'D-HOME', title: 'Denah Balok', fileName: 'DED-STR_Denah Balok_P01.pdf', driveFileId: regShared.file.id, status: 'reviewed', sourceFolderId: strEntry[0], sourceFolderPath: '04. Gambar DED/Struktur', folderCode: 'DED-STR' };
  const apHome = await o5.pd.approve(homeEntry5, { pdf: a1Pdf5, recordPdf: a1Rec5, prefix: 'A1', rev: 'C01' });
  t('A1 approval publishes directly into its home working folder (sourceFolderId) and puts Lifecycle Record in 04 ARCHIVE',
    apHome && apHome.toHomeFolder === true &&
    w5.files.get(apHome.copy.id).parents[0] === strEntry[0] &&
    w5.files.get(apHome.copy.id).name === 'A1_DED-STR_Denah Balok_C01.pdf' &&
    w5.files.get(apHome.record.id).parents[0] === st5.config.stages.archive);
  const healthHome = await o5.pd.checkFiles([{ ...homeEntry5, publishedFileId: apHome.copy.id }]);
  t('Folder health recognizes an A1 file stored in its home working folder as OK (not moved)', healthHome[0]?.status === 'ok');
  // Safe fallback to project root if the home working folder was trashed in Drive (no 03 PUBLISHED created for new projects)
  w5.files.get(arsEntry[0]).trashed = true;
  const apFallback = await o5.pd.approve({ ...homeEntry5, sourceFolderId: arsEntry[0] }, { pdf: a1Pdf5, recordPdf: a1Rec5, prefix: 'A1', rev: 'C01' });
  t('A1 approval falls back safely to project root if the home working folder was trashed',
    apFallback && apFallback.toHomeFolder === false &&
    w5.files.get(apFallback.copy.id).parents[0] === st5.config.folderId);

  // ---- Interactive CDE File Explorer operations (Owner & Admin only, system folders protected, safe delete) ----
  const geo = await a5.pd.createWorkingFolder('Geoteknik', { parentId: strEntry[0], code: 'DED-GEO' });
  t('Admin creates a nested CDE working folder inside Struktur with full path & code',
    geo && geo.code === 'DED-GEO' && geo.path === '04. Gambar DED/Struktur/Geoteknik' &&
    st5.config.workingFolders[geo.id]?.code === 'DED-GEO' &&
    w5.files.get(geo.id)?.parents[0] === strEntry[0]);
  t('Contributor cannot create, rename, move, or delete CDE working folders',
    await rejects(c5.pd.createWorkingFolder('Bad'), 'not-manager') &&
    await rejects(c5.pd.renameWorkingFolder(geo.id, { name: 'X' }), 'not-manager') &&
    await rejects(c5.pd.deleteWorkingFolder(geo.id), 'not-manager'));
  t('Sibling Document Archive folder cannot be renamed, moved, deleted, or created inside',
    await rejects(o5.pd.renameWorkingFolder(st5.config.stages.archive, { name: 'Hack' }), 'system-folder') &&
    await rejects(o5.pd.deleteWorkingFolder(st5.config.stages.archive), 'system-folder') &&
    await rejects(o5.pd.createWorkingFolder('Sub', { parentId: st5.config.stages.archive }), 'system-folder'));

  // Rename cascades child paths while keeping immutable folder IDs
  const ren = await o5.pd.renameWorkingFolder(strEntry[0], { name: 'Struktur Utama', code: 'DED-STR2' });
  t('renameWorkingFolder renames in Drive, updates code, and cascades child folder paths',
    ren && w5.files.get(strEntry[0]).name === 'Struktur Utama' &&
    st5.config.workingFolders[strEntry[0]].code === 'DED-STR2' &&
    st5.config.workingFolders[geo.id].path === '04. Gambar DED/Struktur Utama/Geoteknik');

  // Cycle protection on moveWorkingFolder
  t('moveWorkingFolder rejects moving a folder into itself or its own descendant',
    await rejects(o5.pd.moveWorkingFolder(strEntry[0], strEntry[0]), 'bad-folder-move') &&
    await rejects(o5.pd.moveWorkingFolder(strEntry[0], geo.id), 'bad-folder-move'));
  const rabEntry = Object.entries(st5.config.workingFolders).find(([, v]) => v.code === 'RAB');
  await o5.pd.moveWorkingFolder(geo.id, rabEntry[0]);
  t('moveWorkingFolder moves folder in Drive and updates its workingFolders path',
    w5.files.get(geo.id).parents[0] === rabEntry[0] &&
    st5.config.workingFolders[geo.id].path === '05. RAB & Spektek/Geoteknik');

  // Safe delete blocks non-empty or document-bound folders, succeeds on empty unbound folder
  t('deleteWorkingFolder refuses deleting a folder with bound registered documents',
    await rejects(o5.pd.deleteWorkingFolder(geo.id, { registeredDocs: [{ id: 'D-BIND', sourceFolderId: geo.id }] }), 'folder-not-empty'));
  const strayFile = w5.addFile({ name: 'Accidental.pdf', parents: [geo.id], ownerEmail: H.email, byApp: true, bytes: new Uint8Array([1, 2, 3]) });
  t('deleteWorkingFolder refuses deleting a folder that still contains files',
    await rejects(o5.pd.deleteWorkingFolder(geo.id), 'folder-not-empty'));

  // Untracked Drive folder adoption + unregistered file move/trash
  const copiedExt = await o5.drive.createFolder('Copied From Local', st5.config.folderId);
  const adopted = await o5.pd.adoptWorkingFolder(copiedExt.id, { code: 'EXT' });
  t('adoptWorkingFolder registers an untracked Drive folder into workingFolders with a code',
    adopted && st5.config.workingFolders[copiedExt.id]?.code === 'EXT' && st5.config.workingFolders[copiedExt.id]?.path === 'Copied From Local');
  await o5.pd.moveProjectFile(strayFile, copiedExt.id);
  t('moveProjectFile moves an unregistered file to another working folder',
    w5.files.get(strayFile).parents[0] === copiedExt.id);
  t('trashUnregisteredFile refuses trashing a file referenced by a Document Register entry',
    await rejects(o5.pd.trashUnregisteredFile(apHome.copy.id, { registeredDocs: [{ id: 'D-HOME', publishedFileId: apHome.copy.id }] }), 'file-registered'));
  await o5.pd.trashUnregisteredFile(strayFile, { registeredDocs: [{ id: 'D-HOME', publishedFileId: apHome.copy.id }] });
  t('trashUnregisteredFile moves an accidental unregistered file to Google Drive Trash',
    w5.files.get(strayFile).trashed === true);
  await o5.pd.deleteWorkingFolder(geo.id);
  t('deleteWorkingFolder moves an empty unbound folder to Drive Trash and removes it from workingFolders',
    w5.files.get(geo.id).trashed === true && !st5.config.workingFolders[geo.id]);

  // ---- Batch Document Registration from My Google Drive (multi-select Google Picker) ----
  const b1 = w5.addFile({ name: 'Beam Schedule.pdf', parents: ['root'], ownerEmail: 'c@gmail.com', byApp: false, bytes: new Uint8Array([10, 20, 30]) });
  const b2 = w5.addFile({ name: 'Slab Detail.pdf', parents: ['root'], ownerEmail: 'c@gmail.com', byApp: false, bytes: new Uint8Array([40, 50, 60]) });
  const bNative = w5.addFile({ name: 'Meeting Notes', parents: ['root'], ownerEmail: 'c@gmail.com', byApp: false, mimeType: 'application/vnd.google-apps.document', bytes: new Uint8Array([]) });
  c5.drive.next.pick = [b1, b2, bNative];
  const batchPicked = await c5.pd.pickPersonalDriveFilesForRegister({ rev: 'P01', code: 'DED-STR2' });
  const lastPickOpts = (c5.drive.calls.filter(c => c[0] === 'pick').pop() || [])[1] || {};
  t('pickPersonalDriveFilesForRegister opens Google Picker at My Drive root with multi-select enabled',
    lastPickOpts.folderId === 'root' && lastPickOpts.showNav === true && lastPickOpts.multi === true);
  t('pickPersonalDriveFilesForRegister copies valid files with folder signature + P01 into 01 UNREVIEWED and skips Google native Docs cleanly',
    Array.isArray(batchPicked) && batchPicked.length === 3 &&
    batchPicked[0].ok === true && batchPicked[0].file.name === 'DED-STR2_Beam Schedule_P01.pdf' &&
    batchPicked[0].file.parents[0] === st5.config.review.unreviewedId &&
    batchPicked[1].ok === true && batchPicked[1].file.name === 'DED-STR2_Slab Detail_P01.pdf' &&
    batchPicked[2].ok === false && batchPicked[2].code === 'google-native');

  // ---- Batch Import of Externally Copied Drive Folders + One-Click Subfolder Structure Clone ----
  const lapDir = await o5.pd.createWorkingFolder('03. Laporan', { parentId: st5.config.folderId, code: 'LAP' });
  const lapA = await o5.pd.createWorkingFolder('A. GEDUNG SD', { parentId: lapDir.id, code: 'LAP-A' });
  const lapB = await o5.pd.createWorkingFolder('B. ASRAMA', { parentId: lapDir.id, code: 'LAP-B' });
  const lapASub = await o5.pd.createWorkingFolder('Perhitungan', { parentId: lapA.id, code: 'LAP-A-PER' });
  const dedRootId = w5.files.get(strEntry[0]).parents[0];
  // Simulate folders copied via Windows Explorer / Google Drive directly into 04. Gambar DED (byApp: false -> hidden until picked!)
  const extCopy1 = w5.addFile({ name: 'C. MASJID', mimeType: 'application/vnd.google-apps.folder', parents: [dedRootId], ownerEmail: H.email, byApp: false });
  const extCopy2 = w5.addFile({ name: 'D. KLINIK', mimeType: 'application/vnd.google-apps.folder', parents: [dedRootId], ownerEmail: H.email, byApp: false });
  const outsideDir = w5.addFile({ name: 'Personal Tax', mimeType: 'application/vnd.google-apps.folder', parents: ['root_' + H.email], ownerEmail: H.email, byApp: false });
  o5.drive.next.pick = [extCopy1, extCopy2, outsideDir];
  const imp = await o5.pd.importDriveFolders({ parentId: dedRootId });
  t('importDriveFolders batch-registers externally copied Drive folders inside the project and skips folders outside it',
    imp.imported.length === 2 && imp.skippedOutside.length === 1 &&
    st5.config.workingFolders[extCopy1]?.path === '04. Gambar DED/C. MASJID' &&
    st5.config.workingFolders[extCopy2]?.path === '04. Gambar DED/D. KLINIK' &&
    !st5.config.workingFolders[outsideDir]);

  // One-click subfolder structure copy from 03. Laporan into 04. Gambar DED
  const cloned = await o5.pd.copyWorkingFolderStructure(lapDir.id, dedRootId);
  t('copyWorkingFolderStructure clones all nested subfolders into destination and registers every folder in workingFolders',
    cloned.createdCount === 3 && cloned.reusedCount === 0 &&
    Object.values(st5.config.workingFolders).some(v => v.path === '04. Gambar DED/A. GEDUNG SD') &&
    Object.values(st5.config.workingFolders).some(v => v.path === '04. Gambar DED/A. GEDUNG SD/Perhitungan') &&
    Object.values(st5.config.workingFolders).some(v => v.path === '04. Gambar DED/B. ASRAMA'));
  const clonedAgain = await o5.pd.copyWorkingFolderStructure(lapDir.id, dedRootId);
  t('copyWorkingFolderStructure reuses existing subfolders without creating duplicates',
    clonedAgain.createdCount === 0 && clonedAgain.reusedCount === 3);
  t('copyWorkingFolderStructure rejects copying a folder into itself or its own descendant',
    await rejects(o5.pd.copyWorkingFolderStructure(lapDir.id, lapDir.id), 'bad-folder-move') &&
    await rejects(o5.pd.copyWorkingFolderStructure(lapDir.id, lapASub.id), 'bad-folder-move'));

  // ---- Owner-only Project Archiving: TRUE .zip packing into ARCHIVED PROJECTS, original folders cleaned, ZIP Unarchive & Permanent Trash ----
  w5.addFile({ name: 'A1_PileCap_C01.pdf', parents: [dedRootId], ownerEmail: H.email, byApp: true, bytes: new TextEncoder().encode('PDF-PILE-CAP-BYTES') });
  const packed = await packProjectArchiveInDrive({
    drive: o5.drive, config: st5.config, project: pj5, ownerEmail: H.email,
    reason: 'completed', note: 'Final BA handed over', docs: [{ id: 'D-1', title: 'Pile Cap', status: 'published', folderCode: 'DED-STR2', revCode: 'C01' }]
  });
  const zipFileMeta = w5.files.get(packed.zipFileId);
  t('packProjectArchiveInDrive packs the whole project into a single .zip inside ARCHIVED PROJECTS, revokes team Drive access, and cleans up original loose folders',
    packed.packed === true && packed.alreadyPacked === false && !!packed.zipFileId && packed.fileCount >= 1 &&
    zipFileMeta && zipFileMeta.parents[0] === packed.archivedRootId && /\.zip$/i.test(zipFileMeta.name) && zipFileMeta.name.startsWith('[ARCHIVED] ') &&
    zipFileMeta.bytes && zipFileMeta.bytes[0] === 0x50 && zipFileMeta.bytes[1] === 0x4b &&
    w5.files.get(st5.config.folderId).trashed === true &&
    w5.files.get(st5.config.review.folderId).trashed === true &&
    w5.files.get(st5.config.stages.archive).trashed === true &&
    (w5.perms.get(st5.config.folderId) || []).every(p => p.role === 'owner'));
  const cfgWithZip = { ...st5.config, archiveZipId: packed.zipFileId, archiveZipName: packed.zipFileName };
  const packedAgain = await packProjectArchiveInDrive({
    drive: o5.drive, config: cfgWithZip, project: pj5, ownerEmail: H.email,
    reason: 'completed', note: 'Final BA handed over', docs: []
  });
  t('re-syncing an already-zipped archived project is idempotent (keeps existing .zip in ARCHIVED PROJECTS without duplicating)',
    packedAgain.packed === true && packedAgain.alreadyPacked === true && packedAgain.zipFileId === packed.zipFileId);

  const unpacked = await unpackProjectArchiveInDrive({
    drive: o5.drive, config: cfgWithZip, project: pj5,
    restorePeople: [{ email: A.email, role: 'admin' }, { email: 'c@gmail.com', role: 'contributor' }]
  });
  t('unpackProjectArchiveInDrive extracts the .zip back into fresh folders in ALSO PROJECT ASSISTANT, restores files & team roles, and trashes the old .zip',
    unpacked.unpacked === true && !!unpacked.restoredConfig && unpacked.restoredFiles >= 1 && unpacked.restoredCount === 2 &&
    w5.files.get(unpacked.restoredConfig.folderId).parents[0] === unpacked.projectsRootId &&
    w5.files.get(unpacked.restoredConfig.stages.archive).parents[0] === unpacked.projectsRootId &&
    !w5.files.get(unpacked.restoredConfig.folderId).name.startsWith('[ARCHIVED]') &&
    w5.files.get(packed.zipFileId).trashed === true &&
    (w5.perms.get(unpacked.restoredConfig.folderId) || []).some(p => p.emailAddress === A.email && p.role === 'writer') &&
    (w5.perms.get(unpacked.restoredConfig.stages.archive) || []).some(p => p.emailAddress === 'c@gmail.com' && p.role === 'writer'));

  // Re-pack into a fresh zip and verify trashProjectInDrive permanently trashes the .zip in ARCHIVED PROJECTS
  const packed2 = await packProjectArchiveInDrive({
    drive: o5.drive, config: unpacked.restoredConfig, project: pj5, ownerEmail: H.email, reason: 'completed'
  });
  const trashed = await trashProjectInDrive({ drive: o5.drive, config: { ...unpacked.restoredConfig, archiveZipId: packed2.zipFileId } });
  t('trashProjectInDrive permanently moves the archived .zip in ARCHIVED PROJECTS into Google Drive Trash',
    trashed.trashedMain && trashed.trashedZip && w5.files.get(packed2.zipFileId).trashed === true);
}

// ---- Safe Automatic Migration (tidyFolders) for Legacy Projects with in-project 03 PUBLISHED & 04 ARCHIVE ----
{
  const w6 = createDriveWorld(), st6 = {};
  const pj6 = { id: 'P6', name: 'SR MERANGIN', createdAt: '2026-12-26T00:00:00Z', ownerUid: H.uid, roles: { uH: 'owner' }, memberInfo: { uH: { name: H.name, email: H.email } } };
  const d6 = w6.account(H.email, { connected: true });
  const home = await d6.createFolder('ALSO', '', 'home');
  const pa = await d6.createFolder('ALSO PROJECT ASSISTANT', home.id, 'project-assistant');
  const legacyRoot = await d6.createFolder('ALSO - SR MERANGIN', pa.id);
  const oldPub = await d6.createFolder('03 PUBLISHED', legacyRoot.id);
  const oldAr = await d6.createFolder('04 ARCHIVE', legacyRoot.id);
  const supDoc = w6.addFile({ name: 'Old Superseded.pdf', parents: [oldAr.id], ownerEmail: H.email, byApp: true, bytes: new Uint8Array([1, 2, 3]) });
  st6.config = { folderId: legacyRoot.id, folderLink: 'https://drive.google.com/drive/folders/' + legacyRoot.id, folderName: 'ALSO - SR MERANGIN', ownerUid: H.uid, ownerEmail: H.email, stages: { published: oldPub.id, archive: oldAr.id }, subfolders: { [oldPub.id]: '03 PUBLISHED', [oldAr.id]: '04 ARCHIVE' } };
  const p6 = createProjectDrive({ drive: d6, data: createDriveData(st6, H, () => pj6), getProject: () => pj6, getUser: () => H, getRole: () => 'owner' });
  await p6.load();
  const mig = await p6.tidyFolders();
  const newArId = st6.config.stages.archive;
  t('tidyFolders migrates legacy in-project 04 ARCHIVE out to sibling "- ARCHIVE", moves its files, and trashes empty old 04 ARCHIVE & empty 03 PUBLISHED',
    mig.migratedArchive === true && mig.removedEmptyPublished === true &&
    newArId !== oldAr.id && w6.files.get(newArId).name === '261226 ALSO - SR MERANGIN - ARCHIVE' &&
    w6.files.get(newArId).parents[0] === pa.id &&
    w6.files.get(supDoc).parents[0] === newArId &&
    w6.files.get(oldAr.id).trashed === true && w6.files.get(oldPub.id).trashed === true &&
    !st6.config.stages.published && !st6.config.subfolders[oldAr.id]);

  // Non-empty legacy 03 PUBLISHED must be preserved untouched so no legacy file is ever lost
  const st7 = {};
  const legacyRoot2 = await d6.createFolder('ALSO - Legacy Keep', pa.id);
  const oldPubNonEmpty = await d6.createFolder('03 PUBLISHED', legacyRoot2.id);
  w6.addFile({ name: 'Legacy A1.pdf', parents: [oldPubNonEmpty.id], ownerEmail: H.email, byApp: true, bytes: new Uint8Array([9, 9]) });
  st7.config = { folderId: legacyRoot2.id, folderLink: 'https://drive.google.com/drive/folders/' + legacyRoot2.id, folderName: 'ALSO - Legacy Keep', ownerUid: H.uid, ownerEmail: H.email, stages: { published: oldPubNonEmpty.id, archive: newArId }, subfolders: { [oldPubNonEmpty.id]: '03 PUBLISHED' } };
  const p7 = createProjectDrive({ drive: d6, data: createDriveData(st7, H, () => pj6), getProject: () => pj6, getUser: () => H, getRole: () => 'owner' });
  await p7.load();
  const mig2 = await p7.tidyFolders();
  t('tidyFolders preserves a non-empty legacy 03 PUBLISHED folder untouched so zero files are lost',
    mig2.removedEmptyPublished === false && !w6.files.get(oldPubNonEmpty.id).trashed && st7.config.stages.published === oldPubNonEmpty.id);

  // ---- Auto-rename parent Google Drive folders (main, - REVIEW, - ARCHIVE) when project name changes ----
  const w8 = createDriveWorld(), st8 = {};
  const pj8 = { id: 'P8', name: 'AJUAN RENOVASI SARPRAS - PTUN JAMB', createdAt: '2026-12-28T10:00:00Z', ownerUid: H.uid, roles: { uH: 'owner' }, memberInfo: { uH: { name: H.name, email: H.email } } };
  const d8 = w8.account(H.email, { connected: true });
  const p8 = createProjectDrive({ drive: d8, data: createDriveData(st8, H, () => pj8), getProject: () => pj8, getUser: () => H, getRole: () => 'owner' });
  await p8.setupFolder();
  const origPrefix = st8.config.folderName.slice(0, 6);
  pj8.name = 'AJUAN RENOVASI SARPRAS - PTUN JAMBI';
  const rn8 = await p8.syncProjectFolderNames();
  t('syncProjectFolderNames renames main, - REVIEW, and - ARCHIVE folders in Google Drive while preserving the YYMMDD prefix',
    rn8.renamed === true &&
    st8.config.folderName === `${origPrefix} ALSO - AJUAN RENOVASI SARPRAS - PTUN JAMBI` &&
    w8.files.get(st8.config.folderId).name === `${origPrefix} ALSO - AJUAN RENOVASI SARPRAS - PTUN JAMBI` &&
    w8.files.get(st8.config.review.folderId).name === `${origPrefix} ALSO - AJUAN RENOVASI SARPRAS - PTUN JAMBI - REVIEW` &&
    w8.files.get(st8.config.stages.archive).name === `${origPrefix} ALSO - AJUAN RENOVASI SARPRAS - PTUN JAMBI - ARCHIVE`);
  const rn8Again = await p8.syncProjectFolderNames();
  t('syncProjectFolderNames is a no-op when Google Drive folders already match the project name', rn8Again.renamed === false);
  // Rename again and verify tidyFolders() automatically catches and syncs it on next Drive connect
  pj8.name = 'PERENCANAAN SEKOLAH RAKYAT - SR MERANGIN';
  const tidyRn = await p8.tidyFolders();
  t('tidyFolders automatically syncs Drive parent folders whenever the project name was changed earlier',
    tidyRn.renamedProject === true &&
    w8.files.get(st8.config.folderId).name === `${origPrefix} ALSO - PERENCANAAN SEKOLAH RAKYAT - SR MERANGIN` &&
    w8.files.get(st8.config.review.folderId).name === `${origPrefix} ALSO - PERENCANAAN SEKOLAH RAKYAT - SR MERANGIN - REVIEW` &&
    w8.files.get(st8.config.stages.archive).name === `${origPrefix} ALSO - PERENCANAAN SEKOLAH RAKYAT - SR MERANGIN - ARCHIVE`);
}

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
