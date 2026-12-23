// ALSO Project Assistant: the project folder in the owner's Google Drive (ADR-0002).
// Pure logic, no Google or Firebase code of its own: `drive` is assets/js/also-drive.js (or a fake in tests),
// `data` reads and writes the project's Drive records in Firestore (assets/js/also-data.js, or a fake).
//
//   projects/{pid}/drive/config   folderId, folderLink, folderName, ownerUid, ownerEmail, subfolders (owner writes)
//   projects/{pid}/drive/access   people {uid: {email, role, permissionId, state, override, error, updatedAt}} (owner or Admin writes)
//   projects/{pid}/accessRequests/{uid}   a person's request for view or edit access (owner decides)
//
// Sharing has no server: it changes only while the owner or an Admin has ALSO open. The wanted access comes from the
// project's roles (Admin and Contributor = Editor, Member and Viewer = Viewer; the owner owns the folder); the access
// record says what Drive has. The difference is the list of waiting changes, applied by the owner's or an Admin's app.
// Applying twice does no harm.

export const FOLDER_PREFIX = "ALSO - ";
// ISO 19650 common data environment: the life-cycle folders made inside every project folder.
// WIP = the author's own work in progress; SHARED = submitted for checking and the Owner's approval;
// PUBLISHED = approved by the Owner; ARCHIVE = superseded or closed. New uploads go into SHARED.
export const STAGE_FOLDERS = [["wip", "01 WIP"], ["shared", "02 SHARED"], ["published", "03 PUBLISHED"], ["archive", "04 ARCHIVE"]];
export const folderNameFor = name => (FOLDER_PREFIX + (String(name || "").trim() || "Project")).slice(0, 200);
export const normEmail = e => String(e || "").trim().toLowerCase();
export const GOOGLE_NATIVE = /^application\/vnd\.google-apps\./;

// Admin and Contributor edit (they add and update files); Member and Viewer view. An approved edit request lifts a
// Member or Viewer to Editor.
export function wantedDriveRole(role, override = "") {
  if (role === "owner") return "owner";
  if (role === "admin" || role === "contributor" || ((role === "member" || role === "viewer") && override === "writer")) return "writer";
  if (role === "member" || role === "viewer") return "reader";
  return "";
}

// The waiting sharing changes: what the project's roles want, minus what the access record says Drive has.
export function pendingChanges(project, access) {
  const roles = (project && project.roles) || {}, info = (project && project.memberInfo) || {}, people = (access && access.people) || {}, out = [];
  for (const [uid, role] of Object.entries(roles)) {
    if (role === "owner") continue;
    const p = people[uid] || {}, want = wantedDriveRole(role, p.override), email = normEmail(info[uid] && info[uid].email);
    if (!want || !email) continue;
    const same = p.email === email;
    if (p.state === "shared" && same && p.role === want) continue;
    // Google said this address has no Google account: nothing to retry until the owner approves a request or the address changes.
    if (p.state === "needs-google-account" && same && p.role === want) continue;
    if (p.state === "shared" && p.permissionId && same) { out.push({ type: "role", uid, email, role: want, permissionId: p.permissionId }); continue }
    if (p.state === "shared" && p.permissionId && !same) out.push({ type: "remove", uid, email: p.email, permissionId: p.permissionId, replace: true });
    out.push({ type: "add", uid, email, role: want });
  }
  for (const [uid, p] of Object.entries(people)) {
    if (uid in roles) continue;
    if (p && p.permissionId && p.state === "shared") out.push({ type: "remove", uid, email: p.email, permissionId: p.permissionId });
    else out.push({ type: "forget", uid });
  }
  return out;
}

export class ProjectDriveError extends Error { constructor(code, message) { super(message || code); this.code = code } }
const fail = (code, message) => { throw new ProjectDriveError(code, message) };

const TEXT = {
  "no-folder": ["This project has no Google Drive folder yet.", "Proyek ini belum memiliki folder Google Drive."],
  "not-owner": ["Only the project owner can do this.", "Hanya pemilik proyek yang dapat melakukan ini."],
  "not-manager": ["Only the project Owner or an Admin can do this.", "Hanya Owner atau Admin proyek yang dapat melakukan ini."],
  "not-contributor": ["Only the project Owner, Admins and Contributors add documents. Ask the project owner if you need to add one.", "Hanya Owner, Admin, dan Contributor proyek yang menambahkan dokumen. Minta pemilik proyek jika Anda perlu menambahkannya."],
  "outside-folder": ["That file is outside the project folder. Move it into the project folder in Google Drive first, or pick a file that is already there.", "File itu di luar folder proyek. Pindahkan dulu ke folder proyek di Google Drive, atau pilih file yang sudah ada di sana."],
  "trashed": ["That file is in the Google Drive trash. Restore it in Drive first.", "File itu ada di tempat sampah Google Drive. Pulihkan dulu di Drive."],
  "google-native": ["Google Docs, Sheets and Slides files can't be registered. Save a PDF copy into the project folder and pick that.", "File Google Dokumen, Spreadsheet, dan Slide tidak dapat didaftarkan. Simpan salinan PDF ke folder proyek lalu pilih itu."],
  "folder-picked": ["That is a folder. Pick a file inside the project folder.", "Itu sebuah folder. Pilih file di dalam folder proyek."]
};
export function projectDriveErrorText(e, lang = "en") { return e && TEXT[e.code] ? TEXT[e.code][lang === "id" ? 1 : 0] : "" }

export function createProjectDrive({ drive, data, getProject, getUser, getRole, lang = () => "en" }) {
  const S = { config: null, access: null, requests: [], myRequest: null, loaded: false, granted: new Set() };
  const project = () => getProject() || {};
  const user = () => getUser() || {};
  const role = () => getRole() || "";
  const isOwner = () => role() === "owner";
  const isManager = () => role() === "owner" || role() === "admin";
  const canRegister = () => isManager() || role() === "contributor";
  const allowedParents = () => S.config ? [S.config.folderId, ...Object.keys(S.config.subfolders || {})] : [];
  const makeStages = async parentId => {
    const stages = {}, subfolders = {};
    for (const [key, label] of STAGE_FOLDERS) { const sub = await drive.createFolder(label, parentId); stages[key] = sub.id; subfolders[sub.id] = label }
    return { stages, subfolders };
  };
  const ensureConnected = async () => { if (!drive.connected()) await drive.connect({ hint: user().email || "" }) };

  const api = {
    get state() { return S },
    configured: () => drive.configured(),
    pickerReady: () => drive.pickerConfigured(),
    connected: () => drive.connected(),
    connectedEmail: () => drive.connectedEmail(),
    folder: () => S.config,
    hasFolder: () => !!(S.config && S.config.folderId),
    pending: () => isManager() && S.config ? pendingChanges(project(), S.access).filter(c => c.type !== "forget") : [],
    myAccess: () => (S.access && S.access.people && S.access.people[user().uid]) || null,
    requests: () => S.requests.slice(),
    myRequest: () => S.myRequest,

    async load() {
      const pid = project().id; if (!pid) return S;
      S.config = await data.getConfig(pid).catch(() => null);
      if (S.config && role()) S.access = await data.getAccess(pid).catch(() => null);
      if (isManager()) S.requests = await data.listRequests(pid).catch(() => []);
      else if (role()) S.myRequest = await data.getMyRequest(pid, user().uid).catch(() => null);
      S.loaded = true;
      return S;
    },

    // One tap for the owner: connect Drive (Google's Allow screen the first time), create "ALSO - <project>",
    // keep the link on the project, and share it with everyone already in the project.
    async setupFolder() {
      if (!isOwner()) fail("not-owner");
      await ensureConnected();
      if (!S.config) {
        const p = project(), name = folderNameFor(p.name);
        const f = await drive.createFolder(name);
        S.config = { folderId: f.id, folderLink: f.webViewLink || ("https://drive.google.com/drive/folders/" + f.id), folderName: name,
          ownerUid: user().uid, ownerEmail: normEmail(drive.connectedEmail() || user().email), ...(await makeStages(f.id)) };
        await data.saveConfig(p.id, S.config);
        S.access = { people: {} };
        try { await data.setFolderLink(S.config.folderLink) } catch (e) { /* the old pasted-link field is only for older pages */ }
      }
      const result = await api.applyPending({ interactive: false });
      return { config: S.config, ...result };
    },

    // The folder was deleted for good in Drive: make a new one and share it again with everyone.
    async recreateFolder() {
      if (!isOwner()) fail("not-owner");
      await ensureConnected();
      const p = project(), name = folderNameFor(p.name), f = await drive.createFolder(name);
      S.config = { ...(S.config || {}), folderId: f.id, folderLink: f.webViewLink || ("https://drive.google.com/drive/folders/" + f.id), folderName: name,
        ownerUid: user().uid, ownerEmail: normEmail(drive.connectedEmail() || user().email), ...(await makeStages(f.id)) };
      await data.saveConfig(p.id, S.config);
      const keep = {}; Object.entries((S.access && S.access.people) || {}).forEach(([uid, x]) => { if (x && x.override) keep[uid] = { override: x.override } });
      S.access = { people: keep };
      await data.saveAccess(p.id, keep);
      try { await data.setFolderLink(S.config.folderLink) } catch (e) {}
      return api.applyPending({ interactive: false });
    },

    // Applies the waiting changes in Drive (the owner, or an Admin, who is an Editor of the folder). Without a Drive
    // connection in this tab it does nothing unless `interactive` (a tap), which opens Google's window.
    // Returns {done, failed, waiting, needsTap}.
    async applyPending({ interactive = false } = {}) {
      if (!isManager()) fail("not-manager");
      if (!S.config) fail("no-folder");
      const pid = project().id;
      const changes = pendingChanges(project(), S.access);
      if (!changes.length) return { done: 0, failed: 0, waiting: 0, needsTap: false };
      if (!drive.connected()) {
        if (!interactive) return { done: 0, failed: 0, waiting: changes.filter(c => c.type !== "forget").length, needsTap: true };
        await ensureConnected();
      }
      const people = { ...((S.access && S.access.people) || {}) }, now = new Date().toISOString(), msg = `${user().name || "The project owner"} shared the "${project().name || "project"}" folder with you in ALSO Project Assistant.`;
      let done = 0, failed = 0, authLost = null;
      for (const c of changes) {
        if (authLost) break;
        const prev = people[c.uid] || {}, keep = prev.override ? { override: prev.override } : {};
        try {
          if (c.type === "forget") { delete people[c.uid]; continue }
          if (c.type === "remove") {
            try { await drive.removePermission(S.config.folderId, c.permissionId) } catch (e) { if (e.code !== "not-found") throw e }
            if (c.replace) people[c.uid] = { ...keep }; else delete people[c.uid];
            done++; continue;
          }
          if (c.type === "role") {
            try { await drive.updatePermission(S.config.folderId, c.permissionId, c.role); people[c.uid] = { ...keep, email: c.email, role: c.role, permissionId: c.permissionId, state: "shared", updatedAt: now }; done++; continue }
            catch (e) { if (e.code !== "not-found") throw e } // removed by hand in Drive: share again below
          }
          const perm = await drive.addPermission(S.config.folderId, c.email, c.role, msg);
          people[c.uid] = { ...keep, email: c.email, role: c.role, permissionId: (perm && perm.id) || "", state: "shared", updatedAt: now };
          done++;
        } catch (e) {
          if (e.code === "auth") { authLost = e; break }
          failed++;
          people[c.uid] = { ...keep, email: c.email || prev.email || "", role: c.role || prev.role || "", permissionId: prev.permissionId || "",
            state: e.code === "no-google-account" ? "needs-google-account" : "failed", error: String(e.code || "other"), updatedAt: now };
        }
      }
      S.access = { people };
      await data.saveAccess(pid, people);
      if (authLost) throw authLost;
      return { done, failed, waiting: 0, needsTap: false };
    },

    // Checks a picked file: in the project folder (or a folder ALSO made inside it), not in the trash, not a Google Docs file.
    async checkPicked(fileId) {
      if (!S.config) fail("no-folder");
      const f = await drive.getFile(fileId);
      if (f.mimeType === "application/vnd.google-apps.folder") fail("folder-picked");
      if (f.trashed) fail("trashed");
      const ok = allowedParents();
      if (!(f.parents || []).some(p => ok.includes(p))) fail("outside-folder");
      if (GOOGLE_NATIVE.test(f.mimeType || "")) fail("google-native");
      return f;
    },

    // Owner, Admin or Contributor: pick one file from the project folder; returns {file, bytes} or null when closed.
    async pickForRegister() {
      if (!canRegister()) fail("not-contributor");
      if (!S.config) fail("no-folder");
      await ensureConnected();
      const picked = await drive.pick({ folderId: S.config.folderId, upload: true, lang: lang(), title: lang() === "id" ? "Pilih dari " + S.config.folderName : "Pick from " + S.config.folderName });
      if (!picked.length) return null;
      const file = await api.checkPicked(picked[0].id);
      const bytes = await drive.download(file.id);
      return { file, bytes };
    },

    // Google's picker showing only the project folder, so this person confirms it once for ALSO. Returns true when confirmed.
    async grantFolder(folderId = "") {
      if (!S.config) fail("no-folder");
      const id = folderId || S.config.folderId;
      await ensureConnected();
      const picked = await drive.pick({ fileIds: [id], selectFolder: true, lang: lang(), title: lang() === "id" ? "Pilih folder proyek untuk ALSO" : "Select the project folder for ALSO" });
      return picked.some(x => x.id === id);
    },

    // Owner, Admin or Contributor: a file from this device (phone, tablet or laptop) goes into the project folder in Drive.
    // The only stored copy is the Drive file; the bytes are kept for this device's review copy. Returns {file, bytes}.
    async uploadForRegister(localFile) {
      if (!canRegister()) fail("not-contributor");
      if (!S.config) fail("no-folder");
      if (!localFile) return null;
      await ensureConnected();
      let up;
      const into = (S.config.stages && S.config.stages.shared) || S.config.folderId;
      try { up = await drive.upload(localFile, into, localFile.name) }
      catch (e) {
        if (e.code !== "not-found" && e.code !== "no-access") throw e;
        // Google may not yet let this person's ALSO put files in the owner's folder: they confirm the folder once.
        const ok = await api.grantFolder(into);
        if (!ok) return null;
        up = await drive.upload(localFile, into, localFile.name);
      }
      const file = await api.checkPicked(up.id);
      const bytes = typeof localFile.arrayBuffer === "function" ? await localFile.arrayBuffer() : await drive.download(file.id);
      return { file, bytes };
    },

    // Anyone who can see a register entry: get their own copy of its Drive file (Google shows just that file).
    async getCopy(entry) {
      if (!entry || !entry.driveFileId) fail("no-folder");
      await ensureConnected();
      const picked = await drive.pick({ fileIds: [entry.driveFileId], lang: lang(), title: entry.title || entry.fileName || "" });
      if (!picked.length) return null;
      const file = await drive.getFile(entry.driveFileId);
      if (file.trashed) fail("trashed");
      const bytes = await drive.download(entry.driveFileId);
      return { file, bytes };
    },

    // Folder health: the state of each registered Drive file this person's ALSO can see. Owner and Admin write
    // the result on the entry, so everyone sees it. Returns [{id, status, ownerEmail}].
    async checkFiles(entries) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !drive.connected()) return [];
      const ok = allowedParents(), me = user().uid, out = [];
      for (const d of entries || []) {
        if (!d || !d.driveFileId) continue;
        let status = "unknown", ownerEmail = d.driveOwnerEmail || "";
        try {
          const f = await drive.getFile(d.driveFileId);
          ownerEmail = normEmail(f.owners && f.owners[0] && f.owners[0].emailAddress) || ownerEmail;
          status = f.trashed ? "trashed" : ((f.parents || []).some(p => ok.includes(p)) ? "ok" : "moved");
        } catch (e) {
          if (e.code === "auth") throw e;
          // drive.file: ALSO sees a file only if this person registered or picked it. Otherwise "unknown", not "deleted".
          if (e.code === "not-found") status = (d.ownerUid === me || S.granted.has(d.driveFileId)) ? "deleted" : "unknown";
        }
        out.push({ id: d.id, status, ownerEmail });
        if (status !== "unknown" && (status !== d.driveStatus || ownerEmail !== (d.driveOwnerEmail || ""))) {
          try { await data.markDocument(d.id, { driveStatus: status, driveOwnerEmail: ownerEmail }) } catch (e) {}
        }
      }
      return out;
    },

    // "Check all files": the owner selects everything in the project folder once, so ALSO may check those files.
    async checkAll(entries) {
      if (!isManager()) fail("not-manager");
      if (!S.config) fail("no-folder");
      await ensureConnected();
      const picked = await drive.pick({ folderId: S.config.folderId, multi: true, lang: lang(), title: lang() === "id" ? "Pilih semua file proyek" : "Select all project files" });
      picked.forEach(x => S.granted.add(x.id));
      return api.checkFiles(entries);
    },

    // The folder itself and who has access in Drive (people added by hand in Drive show up here too).
    async folderHealth() {
      if (!isManager()) fail("not-manager");
      if (!S.config) return { folder: "none", permissions: [] };
      if (!drive.connected()) return { folder: "unchecked", permissions: [] };
      let folder = "ok", permissions = [];
      try { const f = await drive.getFile(S.config.folderId); folder = f.trashed ? "trashed" : "ok" }
      catch (e) { if (e.code === "auth") throw e; folder = e.code === "not-found" ? "missing" : "unchecked" }
      if (folder !== "missing") { try { permissions = await drive.listPermissions(S.config.folderId) } catch (e) { if (e.code === "auth") throw e } }
      return { folder, permissions };
    },

    // Request access (anyone but the owner): view, or edit. The owner decides in ALSO and the app applies it.
    async requestAccess(want = "view", note = "") {
      if (isOwner()) return false;
      await data.sendRequest(want === "edit" ? "edit" : "view", String(note || "").slice(0, 300));
      S.myRequest = { uid: user().uid, want: want === "edit" ? "edit" : "view", state: "pending" };
      return true;
    },

    // Owner approves or declines; an Admin may only decline. Approving edit gives that person Editor in Drive.
    async decide(uid, approve) {
      if (!isManager()) fail("not-manager");
      if (approve && !isOwner()) fail("not-owner");
      const pid = project().id, req = S.requests.find(r => r.uid === uid);
      if (!req) return { done: 0 };
      await data.decideRequest(pid, uid, approve ? "approved" : "declined");
      S.requests = S.requests.map(r => r.uid === uid ? { ...r, state: approve ? "approved" : "declined" } : r);
      if (!approve) return { done: 0 };
      const people = { ...((S.access && S.access.people) || {}) }, cur = people[uid] || {};
      if (req.want === "edit") people[uid] = { ...cur, override: "writer" };
      else if (cur.state !== "shared") { const { state, error, ...rest } = cur; people[uid] = rest } // try sharing again
      S.access = { people };
      await data.saveAccess(pid, people);
      return api.applyPending({ interactive: true });
    },

    // An approved edit can be taken back: the person returns to the access their role gives.
    async removeEditOverride(uid) {
      if (!isOwner()) fail("not-owner");
      const people = { ...((S.access && S.access.people) || {}) };
      if (!people[uid]) return { done: 0 };
      const { override, ...rest } = people[uid]; people[uid] = rest;
      S.access = { people };
      await data.saveAccess(project().id, people);
      return api.applyPending({ interactive: true });
    },

    // After the Owner approves, the file moves to 03 PUBLISHED; after archiving, to 04 ARCHIVE. Returns true when moved.
    // Drive may refuse (for example a file ALSO cannot see): the approval still stands, and the caller says so.
    async moveToStage(entry, stage) {
      const to = S.config && S.config.stages && S.config.stages[stage];
      if (!to || !entry || !entry.driveFileId || !drive.moveFile) return false;
      await ensureConnected();
      const f = await drive.getFile(entry.driveFileId);
      const from = (f.parents || []).find(p => allowedParents().includes(p)) || (f.parents || [])[0] || "";
      if (from === to) return true;
      await drive.moveFile(entry.driveFileId, to, from);
      return true;
    },

    connect: () => drive.connect({ hint: user().email || "" }),
    disconnect: () => drive.disconnect()
  };
  return api;
}
