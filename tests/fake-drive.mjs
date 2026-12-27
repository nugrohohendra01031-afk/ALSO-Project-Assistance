// An in-memory Google Drive for tests: folders, files with parents, permissions, the trash, drive.file visibility
// (a person's ALSO sees only files it created, uploaded or that the person picked), and accounts without Google.
// Same interface as assets/js/also-drive.js.
let seq = 0;
const nid = p => (p + '_' + (++seq).toString(36).padStart(10, '0')).slice(0, 40);
export class FakeDriveError extends Error { constructor(code, message) { super(message || code); this.code = code } }

export function createDriveWorld({ noGoogle = [] } = {}) {
  const files = new Map(), perms = new Map(), calls = [];
  const world = {
    files, perms, calls, noGoogle: new Set(noGoogle), appCreatesVisible: true,
    addFile(f) { const id = f.id || nid('file'); files.set(id, { id, trashed: false, parents: [], mimeType: 'application/pdf', owners: [{ emailAddress: f.ownerEmail || 'someone@x.test' }], bytes: f.bytes || new Uint8Array([1, 2, 3]), ...f }); return id },
    account(email, { picker = true, connected = false, grant = true } = {}) {
      let token = connected ? { email } : null;
      const seen = new Set(), next = { pick: null };
      const need = () => { if (!token) throw new FakeDriveError('auth') };
      // drive.file: files this person's ALSO picked, or files ALSO itself created that this person can open in Drive.
      const canOpen = id => { for (let f = files.get(id), n = 0; f && n < 20; f = files.get(f.parents[0]), n++) if ((perms.get(f.id) || []).some(p => p.emailAddress === email)) return true; return false };
      const canEdit = id => { for (let f = files.get(id), n = 0; f && n < 20; f = files.get(f.parents[0]), n++) if (f.owners[0].emailAddress === email || (perms.get(f.id) || []).some(p => p.emailAddress === email && ['owner', 'writer'].includes(p.role))) return true; return false };
      const see = id => { const f = files.get(id); if (!f || !(seen.has(id) || (f.byApp && canOpen(id)))) throw new FakeDriveError('not-found'); return f };
      const api = {
        email, seen, next, calls,
        configured: () => true, pickerConfigured: () => picker, uploadTabOn: () => true,
        connected: () => !!token, connectedEmail: () => token ? email : '',
        async connect() { calls.push(['connect', email]); if (!grant) throw new FakeDriveError('popup-closed'); token = { email }; return { email } },
        async disconnect() { token = null },
        expire() { token = null },
        async createFolder(name, parentId = '', tag = '') {
          need(); const id = nid('fold'); files.set(id, { id, name, tag, mimeType: 'application/vnd.google-apps.folder', parents: parentId ? [parentId] : ['root_' + email], trashed: false, owners: [{ emailAddress: email }], writersCanShare: true, byApp: world.appCreatesVisible });
          perms.set(id, [{ id: 'p_owner_' + email, type: 'user', role: 'owner', emailAddress: email }]); seen.add(id); calls.push(['createFolder', name]);
          return { id, name, webViewLink: 'https://drive.google.com/drive/folders/' + id, parents: files.get(id).parents };
        },
        // drive.file: only ALSO's own files are ever listed.
        async findTaggedFolder(tag, parentId = '') {
          need(); calls.push(['findTaggedFolder', tag, parentId]);
          const f = [...files.values()].find(x => x.tag === tag && !x.trashed && x.owners[0].emailAddress === email && (seen.has(x.id) || x.byApp) && (!parentId || x.parents.includes(parentId)));
          return f ? { id: f.id, name: f.name, parents: f.parents.slice() } : null;
        },
        async rootFolderId() { need(); return 'root_' + email },
        async listFolder(folderId) {
          need(); see(folderId); calls.push(['listFolder', folderId]);
          return [...files.values()].filter(f => f.parents.includes(folderId) && !f.trashed && f.mimeType !== 'application/vnd.google-apps.folder' && (seen.has(f.id) || (f.byApp && canOpen(f.id))))
            .map(f => ({ id: f.id, name: f.name, mimeType: f.mimeType, parents: f.parents.slice(), modifiedTime: f.modifiedTime || '', size: String(f.bytes ? f.bytes.length : 0) }));
        },
        async listFolderContents(folderId) {
          need(); see(folderId); calls.push(['listFolderContents', folderId]);
          return [...files.values()].filter(f => f.parents.includes(folderId) && !f.trashed && (seen.has(f.id) || (f.byApp && canOpen(f.id))))
            .map(f => ({ id: f.id, name: f.name, mimeType: f.mimeType, parents: f.parents.slice(), trashed: !!f.trashed, modifiedTime: f.modifiedTime || '', size: String(f.bytes ? f.bytes.length : 0) }));
        },
        async getFile(id) { need(); const f = see(id); return { id: f.id, name: f.name, mimeType: f.mimeType, parents: f.parents.slice(), trashed: !!f.trashed, webViewLink: 'https://drive.google.com/file/d/' + f.id + '/view', size: String(f.bytes ? f.bytes.length : 0), owners: f.owners } },
        async listPermissions(id) { need(); see(id); return (perms.get(id) || []).map(p => ({ ...p })) },
        async addPermission(id, em, role) {
          need(); see(id); calls.push(['addPermission', id, em, role]);
          if (world.noGoogle.has(em)) throw new FakeDriveError('no-google-account');
          const list = perms.get(id) || []; perms.set(id, list);
          const cur = list.find(p => p.emailAddress === em); if (cur) { cur.role = role; return { id: cur.id, role } }
          const p = { id: nid('perm'), type: 'user', role, emailAddress: em }; list.push(p); return { id: p.id, role };
        },
        async updatePermission(id, pid, role) { need(); see(id); calls.push(['updatePermission', id, pid, role]); const p = (perms.get(id) || []).find(x => x.id === pid); if (!p) throw new FakeDriveError('not-found'); p.role = role; return { id: pid, role } },
        async removePermission(id, pid) { need(); see(id); calls.push(['removePermission', id, pid]); const list = perms.get(id) || []; const i = list.findIndex(x => x.id === pid); if (i < 0) throw new FakeDriveError('not-found'); list.splice(i, 1); return null },
        async copyFile(id, parentId, name) {
          need(); const f = see(id); see(parentId); calls.push(['copyFile', id, parentId]);
          const nidc = world.addFile({ name: name || f.name, parents: [parentId], mimeType: f.mimeType, bytes: f.bytes, ownerEmail: email, byApp: world.appCreatesVisible }); seen.add(nidc);
          return api.getFile(nidc);
        },
        // Edit access: the file's owner, or a writer on the file or a folder above it.
        async renameFile(id, name) { need(); const f = see(id); if (!canEdit(id)) throw new FakeDriveError('no-access'); calls.push(['renameFile', id, name]); f.name = name; return api.getFile(id) },
        async moveFile(id, to, from) { need(); const f = see(id); see(to); if (!canEdit(id) || (world.onlyOwnerMoves && f.owners[0].emailAddress !== email)) throw new FakeDriveError('no-access'); calls.push(['moveFile', id, to, from]); f.parents = f.parents.filter(p => p !== from).concat([to]); return { id, parents: f.parents } },
        async download(id) { need(); const f = see(id); return f.bytes.buffer ? f.bytes.buffer.slice(0) : f.bytes },
        async updateContent(id, file) { need(); const f = see(id); if (!canEdit(id)) throw new FakeDriveError('no-access'); calls.push(['updateContent', id]); f.bytes = new Uint8Array(await file.arrayBuffer()); return api.getFile(id) },
        async trashFile(id) { need(); const f = see(id); if (!canEdit(id)) throw new FakeDriveError('no-access'); calls.push(['trashFile', id]); f.trashed = true; return { id, trashed: true } },
        async upload(file, folderId, name) {
          need(); see(folderId); const bytes = new Uint8Array(await file.arrayBuffer());
          const id = world.addFile({ name: name || file.name, parents: [folderId], mimeType: file.type || 'application/pdf', bytes, ownerEmail: email, byApp: world.appCreatesVisible }); seen.add(id); perms.set(id, [{ id: nid('perm'), type: 'user', role: 'owner', emailAddress: email }]); calls.push(['upload', name || file.name, folderId]);
          return api.getFile(id);
        },
        // Tests say what the person picks next: ids, or a function of the options. [] = closed the picker.
        async pick(o) {
          need(); if (!picker) throw new FakeDriveError('picker-not-configured'); calls.push(['pick', o]);
          let ids = typeof next.pick === 'function' ? next.pick(o) : (next.pick || []); next.pick = null;
          if (o.fileIds && o.fileIds.length) ids = ids.filter(x => o.fileIds.includes(x));
          if (o.selectFolder && o.fileIds) ids = o.fileIds.filter(x => !next.refuseFolder);
          ids.forEach(i => { if (files.has(i)) seen.add(i) });
          return ids.filter(i => files.has(i)).map(i => ({ id: i, name: files.get(i).name, mimeType: files.get(i).mimeType, parentId: files.get(i).parents[0] }));
        }
      };
      return api;
    }
  };
  return world;
}

// The project's Drive records in Firestore, with the same owner-only and request rules as firestore.rules.
export function createDriveData(store, me, getProject) {
  const role = () => (getProject().roles || {})[me.uid] || '';
  const deny = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
  const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
  store.config ??= null; store.access ??= null; store.requests ??= {}; store.docs ??= {}; store.bell ??= []; store.folderLink ??= '';
  return {
    getConfig: async () => { if (!role()) throw deny(); return clone(store.config) },
    saveConfig: async (pid, c) => { if (getProject().ownerUid !== me.uid) throw deny(); store.config = clone({ ...c, ownerUid: me.uid }) },
    saveWorkingFolders: async (pid, wf) => { if (!['owner', 'admin'].includes(role())) throw deny(); if (!store.config) throw deny(); store.config = clone({ ...store.config, workingFolders: wf || {} }) },
    // One access record per shared folder: "access" (project folder), "reviewAccess", "uploadAccess" (review folder), "archiveAccess" (sibling archive folder).
    getAccess: async (pid, k = 'access') => { if (!role()) throw deny(); return clone(store[k]) || { people: {} } },
    saveAccess: async (pid, people, k = 'access') => { if (!['owner', 'admin'].includes(role())) throw deny(); if (!['access', 'reviewAccess', 'uploadAccess', 'archiveAccess'].includes(k)) throw deny(); store[k] = { people: clone(people) } },
    listRequests: async () => { if (!['owner', 'admin'].includes(role())) throw deny(); return Object.values(clone(store.requests)) },
    getMyRequest: async (pid, uid) => clone(store.requests[uid]) || null,
    sendRequest: async (want, note) => { if (!['admin', 'member', 'viewer'].includes(role())) throw deny(); store.requests[me.uid] = { uid: me.uid, email: me.email, name: me.name, want, note, state: 'pending' }; store.bell.push({ to: getProject().ownerUid, from: me.uid, want }) },
    decideRequest: async (pid, uid, state) => { const r = role(); if (!(r === 'owner' || (r === 'admin' && state === 'declined'))) throw deny(); store.requests[uid].state = state },
    setFolderLink: async l => { if (!['owner', 'admin'].includes(role())) throw deny(); store.folderLink = l },
    getSubmitFolder: async (pid, uid) => { if (!role()) throw deny(); return clone((store.submit || {})[uid]) || null },
    saveSubmitFolder: async (pid, rec) => { if (!['owner', 'admin', 'contributor'].includes(role())) throw deny(); store.submit = store.submit || {}; store.submit[me.uid] = clone(rec) },
    markDocument: async (id, f) => { if (!['owner', 'admin'].includes(role())) throw deny(); store.docs[id] = { ...(store.docs[id] || {}), ...f } }
  };
}
