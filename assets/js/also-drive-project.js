// ALSO Project Assistant: the project folder in the owner's Google Drive (ADR-0002).
// Pure logic, no Google or Firebase code of its own: `drive` is assets/js/also-drive.js (or a fake in tests),
// `data` reads and writes the project's Drive records in Firestore (assets/js/also-data.js, or a fake).
//
//   projects/{pid}/drive/config   folderId, folderLink, folderName, ownerUid, ownerEmail, subfolders (owner writes)
//   projects/{pid}/drive/access   people {uid: {email, role, permissionId, state, override, error, updatedAt}} (owner or Admin writes)
//   projects/{pid}/accessRequests/{uid}   a person's request for view or edit access (owner decides)
//   projects/{pid}/submitFolders/{uid}    that person's submissions folder in their own Drive (they write it)
//
// Documents (owner's decision, 2026-12-24 22:06 Jakarta, replacing "a submission stays in the submitter's own Drive"):
// a submission goes straight into the Owner's Drive, "ALSO - <project> - REVIEW" / 01 UNREVIEWED, so the Owner, the
// Admins and the Contributors open it from the Owner's folder (Google gives everyone the folder's access; no submitter's
// app has to be open). It keeps its submitted name until it is stamped. The Admin's Reviewed stamp moves it to
// 02 REVIEWED as S4-<initials>_<name>; the Owner's Approved stamp puts the final A1_<name> into 03 PUBLISHED of the
// project folder. The REVIEW folder is not inside the project folder, so Members and Viewers (who view the project
// folder) never see unreviewed work. Older submissions in a submitter's own "SUBMISSIONS" folder keep working.
//
// Sharing has no server: it changes only while the owner or an Admin has ALSO open. The wanted access comes from the
// project's roles (Admin and Contributor = Editor, Member and Viewer = Viewer; the owner owns the folder); the access
// record says what Drive has. The difference is the list of waiting changes, applied by the owner's or an Admin's app.
// Applying twice does no harm.

import { revName, recordFileName } from "./also-sheet-status.js";
import { cleanBlueprint, makeFolderCode, normalizeFolderCode, applyFolderSignature } from "./also-folder-templates.js";
import { buildZip, extractZip } from "./also-zip.js";

export const FOLDER_PREFIX = "ALSO - ";
// Owner's decision (2026-12-24 & 2026-12-27): nothing loose in My Drive, and every project folder starts with a
// chronological YYMMDD prefix so users can sort projects oldest-to-newest in Google Drive / Windows Explorer.
// Inside My Drive / ALSO / ALSO PROJECT ASSISTANT /:
//   - "YYMMDD ALSO - <project>"           pure deliverable working folders (latest approved A1/B1 files only)
//   - "YYMMDD ALSO - <project> - REVIEW"  in-progress submissions (01 UNREVIEWED, 02 REVIEWED)
//   - "YYMMDD ALSO - <project> - ARCHIVE" ONE central archive for superseded revisions & Lifecycle Records
export const HOME_FOLDER = ["ALSO", "home"];
export const PROJECTS_FOLDER = ["ALSO PROJECT ASSISTANT", "project-assistant"];
// No numbered system folders (03 PUBLISHED / 04 ARCHIVE) are created inside the deliverable project folder anymore.
export const STAGE_FOLDERS = [];
export const SUBMIT_FOLDERS = [["wip", "01 WIP"], ["shared", "02 SHARED"]];
// The Owner's review folder, next to the project folder: 01 UNREVIEWED (submissions) and 02 REVIEWED (Admin-stamped).
export const REVIEW_FOLDERS = [["unreviewed", "01 UNREVIEWED"], ["reviewed", "02 REVIEWED"]];
export function dateStampYYMMDD(src = null) {
  let d = null;
  if (src instanceof Date) d = src;
  else if (src && typeof src.toDate === "function") d = src.toDate();
  else if (src && typeof src.seconds === "number") d = new Date(src.seconds * 1000);
  else if (typeof src === "number" || (typeof src === "string" && src.trim())) {
    const parsed = new Date(src);
    if (!Number.isNaN(parsed.getTime())) d = parsed;
  }
  if (!d || Number.isNaN(d.getTime())) d = new Date();
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return yy + mm + dd;
}
function projectBaseParts(name, date = null) {
  let raw = String(name || "").trim();
  let stamp = "";
  const m = raw.match(/^(\d{6})\s+(.*)$/);
  if (m) {
    stamp = m[1];
    raw = m[2].trim();
  }
  if (raw.toUpperCase().startsWith(FOLDER_PREFIX)) {
    raw = raw.slice(FOLDER_PREFIX.length).trim();
  }
  return { stamp: stamp || dateStampYYMMDD(date), clean: raw || "Project" };
}
export const folderNameFor = (name, date = null) => {
  const { stamp, clean } = projectBaseParts(name, date);
  return (stamp + " " + FOLDER_PREFIX + clean).slice(0, 200);
};
export const reviewFolderNameFor = (project, date = null) => {
  const { stamp, clean } = projectBaseParts(project, date);
  return (stamp + " " + FOLDER_PREFIX + clean + " - REVIEW").slice(0, 200);
};
export const archiveFolderNameFor = (project, date = null) => {
  const { stamp, clean } = projectBaseParts(project, date);
  return (stamp + " " + FOLDER_PREFIX + clean + " - ARCHIVE").slice(0, 200);
};
export const submitFolderNameFor = (project, person, date = null) => {
  const { stamp, clean } = projectBaseParts(project, date);
  return (stamp + " " + FOLDER_PREFIX + clean + " - SUBMISSIONS" + (person ? " (" + String(person).slice(0, 60) + ")" : "")).slice(0, 200);
};
export const normEmail = e => String(e || "").trim().toLowerCase();
// ISO 19650 status codes in the file name (owner's decision, 2026-12-24; codes from the UK National Annex to ISO 19650-2).
// A submission keeps the name it was submitted with until it is stamped (owner's decision, 22:06 Jakarta):
//   <name>                 submitted, in the Owner's 01 UNREVIEWED
//   S4-<initials>_<name>   the Admin's Reviewed stamp, awaiting the Owner's approval (the Owner's 02 REVIEWED)
//   A1_<name>              the Owner's Approved stamp, final (the Owner's 03 PUBLISHED)
export const REVIEWED_FOLDER = ["02 REVIEWED", "reviewed"];
const CODE_PREFIX = /^(?:(?:S[0-7]|A[0-9]{1,2}|B[0-9]{1,2}|CR)(?:-[A-Z]{1,4})?_)+/;
export const baseName = n => String(n || "").replace(CODE_PREFIX, "") || "Document";
export const initialsOf = (name, email = "") => {
  const w = String(name || "").trim().split(/[\s._-]+/).filter(x => /[A-Za-z]/.test(x));
  const i = w.length >= 2 ? w[0][0] + w[w.length - 1][0] : w.length === 1 ? w[0].slice(0, 2) : String(email || "").replace(/[^A-Za-z]/g, "").slice(0, 2);
  return (i || "XX").toUpperCase().replace(/[^A-Z]/g, "X").slice(0, 4);
};
export const codeName = (code, name, initials = "") => (code + (initials ? "-" + initials : "") + "_" + baseName(name)).slice(0, 250);
export const GOOGLE_NATIVE = /^application\/vnd\.google-apps\./;
// The approved copy is a PDF (the stamps and the Document Lifecycle Record are written into it).
export const pdfName = n => String(n || "Document").replace(/\.[A-Za-z0-9]{1,5}$/, "") + ".pdf";
// The Document Lifecycle Record is its own file next to the approved copy (owner's decision, 2026-12-25 01:32 Jakarta):
// "A1_<name> - Lifecycle Record.pdf".
export const recordName = n => codeName("A1", String(n || "Document").replace(/\.[A-Za-z0-9]{1,5}$/, "")).slice(0, 220) + " - Lifecycle Record.pdf";

// The Owner's project folder holds only approved (published) documents: Admins edit it (they keep sharing up to date);
// Contributors, Members and Viewers view it. An approved edit request lifts someone to Editor.
export function wantedDriveRole(role, override = "") {
  if (role === "owner") return "owner";
  if (role === "admin" || ((role === "contributor" || role === "member" || role === "viewer") && override === "writer")) return "writer";
  if (role === "contributor") return "reader";
  if (role === "member" || role === "viewer") return "reader";
  return "";
}

// The review folder ("YYMMDD ALSO - <project> - REVIEW"): Admins edit it (their Reviewed stamp moves files to 02 REVIEWED);
// Contributors view it, and add files to 01 UNREVIEWED (wantedUploadRole). Members and Viewers have no access.
export function wantedReviewRole(role) { return role === "admin" ? "writer" : role === "contributor" ? "reader" : "" }
export function wantedUploadRole(role) { return role === "contributor" ? "writer" : "" }
// The sibling archive folder ("YYMMDD ALSO - <project> - ARCHIVE"): Admins and Contributors move superseded/rejected files there; Members & Viewers have no access.
export function wantedArchiveRole(role) { return role === "admin" || role === "contributor" ? "writer" : "" }

// The waiting sharing changes: what the project's roles want, minus what the access record says Drive has.
export function pendingChanges(project, access, want = wantedDriveRole) {
  const roles = (project && project.roles) || {}, info = (project && project.memberInfo) || {}, people = (access && access.people) || {}, out = [];
  for (const [uid, role] of Object.entries(roles)) {
    if (role === "owner") continue;
    const p = people[uid] || {}, wanted = want(role, p.override), email = normEmail(info[uid] && info[uid].email);
    if (!wanted || !email) continue;
    const same = p.email === email;
    if (p.state === "shared" && same && p.role === wanted) continue;
    // Google said this address has no Google account: nothing to retry until the owner approves a request or the address changes.
    if (p.state === "needs-google-account" && same && p.role === wanted) continue;
    if (p.state === "shared" && p.permissionId && same) { out.push({ type: "role", uid, email, role: wanted, permissionId: p.permissionId }); continue }
    if (p.state === "shared" && p.permissionId && !same) out.push({ type: "remove", uid, email: p.email, permissionId: p.permissionId, replace: true });
    out.push({ type: "add", uid, email, role: wanted });
  }
  for (const [uid, p] of Object.entries(people)) {
    // Someone whose role no longer gets this folder (left the project, or e.g. an Admin who became a Member).
    if (uid in roles && (roles[uid] === "owner" || want(roles[uid], p && p.override))) continue;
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
  "not-reviewed-yet": ["Only the project Owner approves documents.", "Hanya pemilik proyek yang menyetujui dokumen."],
  "not-published": ["This document is waiting for the Owner's approval. It can be opened once it is published.", "Dokumen ini menunggu persetujuan Owner. Dokumen dapat dibuka setelah diterbitkan."],
  "wrong-google-account": ["Please connect Google Drive using your signed-in ALSO account so your Drive stays synced with your projects.", "Hubungkan Google Drive menggunakan akun Google yang Anda pakai untuk masuk ke ALSO agar Drive tersinkron dengan proyek Anda."],
  "not-admin": ["Only a project Admin reviews submissions.", "Hanya Admin proyek yang memeriksa pengajuan."],
  "folder-picked": ["That is a folder. Pick a file inside the project folder.", "Itu sebuah folder. Pilih file di dalam folder proyek."],
  "system-folder": ["ISO 19650 system folders (03 PUBLISHED, 04 ARCHIVE) cannot be renamed, moved, or deleted.", "Folder sistem ISO 19650 (03 PUBLISHED, 04 ARCHIVE) tidak dapat diubah nama, dipindahkan, atau dihapus."],
  "bad-folder-name": ["Enter a valid folder name (without / or \\).", "Masukkan nama folder yang valid (tanpa / atau \\)."],
  "bad-folder-move": ["A folder cannot be moved into itself or one of its own subfolders.", "Folder tidak dapat dipindahkan ke dalam dirinya sendiri atau subfoldernya."],
  "folder-not-empty": ["This folder still contains files, subfolders, or registered documents. Move or remove them first before deleting.", "Folder ini masih berisi file, subfolder, atau dokumen terdaftar. Pindahkan atau hapus isinya terlebih dahulu sebelum menghapus."],
  "file-registered": ["Registered project documents cannot be trashed from CDE Folders. Manage them in Document Register.", "Dokumen proyek terdaftar tidak dapat dihapus dari Folder CDE. Kelola melalui Register Dokumen."]
};
export function projectDriveErrorText(e, lang = "en") { return e && TEXT[e.code] ? TEXT[e.code][lang === "id" ? 1 : 0] : "" }

export function createProjectDrive({ drive, data, getProject, getUser, getRole, lang = () => "en" }) {
  const S = { config: null, access: null, reviewAccess: null, uploadAccess: null, archiveAccess: null, requests: [], myRequest: null, mySubmit: null, loaded: false, granted: new Set() };
  const project = () => getProject() || {};
  const user = () => getUser() || {};
  const role = () => getRole() || "";
  const isOwner = () => role() === "owner";
  const isManager = () => role() === "owner" || role() === "admin";
  const canRegister = () => isManager() || role() === "contributor";
  const archiveFolderId = () => (S.config && S.config.stages && S.config.stages.archive) || "";
  const ownerFolders = () => S.config ? [S.config.folderId, archiveFolderId(), ...Object.keys(S.config.subfolders || {}), ...Object.keys(S.config.workingFolders || {})].filter(Boolean) : [];
  const review = () => (S.config && S.config.review && S.config.review.unreviewedId && S.config.review.reviewedId) ? S.config.review : null;
  const reviewFolders = () => { const r = review(); return r ? [r.folderId, r.unreviewedId, r.reviewedId].filter(Boolean) : [] };
  // Submissions go to the Owner's 01 UNREVIEWED once Google has given this person access to it (the Owner's or an Admin's
  // app shares it). Until then a submission goes to this person's own submissions folder, as before, so nothing waits.
  const reviewReady = () => {
    if (!review()) return false;
    if (isOwner()) return true;
    const rec = role() === "contributor" ? S.uploadAccess : role() === "admin" ? S.reviewAccess : null, p = rec && rec.people && rec.people[user().uid];
    return !!(p && p.state === "shared");
  };
  // The folders whose sharing ALSO keeps up to date: the project folder, the review folder + 01 UNREVIEWED, and the sibling Archive folder.
  const targets = () => {
    const t = [{ key: "access", folderId: S.config.folderId, want: wantedDriveRole }], r = review(), ar = archiveFolderId();
    if (r) { t.push({ key: "reviewAccess", folderId: r.folderId, want: wantedReviewRole }); t.push({ key: "uploadAccess", folderId: r.unreviewedId, want: wantedUploadRole }) }
    if (ar && (!S.config.subfolders || !S.config.subfolders[ar])) t.push({ key: "archiveAccess", folderId: ar, want: wantedArchiveRole });
    return t;
  };
  const myFolders = () => S.mySubmit ? [S.mySubmit.folderId, S.mySubmit.sharedId, S.mySubmit.wipId].filter(Boolean) : [];
  // A file may be registered from the Owner's project folder or from this person's own submissions folder.
  const allowedParents = () => ownerFolders().concat(reviewFolders(), myFolders());
  // Who sees a submission in the submitter's 02 SHARED (owner's rule, 2026-12-24: "all of the hierarchy from owner,
  // administrator, and contributor can see the attached or the submitted document"): the Owner, the Admins and the
  // Contributors, view only. Members and Viewers see a document once the Owner has published it.
  const SUBMISSION_VIEWERS = ["owner", "admin", "contributor"];
  // The Owner and the Admins may edit (an Admin's review renames the file to S4-<initials> and moves it to the Owner's
  // 02 REVIEWED); Contributors view.
  const reviewers = () => { const p = project(), roles = p.roles || {}, info = p.memberInfo || {};
    return Object.keys(roles).filter(uid => SUBMISSION_VIEWERS.includes(roles[uid]) && uid !== user().uid)
      .map(uid => ({ email: normEmail(info[uid] && info[uid].email), role: roles[uid] === "contributor" ? "reader" : "writer" })).filter(x => x.email) };
  // Files are shared with the email of each person's ALSO account, so Drive has to be connected with that same Google
  // account: with any other account the shared files can't be seen (Google's window then shows "No documents").
  const accountMismatch = () => { const c = normEmail(drive.connectedEmail()), u = normEmail(user().email); return !!(c && u && c !== u) };
  // Creates the ONE sibling Archive folder outside the deliverable project folder (My Drive / ALSO / ALSO PROJECT ASSISTANT / "YYMMDD ALSO - <project> - ARCHIVE").
  const makeStages = async (_parentId, p = project()) => {
    const ar = await drive.createFolder(archiveFolderNameFor(p.name, p.createdAt), await projectsFolder());
    return { stages: { archive: ar.id }, subfolders: {} };
  };
  // My Drive / ALSO / ALSO PROJECT ASSISTANT, made once per Google account and found again by its tag.
  let projectsMemo = null, tidied = false;
  const projectsFolder = () => {
    if (!drive.findTaggedFolder) return Promise.resolve("");
    return projectsMemo || (projectsMemo = (async () => {
      let home = await drive.findTaggedFolder(HOME_FOLDER[1]);
      if (!home) home = await drive.createFolder(HOME_FOLDER[0], "", HOME_FOLDER[1]);
      let pf = await drive.findTaggedFolder(PROJECTS_FOLDER[1], home.id);
      if (!pf) pf = await drive.createFolder(PROJECTS_FOLDER[0], home.id, PROJECTS_FOLDER[1]);
      return pf.id;
    })().catch(e => { projectsMemo = null; throw e }));
  };
  const ensureConnected = async () => {
    // A Drive token belonging to any account other than the signed-in ALSO user is immediately detached — never reused.
    if (drive.connected() && accountMismatch()) {
      await Promise.resolve(drive.disconnect && drive.disconnect());
      fail("wrong-google-account");
    }
    if (!drive.connected()) await drive.connect({ hint: user().email || "" });
    if (accountMismatch()) {
      await Promise.resolve(drive.disconnect && drive.disconnect());
      fail("wrong-google-account");
    }
    if (!tidied) { tidied = true; try { await api.tidyFolders() } catch (e) { if (e && e.code === "auth") { tidied = false; throw e } } }
    if (isOwner() && S.config && !review()) { try { await makeReview() } catch (e) { if (e && e.code === "auth") throw e; console.warn("ALSO review folder:", e && e.code || e) } }
  };
  // "ALSO - <project> - REVIEW" with 01 UNREVIEWED and 02 REVIEWED, made once by the Owner's app (on the first connect
  // after this update, or with the project folder), next to the project folder in My Drive / ALSO / ALSO PROJECT ASSISTANT.
  let reviewMemo = null;
  const makeReview = () => reviewMemo || (reviewMemo = (async () => {
    if (review()) return review();
    const p = project();
    const root = await drive.createFolder(reviewFolderNameFor(p.name, p.createdAt), await projectsFolder());
    const r = { folderId: root.id, folderLink: root.webViewLink || ("https://drive.google.com/drive/folders/" + root.id) };
    for (const [key, label] of REVIEW_FOLDERS) { const sub = await drive.createFolder(label, root.id); r[key + "Id"] = sub.id }
    S.config = { ...S.config, review: r };
    await data.saveConfig(project().id, S.config);
    S.reviewAccess = S.reviewAccess || { people: {} }; S.uploadAccess = S.uploadAccess || { people: {} };
    return r;
  })().finally(() => { reviewMemo = null }));

  // sharedWith records "email" (view) or "email#writer" (edit), so a role change is applied once.
  const shareSubmissions = async rec => {
    const have = new Set(rec.sharedWith || []), key = x => x.role === "writer" ? x.email + "#writer" : x.email;
    const add = reviewers().filter(x => !have.has(key(x)));
    let added = 0, perms = null;
    for (const x of add) {
      try {
        const had = x.role === "writer" && have.has(x.email);
        if (had) {
          perms = perms || await drive.listPermissions(rec.sharedId);
          const p = perms.find(q => normEmail(q.emailAddress) === x.email);
          if (p) await drive.updatePermission(rec.sharedId, p.id, "writer"); else await drive.addPermission(rec.sharedId, x.email, "writer", "");
        } else await drive.addPermission(rec.sharedId, x.email, x.role, `${user().name || "A project member"} submits documents for review in "${project().name || "the project"}" (ALSO Project Assistant).`);
        have.delete(x.email); have.delete(x.email + "#writer"); have.add(key(x)); added++;
      }
      catch (e) { if (e.code === "auth") throw e; if (e.code === "no-google-account") have.add(key(x)) }
    }
    rec.sharedWith = [...have].slice(0, 100);
    return added;
  };
  // The Owner's 02 REVIEWED: found by its hidden tag inside the project folder (the Owner's or an Admin's app makes it).
  let reviewedMemo = null;
  const reviewedFolder = () => review() ? Promise.resolve(review().reviewedId) : reviewedMemo || (reviewedMemo = (async () => {
    const parent = S.config.folderId;
    let f = drive.findTaggedFolder ? await drive.findTaggedFolder(REVIEWED_FOLDER[1], parent) : null;
    if (!f) f = await drive.createFolder(REVIEWED_FOLDER[0], parent, REVIEWED_FOLDER[1]);
    return f.id;
  })().catch(e => { reviewedMemo = null; throw e }));

  // Applies one folder's waiting changes and keeps that folder's access record (project folder: "access"; review folder:
  // "reviewAccess"; its 01 UNREVIEWED: "uploadAccess").
  const applyTarget = async (t, changes) => {
    const pid = project().id, rec = S[t.key];
    const people = { ...((rec && rec.people) || {}) }, now = new Date().toISOString();
    const msg = t.key === "access" ? `${user().name || "The project owner"} shared the "${project().name || "project"}" folder with you in ALSO Project Assistant.`
      : `${user().name || "The project owner"} shared the "${project().name || "project"}" review folder with you in ALSO Project Assistant.`;
    let done = 0, failed = 0, authLost = null;
    for (const c of changes) {
      if (authLost) break;
      const prev = people[c.uid] || {}, keep = prev.override ? { override: prev.override } : {};
      try {
        if (c.type === "forget") { delete people[c.uid]; continue }
        if (c.type === "remove") {
          try { await drive.removePermission(t.folderId, c.permissionId) } catch (e) { if (e.code !== "not-found") throw e }
          if (c.replace) people[c.uid] = { ...keep }; else delete people[c.uid];
          done++; continue;
        }
        if (c.type === "role") {
          try { await drive.updatePermission(t.folderId, c.permissionId, c.role); people[c.uid] = { ...keep, email: c.email, role: c.role, permissionId: c.permissionId, state: "shared", updatedAt: now }; done++; continue }
          catch (e) { if (e.code !== "not-found") throw e } // removed by hand in Drive: share again below
        }
        const perm = await drive.addPermission(t.folderId, c.email, c.role, msg);
        people[c.uid] = { ...keep, email: c.email, role: c.role, permissionId: (perm && perm.id) || "", state: "shared", updatedAt: now };
        done++;
      } catch (e) {
        if (e.code === "auth") { authLost = e; break }
        failed++;
        people[c.uid] = { ...keep, email: c.email || prev.email || "", role: c.role || prev.role || "", permissionId: prev.permissionId || "",
          state: e.code === "no-google-account" ? "needs-google-account" : "failed", error: String(e.code || "other"), updatedAt: now };
      }
    }
    S[t.key] = { people };
    await data.saveAccess(pid, people, t.key);
    if (authLost) throw authLost;
    return { done, failed };
  };

  const api = {
    get state() { return S },
    configured: () => drive.configured(),
    pickerReady: () => drive.pickerConfigured(),
    connected: () => drive.connected(),
    connectedEmail: () => drive.connectedEmail(),
    folder: () => S.config,
    hasFolder: () => !!(S.config && S.config.folderId),
    // Browse the active project's shared root OR its dedicated sibling Document Archive folder.
    // Never reuse allowedParents(): it also includes the separate review and personal submission folders.
    async browseProjectFolder(folderId = (S.config && S.config.folderId)) {
      if (!S.config || !S.config.folderId) fail("no-folder");
      if (!folderId) fail("outside-folder");
      await ensureConnected();
      const rootId = S.config.folderId;
      const arId = archiveFolderId();
      const targetId = String(folderId);
      const isSiblingArchive = !!(arId && targetId === arId && (!S.config.subfolders || !S.config.subfolders[arId]));
      const baseRootId = isSiblingArchive ? arId : rootId;
      let root;
      try {
        root = await drive.getFile(baseRootId);
      } catch (e) {
        // A Drive folder shared directly with this member may not yet be in drive.file's per-file allowlist.
        // Ask the member to confirm this exact project folder in Google Picker; never broaden the OAuth scope.
        if (!e || (e.code !== "no-access" && e.code !== "not-found")) throw e;
        const confirmed = await api.grantFolder(baseRootId);
        if (!confirmed) throw e;
        root = await drive.getFile(baseRootId);
      }
      if (root.trashed || root.mimeType !== "application/vnd.google-apps.folder") fail("outside-folder");
      const cache = new Map([[baseRootId, root]]);
      // Verify a live folder ancestry path to this project's root (or sibling Archive). A caller-supplied ID is never trusted.
      async function reachesProjectRoot(id, visiting, depth) {
        if (id === baseRootId) return true;
        if (depth > 40 || visiting.has(id)) return false;
        let node = cache.get(id);
        if (!node) {
          try { node = await drive.getFile(id); }
          catch (e) { if (e && e.code === "auth") throw e; return false; }
          cache.set(id, node);
        }
        if (!node || node.trashed || node.mimeType !== "application/vnd.google-apps.folder") return false;
        const parents = (node.parents || []).filter(Boolean);
        if (!parents.length) return false;
        const nextVisiting = new Set(visiting); nextVisiting.add(id);
        for (const parentId of parents) {
          if (parentId === baseRootId) return true;
          if (await reachesProjectRoot(parentId, nextVisiting, depth + 1)) return true;
        }
        return false;
      }
      if (!(await reachesProjectRoot(targetId, new Set(), 0))) fail("outside-folder");
      const items = await drive.listFolderContents(targetId);
      return {
        folder: targetId === baseRootId ? root : await drive.getFile(targetId),
        rootId,
        items: (items || []).filter(item =>
          !item.trashed &&
          (item.parents || []).includes(targetId)
        ).sort((a, b) => {
          const af = a.mimeType === "application/vnd.google-apps.folder" ? 0 : 1;
          const bf = b.mimeType === "application/vnd.google-apps.folder" ? 0 : 1;
          return af - bf || String(a.name || "").localeCompare(String(b.name || ""));
        })
      };
    },
    // Download any file inside the active project's shared folder tree (validated against the live project root).
    async downloadProjectFile(fileId) {
      if (!S.config || !S.config.folderId) fail("no-folder");
      await ensureConnected();
      const file = await drive.getFile(fileId);
      if (!file || file.trashed) fail("trashed");
      if (file.mimeType === "application/vnd.google-apps.folder") fail("folder-picked");
      if (GOOGLE_NATIVE.test(file.mimeType || "")) fail("google-native");
      const parents = (file.parents || []).filter(Boolean);
      let inside = false;
      for (const pid of parents) {
        try { await api.browseProjectFolder(pid); inside = true; break; }
        catch (e) { if (e && e.code === "auth") throw e; }
      }
      if (!inside) fail("outside-folder");
      const bytes = await drive.download(file.id);
      return { file, bytes };
    },
    // Register an unregistered file from the active project's shared folder tree into the submission workflow.
    async registerProjectFile(fileId, o = {}) {
      if (!canRegister()) fail("not-contributor");
      const { file: source, bytes } = await api.downloadProjectFile(fileId);
      const blob = new Blob([bytes], { type: source.mimeType || "application/octet-stream" });
      let uploadName = (o && o.name) || source.name || "Document";
      if (!o || !o.name) {
        if (o && o.rev) uploadName = revName(uploadName, { rev: o.rev });
        if (o && o.code) uploadName = applyFolderSignature(uploadName, o.code);
      }
      try { Object.defineProperty(blob, "name", { value: uploadName }); } catch (_) {}
      const destination = reviewReady() ? review().unreviewedId : (await api.ensureSubmitFolder()).sharedId;
      const copy = await drive.upload(blob, destination, uploadName);
      const file = await drive.getFile(copy.id);
      return { file, bytes };
    },
    // Create a child folder only inside the active project's shared folder tree. Owner/Admin are Editors;
    // Contributors, Members and Viewers cannot create folders.
    async createProjectSubfolder(name, parentId = (S.config && S.config.folderId)) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !parentId) fail("no-folder");
      const clean = String(name || "").trim();
      if (!clean || clean.length > 100 || /[\\/]/.test(clean)) fail("bad-folder-name");
      await api.browseProjectFolder(parentId); // validates that the target is a live descendant of this project's root
      return drive.createFolder(clean, parentId);
    },

    // Working folders defined by Owner/Admin: { [driveFolderId]: { path, code } }.
    workingFolders: () => (S.config && S.config.workingFolders && typeof S.config.workingFolders === "object") ? S.config.workingFolders : {},
    hasWorkingFolders: () => Object.keys((S.config && S.config.workingFolders) || {}).length > 0,
    workingFolderFor: id => {
      const wf = (S.config && S.config.workingFolders) || {};
      return (id && wf[id]) ? { id, ...wf[id] } : null;
    },
    isSystemFolder: id => {
      if (!S.config || !id) return false;
      const st = S.config.stages || {};
      return id === S.config.folderId || id === st.published || id === st.archive;
    },
    // Owner or Admin prepares/adds defined working folders inside the project's shared folder tree.
    // Reuses any existing child folder with the same name so running twice never creates duplicates.
    async prepareWorkingFolders(blueprint) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !S.config.folderId) fail("no-folder");
      const items = cleanBlueprint(blueprint);
      if (!items.length) fail("bad-folder-name");
      await ensureConnected();
      const rootId = S.config.folderId;
      const wf = await api._freshWf();
      const childCache = new Map();
      const childrenOf = async pid => {
        if (!childCache.has(pid)) {
          const list = drive.listFolderContents ? await drive.listFolderContents(pid).catch(() => []) : [];
          childCache.set(pid, (list || []).filter(x => !x.trashed && x.mimeType === "application/vnd.google-apps.folder"));
        }
        return childCache.get(pid);
      };
      const ensureChild = async (pid, seg) => {
        const list = await childrenOf(pid);
        const found = list.find(x => String(x.name || "").trim().toLowerCase() === seg.toLowerCase());
        if (found) return found.id;
        const created = await drive.createFolder(seg, pid);
        list.push({ id: created.id, name: seg, mimeType: "application/vnd.google-apps.folder", parents: [pid] });
        return created.id;
      };
      for (const item of items) {
        const segs = item.path.split("/");
        let cur = rootId;
        for (const seg of segs) cur = await ensureChild(cur, seg);
        wf[cur] = { path: item.path, code: normalizeFolderCode(item.code) || makeFolderCode(item.path) };
      }
      return api._saveWf(wf);
    },

    // Helper: fetch latest workingFolders from Firestore before mutating so concurrent Owner/Admin edits never overwrite each other.
    async _freshWf() {
      const latest = data.getConfig ? await data.getConfig(project().id).catch(() => null) : null;
      if (latest && latest.workingFolders && typeof latest.workingFolders === "object") {
        S.config = { ...S.config, workingFolders: latest.workingFolders };
      }
      return { ...((S.config && S.config.workingFolders) || {}) };
    },
    // Helper: persist updated workingFolders map (Owner or Admin).
    async _saveWf(wf) {
      S.config = { ...S.config, workingFolders: wf };
      if (data.saveWorkingFolders) await data.saveWorkingFolders(project().id, wf);
      else if (isOwner()) await data.saveConfig(project().id, S.config);
      return wf;
    },
    // Helper: derive live slash-separated path relative to the project root for a Drive folder ID.
    async _liveFolderPath(folderId) {
      const rootId = S.config && S.config.folderId;
      if (!rootId || folderId === rootId) return "";
      const wf = (S.config && S.config.workingFolders) || {};
      if (wf[folderId] && wf[folderId].path) return wf[folderId].path;
      const segs = [], seen = new Set();
      let cur = folderId, depth = 0;
      while (cur && cur !== rootId && depth < 12 && !seen.has(cur)) {
        seen.add(cur); depth++;
        const node = await drive.getFile(cur);
        if (!node || node.trashed) break;
        segs.unshift(String(node.name || "").trim());
        const pid = (node.parents || [])[0] || "";
        if (pid && wf[pid] && wf[pid].path) { segs.unshift(wf[pid].path); break; }
        cur = pid;
      }
      return segs.filter(Boolean).join("/");
    },

    // Owner or Admin: create a new CDE working folder inside the currently open folder (root or nested subfolder).
    async createWorkingFolder(name, { parentId = "", code = "" } = {}) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !S.config.folderId) fail("no-folder");
      const clean = String(name || "").trim().replace(/\s+/g, " ");
      if (!clean || clean.length > 80 || /[\\/]/.test(clean) || clean === "." || clean === "..") fail("bad-folder-name");
      const targetParent = parentId || S.config.folderId;
      const st = S.config.stages || {};
      if (targetParent === st.published || targetParent === st.archive) fail("system-folder");
      await api.browseProjectFolder(targetParent); // validates ancestry to active project root
      const created = await drive.createFolder(clean, targetParent);
      const parentPath = targetParent === S.config.folderId ? "" : await api._liveFolderPath(targetParent);
      const fullPath = parentPath ? (parentPath + "/" + clean) : clean;
      const normCode = normalizeFolderCode(code) || makeFolderCode(fullPath);
      const wf = { ...(await api._freshWf()), [created.id]: { path: fullPath, code: normCode } };
      await api._saveWf(wf);
      return { folder: created, id: created.id, path: fullPath, code: normCode };
    },

    // Owner or Admin: adopt an untracked Drive folder inside the project root as an official CDE working folder.
    async adoptWorkingFolder(folderId, { code = "" } = {}) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !S.config.folderId || !folderId) fail("no-folder");
      if (api.isSystemFolder(folderId)) fail("system-folder");
      await api.browseProjectFolder(folderId);
      const fullPath = await api._liveFolderPath(folderId);
      if (!fullPath) fail("bad-folder-name");
      const normCode = normalizeFolderCode(code) || makeFolderCode(fullPath);
      const wf = { ...(await api._freshWf()), [folderId]: { path: fullPath, code: normCode } };
      await api._saveWf(wf);
      return { id: folderId, path: fullPath, code: normCode };
    },

    // Owner or Admin: import & batch-register folders created/copied outside ALSO (e.g. via Windows Explorer or Drive web).
    // Under Google's privacy-safe drive.file scope, selecting folders once in Google Picker grants ALSO access to them.
    async importDriveFolders({ parentId = "", onPicked = null, onProgress = null } = {}) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !S.config.folderId) fail("no-folder");
      await ensureConnected();
      const startId = parentId || S.config.folderId;
      const picked = await drive.pick({
        folderId: startId, selectFolder: true, multi: true, foldersOnly: true, lang: lang(),
        title: lang() === "id" ? "Pilih satu atau beberapa folder Drive untuk didaftarkan ke CDE" : "Select one or more Drive folders to register in CDE"
      });
      if (!picked || !picked.length) return { imported: [], skippedOutside: [] };
      const folderPicks = picked.filter(item => item && item.id && (!item.mimeType || item.mimeType === "application/vnd.google-apps.folder"));
      if (!folderPicks.length) return { imported: [], skippedOutside: [] };
      if (typeof onPicked === "function") { try { onPicked(folderPicks.length); } catch (_) {} }
      const wf = await api._freshWf();
      const imported = [], skippedOutside = [], visited = new Set();
      const walkAndRegister = async (fid, depth) => {
        if (!fid || visited.has(fid) || depth > 6) return;
        visited.add(fid);
        if (api.isSystemFolder(fid)) return;
        let listing;
        try { listing = await api.browseProjectFolder(fid); }
        catch (e) {
          if (e && e.code === "auth") throw e;
          if (depth === 0) skippedOutside.push(fid);
          return;
        }
        const fullPath = await api._liveFolderPath(fid);
        if (fullPath) {
          const code = (wf[fid] && wf[fid].code) || makeFolderCode(fullPath);
          wf[fid] = { path: fullPath, code };
          imported.push({ id: fid, path: fullPath, code });
        }
        const subFolders = ((listing && listing.items) || []).filter(x => x && !x.trashed && x.mimeType === "application/vnd.google-apps.folder");
        for (const sub of subFolders) await walkAndRegister(sub.id, depth + 1);
      };
      for (let i = 0; i < folderPicks.length; i++) {
        const item = folderPicks[i];
        if (typeof onProgress === "function") { try { onProgress(i + 1, folderPicks.length, item.name || ""); } catch (_) {} }
        await walkAndRegister(item.id, 0);
      }
      if (imported.length) await api._saveWf(wf);
      return { imported, skippedOutside };
    },

    // Owner or Admin: clone a folder's entire subfolder tree into another destination folder inside the active project
    // and automatically register every cloned folder as a CDE working folder with fresh destination-based codes.
    async copyWorkingFolderStructure(sourceFolderId, destParentId, { onProgress = null } = {}) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !S.config.folderId || !sourceFolderId || !destParentId) fail("no-folder");
      const st = S.config.stages || {};
      if (destParentId === st.published || destParentId === st.archive) fail("system-folder");
      if (sourceFolderId === destParentId) fail("bad-folder-move");
      await ensureConnected();
      await api.browseProjectFolder(sourceFolderId);
      await api.browseProjectFolder(destParentId);
      // Cycle check: destination cannot be inside source
      let walk = destParentId, depth = 0;
      const seen = new Set();
      while (walk && walk !== S.config.folderId && depth < 40 && !seen.has(walk)) {
        if (walk === sourceFolderId) fail("bad-folder-move");
        seen.add(walk); depth++;
        const node = await drive.getFile(walk);
        walk = (node && node.parents && node.parents[0]) || "";
      }
      const wf = await api._freshWf();
      const relSet = new Set();
      // 1. Collect subfolders visible in Drive under sourceFolderId
      const collectDrive = async (fid, prefix, level) => {
        if (level > 6) return;
        const list = drive.listFolderContents ? await drive.listFolderContents(fid).catch(() => []) : [];
        const subs = (list || []).filter(x => x && !x.trashed && x.mimeType === "application/vnd.google-apps.folder" && !api.isSystemFolder(x.id));
        for (const sub of subs) {
          const cleanName = String(sub.name || "").trim();
          if (!cleanName) continue;
          const rel = prefix ? (prefix + "/" + cleanName) : cleanName;
          relSet.add(rel);
          await collectDrive(sub.id, rel, level + 1);
        }
      };
      await collectDrive(sourceFolderId, "", 0);
      // 2. Also include any registered workingFolder descendants under sourceFolderId's path
      const srcPath = sourceFolderId === S.config.folderId ? "" : await api._liveFolderPath(sourceFolderId);
      if (srcPath) {
        const pre = srcPath + "/";
        for (const v of Object.values(wf)) {
          if (v && typeof v.path === "string" && v.path.startsWith(pre)) {
            const rel = v.path.slice(pre.length);
            if (rel) relSet.add(rel);
          }
        }
      }
      const relPaths = Array.from(relSet).sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
      if (!relPaths.length) return { createdCount: 0, reusedCount: 0, total: 0, copiedPaths: [] };
      const destBasePath = destParentId === S.config.folderId ? "" : await api._liveFolderPath(destParentId);
      const childCache = new Map();
      const childrenOf = async pid => {
        if (!childCache.has(pid)) {
          const list = drive.listFolderContents ? await drive.listFolderContents(pid).catch(() => []) : [];
          childCache.set(pid, (list || []).filter(x => x && !x.trashed && x.mimeType === "application/vnd.google-apps.folder"));
        }
        return childCache.get(pid);
      };
      let createdCount = 0, reusedCount = 0;
      const copiedPaths = [];
      for (let rIdx = 0; rIdx < relPaths.length; rIdx++) {
        const rel = relPaths[rIdx];
        if (typeof onProgress === "function") { try { onProgress(rIdx + 1, relPaths.length, rel); } catch (_) {} }
        const segs = rel.split("/").filter(Boolean);
        let curId = destParentId;
        let curPath = destBasePath;
        for (let i = 0; i < segs.length; i++) {
          const seg = segs[i];
          curPath = curPath ? (curPath + "/" + seg) : seg;
          const list = await childrenOf(curId);
          const found = list.find(x => String(x.name || "").trim().toLowerCase() === seg.toLowerCase());
          if (found) {
            curId = found.id;
            if (i === segs.length - 1) reusedCount++;
          } else {
            const created = await drive.createFolder(seg, curId);
            list.push({ id: created.id, name: seg, mimeType: "application/vnd.google-apps.folder", parents: [curId] });
            curId = created.id;
            if (i === segs.length - 1) createdCount++;
          }
          if (!wf[curId]) {
            wf[curId] = { path: curPath, code: makeFolderCode(curPath) };
          }
        }
        copiedPaths.push(curPath);
      }
      await api._saveWf(wf);
      return { createdCount, reusedCount, total: copiedPaths.length, copiedPaths };
    },

    // Owner or Admin: rename a working folder and/or update its folder signature code (cascades child paths; immutable IDs keep documents bound).
    async renameWorkingFolder(folderId, { name = "", code = "" } = {}) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !S.config.folderId || !folderId) fail("no-folder");
      if (api.isSystemFolder(folderId)) fail("system-folder");
      const { folder } = await api.browseProjectFolder(folderId);
      const clean = name ? String(name).trim().replace(/\s+/g, " ") : String(folder.name || "").trim();
      if (!clean || clean.length > 80 || /[\\/]/.test(clean) || clean === "." || clean === "..") fail("bad-folder-name");
      if (clean !== folder.name && drive.renameFile) await drive.renameFile(folderId, clean);
      const wf = await api._freshWf();
      const oldEntry = wf[folderId];
      const oldPath = oldEntry ? oldEntry.path : await api._liveFolderPath(folderId);
      const parts = oldPath ? oldPath.split("/") : [clean];
      parts[parts.length - 1] = clean;
      const newPath = parts.join("/");
      const newCode = normalizeFolderCode(code) || (oldEntry && oldEntry.code) || makeFolderCode(newPath);
      if (oldEntry || code) wf[folderId] = { path: newPath, code: newCode };
      if (oldPath && oldPath !== newPath) {
        const oldPrefix = oldPath + "/";
        for (const [k, v] of Object.entries(wf)) {
          if (k !== folderId && v && typeof v.path === "string" && v.path.startsWith(oldPrefix)) {
            wf[k] = { ...v, path: newPath + "/" + v.path.slice(oldPrefix.length) };
          }
        }
      }
      await api._saveWf(wf);
      return { id: folderId, name: clean, path: newPath, code: newCode };
    },

    // Owner: keep the project's parent Google Drive folders (main, - REVIEW, - ARCHIVE) in sync with the exact project name.
    // Preserves the existing YYMMDD creation prefix when present so chronological sorting never jumps.
    async syncProjectFolderNames(nameOverride = "") {
      if (!isOwner() || !S.config || !S.config.folderId || !drive.connected() || !drive.renameFile) {
        return { renamed: false, folderName: (S.config && S.config.folderName) || "" };
      }
      const p = project() || {};
      const rawName = String(nameOverride || p.name || "").trim();
      if (!rawName) return { renamed: false, folderName: S.config.folderName || "" };
      const curName = String(S.config.folderName || "").trim();
      const existingStamp = curName.match(/^(\d{6})\s+/);
      const stamp = existingStamp ? existingStamp[1] : dateStampYYMMDD(p.createdAt);
      const clean = projectBaseParts(rawName, p.createdAt).clean;
      const wantedMain = (stamp + " " + FOLDER_PREFIX + clean).slice(0, 200);
      const wantedReview = (stamp + " " + FOLDER_PREFIX + clean + " - REVIEW").slice(0, 200);
      const wantedArchive = (stamp + " " + FOLDER_PREFIX + clean + " - ARCHIVE").slice(0, 200);
      if (curName === wantedMain) return { renamed: false, folderName: wantedMain };
      await drive.renameFile(S.config.folderId, wantedMain);
      if (S.config.review && S.config.review.folderId) {
        try { await drive.renameFile(S.config.review.folderId, wantedReview); }
        catch (e) { if (e && e.code === "auth") throw e; console.warn("ALSO rename review folder:", e && e.code || e); }
      }
      const arId = S.config.stages && S.config.stages.archive;
      const arIsLegacyChild = !!(arId && S.config.subfolders && S.config.subfolders[arId]);
      if (arId && !arIsLegacyChild) {
        try { await drive.renameFile(arId, wantedArchive); }
        catch (e) { if (e && e.code === "auth") throw e; console.warn("ALSO rename archive folder:", e && e.code || e); }
      }
      S.config = { ...S.config, folderName: wantedMain };
      await data.saveConfig(p.id, S.config);
      return { renamed: true, folderName: wantedMain, reviewFolderName: wantedReview, archiveFolderName: wantedArchive };
    },

    // Owner or Admin: move a folder to another parent folder inside the active project root (with cycle protection).
    async moveWorkingFolder(folderId, destParentId) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !S.config.folderId || !folderId || !destParentId) fail("no-folder");
      if (api.isSystemFolder(folderId)) fail("system-folder");
      const st = S.config.stages || {};
      if (destParentId === st.published || destParentId === st.archive) fail("system-folder");
      if (folderId === destParentId) fail("bad-folder-move");
      const { folder } = await api.browseProjectFolder(folderId);
      await api.browseProjectFolder(destParentId);
      // Cycle check: ensure destParentId is not a descendant of folderId
      let walk = destParentId, depth = 0;
      const seen = new Set();
      while (walk && walk !== S.config.folderId && depth < 40 && !seen.has(walk)) {
        if (walk === folderId) fail("bad-folder-move");
        seen.add(walk); depth++;
        const node = await drive.getFile(walk);
        walk = (node && node.parents && node.parents[0]) || "";
      }
      const oldParent = (folder.parents || [])[0] || "";
      const wf = await api._freshWf();
      const oldPath = (wf[folderId] && wf[folderId].path) || await api._liveFolderPath(folderId);
      if (oldParent !== destParentId) await drive.moveFile(folderId, destParentId, oldParent);
      const destPath = destParentId === S.config.folderId ? "" : await api._liveFolderPath(destParentId);
      const newPath = destPath ? (destPath + "/" + folder.name) : folder.name;
      if (wf[folderId]) wf[folderId] = { ...wf[folderId], path: newPath };
      if (oldPath && oldPath !== newPath) {
        const oldPrefix = oldPath + "/";
        for (const [k, v] of Object.entries(wf)) {
          if (k !== folderId && v && typeof v.path === "string" && v.path.startsWith(oldPrefix)) {
            wf[k] = { ...v, path: newPath + "/" + v.path.slice(oldPrefix.length) };
          }
        }
      }
      await api._saveWf(wf);
      return { id: folderId, parentId: destParentId, path: newPath };
    },

    // Owner or Admin: safe-delete an empty folder (moves to Drive Trash; blocked if any child item or bound document exists).
    async deleteWorkingFolder(folderId, { registeredDocs = [] } = {}) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !S.config.folderId || !folderId) fail("no-folder");
      if (api.isSystemFolder(folderId)) fail("system-folder");
      const { items } = await api.browseProjectFolder(folderId);
      if (items && items.length) fail("folder-not-empty");
      const wf = await api._freshWf();
      const oldPath = (wf[folderId] && wf[folderId].path) || "";
      const boundIds = new Set([folderId]);
      if (oldPath) {
        const pre = oldPath + "/";
        for (const [k, v] of Object.entries(wf)) if (v && v.path && v.path.startsWith(pre)) boundIds.add(k);
      }
      if ((registeredDocs || []).some(d => d && d.sourceFolderId && boundIds.has(d.sourceFolderId))) fail("folder-not-empty");
      if (drive.trashFile) await drive.trashFile(folderId);
      delete wf[folderId];
      await api._saveWf(wf);
      return { deleted: true, id: folderId };
    },

    // Owner or Admin: move an unregistered/misplaced file inside the active project folder tree.
    async moveProjectFile(fileId, destFolderId) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !S.config.folderId || !fileId || !destFolderId) fail("no-folder");
      const st = S.config.stages || {};
      if (destFolderId === st.published || destFolderId === st.archive) fail("system-folder");
      await ensureConnected();
      const file = await drive.getFile(fileId);
      if (!file || file.trashed) fail("trashed");
      if (file.mimeType === "application/vnd.google-apps.folder") fail("folder-picked");
      const oldParent = (file.parents || [])[0] || "";
      await api.browseProjectFolder(oldParent);
      await api.browseProjectFolder(destFolderId);
      if (oldParent !== destFolderId) await drive.moveFile(fileId, destFolderId, oldParent);
      return { id: fileId, parentId: destFolderId };
    },

    // Owner or Admin: move an accidental UNREGISTERED file inside the project folder to Google Drive Trash.
    // Never trashes a file referenced by any Document Register entry.
    async trashUnregisteredFile(fileId, { registeredDocs = [] } = {}) {
      if (!isManager()) fail("not-manager");
      if (!S.config || !S.config.folderId || !fileId) fail("no-folder");
      if ((registeredDocs || []).some(d => d && (d.driveFileId === fileId || d.reviewedFileId === fileId || d.publishedFileId === fileId))) fail("file-registered");
      await ensureConnected();
      const file = await drive.getFile(fileId);
      if (!file || file.trashed) fail("trashed");
      if (file.mimeType === "application/vnd.google-apps.folder") fail("folder-picked");
      const oldParent = (file.parents || [])[0] || "";
      await api.browseProjectFolder(oldParent);
      if (drive.trashFile) await drive.trashFile(fileId);
      return { trashed: true, id: fileId };
    },

    pending: () => isManager() && S.config ? pendingChanges(project(), S.access).filter(c => c.type !== "forget") : [],
    // Every waiting change, the review folder's included.
    pendingAll: () => isManager() && S.config ? targets().flatMap(t => pendingChanges(project(), S[t.key], t.want).filter(c => c.type !== "forget").map(c => ({ ...c, target: t.key }))) : [],
    reviewFolder: () => review(),
    reviewReady: () => reviewReady(),
    myAccess: () => (S.access && S.access.people && S.access.people[user().uid]) || null,
    // A member is verified only when the persisted Drive permission matches their current project email and role.
    myAccessVerified: () => {
      const uid=user().uid,p=project(),roleNow=role(),rec=(S.access&&S.access.people&&S.access.people[uid])||{};
      const email=normEmail(p.memberInfo&&p.memberInfo[uid]&&p.memberInfo[uid].email),expected=wantedDriveRole(roleNow,rec.override);
      return !!(S.config&&email&&expected&&rec.state==="shared"&&rec.email===email&&rec.role===expected);
    },
    accessSummary: () => {
      if(!S.loaded)return {loaded:false,configured:!!S.config,pending:0,blocked:0,total:0};
      const p=project(),roles=p.roles||{},info=p.memberInfo||{},people=(S.access&&S.access.people)||{};
      let pending=0,blocked=0;
      for(const [uid,r] of Object.entries(roles)){
        if(r==="owner")continue;
        const rec=people[uid]||{},email=normEmail(info[uid]&&info[uid].email),expected=wantedDriveRole(r,rec.override);
        if(!expected)continue;
        if(!S.config||!email){pending++;continue}
        if(rec.state==="needs-google-account"&&rec.email===email&&rec.role===expected){blocked++;continue}
        if(!(rec.state==="shared"&&rec.email===email&&rec.role===expected))pending++;
      }
      const revocations=new Set();
      if(S.config)for(const target of targets())for(const change of pendingChanges(p,S[target.key],target.want))if(change.type==="remove")revocations.add(change.uid);
      return {loaded:true,configured:!!S.config,pending,blocked,revocations:revocations.size,total:pending+blocked+revocations.size};
    },
    requests: () => S.requests.slice(),
    myRequest: () => S.myRequest,

    async load() {
      // Never retain a Google Drive token that belongs to another/previously signed-out account.
      if (drive.connected() && accountMismatch()) {
        try { await drive.disconnect(); } catch (_) {}
      }
      const pid = project().id; if (!pid) return S;
      S.config = await data.getConfig(pid).catch(() => null);
      if (S.config && role()) S.access = await data.getAccess(pid).catch(() => null);
      if (S.config && S.config.review && role()) {
        S.reviewAccess = await data.getAccess(pid, "reviewAccess").catch(() => null);
        S.uploadAccess = await data.getAccess(pid, "uploadAccess").catch(() => null);
      }
      if (S.config && S.config.stages && S.config.stages.archive && role()) {
        S.archiveAccess = await data.getAccess(pid, "archiveAccess").catch(() => null);
      }
      if (role() && data.getSubmitFolder) S.mySubmit = await data.getSubmitFolder(pid, user().uid).catch(() => null);
      if (isManager()) S.requests = await data.listRequests(pid).catch(() => []);
      else if (role()) S.myRequest = await data.getMyRequest(pid, user().uid).catch(() => null);
      S.loaded = true;
      if (typeof window !== "undefined") window.dispatchEvent(new window.Event("also-drive-state"));
      return S;
    },

    // One tap for the owner: connect Drive (Google's Allow screen the first time), create "YYMMDD ALSO - <project>" +
    // sibling "- ARCHIVE" and "- REVIEW" folders, keep the link on the project, and share with everyone in the project.
    async setupFolder() {
      if (!isOwner()) fail("not-owner");
      await ensureConnected();
      if (!S.config) {
        const p = project(), name = folderNameFor(p.name, p.createdAt);
        const f = await drive.createFolder(name, await projectsFolder());
        S.config = { folderId: f.id, folderLink: f.webViewLink || ("https://drive.google.com/drive/folders/" + f.id), folderName: name,
          ownerUid: user().uid, ownerEmail: normEmail(drive.connectedEmail() || user().email), ...(await makeStages(f.id, p)) };
        await data.saveConfig(p.id, S.config);
        S.access = { people: {} };
        S.archiveAccess = { people: {} };
        try { await data.setFolderLink(S.config.folderLink) } catch (e) { /* the old pasted-link field is only for older pages */ }
        // Provision the Owner's defined working folders (from template or Custom Project) automatically.
        if (Array.isArray(p.folderBlueprint) && p.folderBlueprint.length) {
          try { await api.prepareWorkingFolders(p.folderBlueprint) } catch (e) { if (e && e.code === "auth") throw e; console.warn("ALSO working folders:", e && e.code || e) }
        }
      }
      if (!review()) await makeReview();
      const result = await api.applyPending({ interactive: false });
      return { config: S.config, ...result };
    },

    // The folder was deleted for good in Drive: make a new one and share it again with everyone.
    async recreateFolder() {
      if (!isOwner()) fail("not-owner");
      await ensureConnected();
      const p = project(), name = folderNameFor(p.name, p.createdAt), f = await drive.createFolder(name, await projectsFolder());
      S.config = { ...(S.config || {}), folderId: f.id, folderLink: f.webViewLink || ("https://drive.google.com/drive/folders/" + f.id), folderName: name,
        ownerUid: user().uid, ownerEmail: normEmail(drive.connectedEmail() || user().email), ...(await makeStages(f.id, p)) };
      await data.saveConfig(p.id, S.config);
      const keep = {}; Object.entries((S.access && S.access.people) || {}).forEach(([uid, x]) => { if (x && x.override) keep[uid] = { override: x.override } });
      S.access = { people: keep };
      S.archiveAccess = { people: {} };
      await data.saveAccess(p.id, keep);
      try { await data.setFolderLink(S.config.folderLink) } catch (e) {}
      return api.applyPending({ interactive: false });
    },

    // Applies waiting Google Drive permission changes. Only the Project Owner may execute sharing;
    // Admins can invite members and view status but cannot provision, downgrade or revoke Drive access.
    // Without the Owner's Drive connection this waits for an explicit Owner tap.
    // Returns {done, failed, waiting, needsTap}.
    async applyPending({ interactive = false } = {}) {
      if (!isOwner()) fail("not-owner");
      if (!S.config) fail("no-folder");
      const list = targets().map(t => ({ t, changes: pendingChanges(project(), S[t.key], t.want) })).filter(x => x.changes.length);
      if (!list.length) return { done: 0, failed: 0, waiting: 0, needsTap: false };
      if (!drive.connected()) {
        if (!interactive) return { done: 0, failed: 0, waiting: list.reduce((n, x) => n + x.changes.filter(c => c.type !== "forget").length, 0), needsTap: true };
        await ensureConnected();
      }
      let done = 0, failed = 0;
      for (const { t, changes } of list) { const r = await applyTarget(t, changes); done += r.done; failed += r.failed }
      if (typeof window !== "undefined") window.dispatchEvent(new window.Event("also-drive-state"));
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

    // This person's submissions folder in their own Drive ("ALSO - <project> - SUBMISSIONS", 01 WIP and 02 SHARED),
    // made on the first submission. 02 SHARED is shared view-only with the Owner and the Admins (checked on every
    // submission, so a new Admin is added). Returns the record.
    async ensureSubmitFolder() {
      if (!canRegister()) fail("not-contributor");
      if (!S.config) fail("no-folder");
      await ensureConnected();
      const pid = project().id;
      let rec = S.mySubmit;
      if (rec && rec.sharedId) { try { const f = await drive.getFile(rec.sharedId); if (f.trashed) rec = null } catch (e) { if (e.code === "auth") throw e; if (e.code === "not-found") rec = null } }
      if (!rec || !rec.sharedId) {
        const root = await drive.createFolder(submitFolderNameFor(project().name, user().name, project().createdAt), await projectsFolder());
        rec = { folderId: root.id, folderLink: root.webViewLink || ("https://drive.google.com/drive/folders/" + root.id), ownerEmail: normEmail(drive.connectedEmail() || user().email), sharedWith: [] };
        for (const [key, label] of SUBMIT_FOLDERS) { const sub = await drive.createFolder(label, root.id); rec[key + "Id"] = sub.id }
      }
      const added = await shareSubmissions(rec);
      if (!S.mySubmit || added || S.mySubmit.sharedId !== rec.sharedId) await data.saveSubmitFolder(pid, rec);
      S.mySubmit = rec;
      return rec;
    },

    // Keeps this person's 02 SHARED shared with everyone who should see submissions (a new Admin or Contributor gets
    // access the next time the submitter opens ALSO, not only with the next submission). Runs only when Drive is already
    // connected with the right account (no Google window opens by itself). Returns the number of people added.
    async syncSubmissionSharing() {
      if (!canRegister() || !S.mySubmit || !S.mySubmit.sharedId || !drive.connected() || accountMismatch()) return 0;
      const added = await shareSubmissions(S.mySubmit);
      if (added) await data.saveSubmitFolder(project().id, S.mySubmit);
      return added;
    },

    // Tidy legacy Drive folders safely when the Owner connects:
    // 1. Move loose My Drive folders into My Drive / ALSO / ALSO PROJECT ASSISTANT.
    // 2. Migrate legacy in-project "04 ARCHIVE" out into one clean sibling "YYMMDD ALSO - <project> - ARCHIVE" folder.
    // 3. Trash empty legacy "03 PUBLISHED" folder (leaving it safely untouched if any legacy file still lives inside).
    async tidyFolders() {
      if (!drive.connected()) return { moved: 0, migratedArchive: false, removedEmptyPublished: false };
      let moved = 0, migratedArchive = false, removedEmptyPublished = false;
      if (drive.rootFolderId && drive.findTaggedFolder) {
        const mine = [];
        if (isOwner() && S.config && S.config.folderId) mine.push(S.config.folderId);
        if (S.mySubmit && S.mySubmit.folderId) mine.push(S.mySubmit.folderId);
        if (mine.length) {
          const root = await drive.rootFolderId();
          for (const id of mine) {
            try {
              const f = await drive.getFile(id);
              if (!root || f.trashed || !(f.parents || []).includes(root)) continue;
              await drive.moveFile(id, await projectsFolder(), root); moved++;
            } catch (e) { if (e.code === "auth") throw e }
          }
        }
      }
      if (isOwner() && S.config && S.config.folderId && S.config.stages) {
        let configChanged = false;
        const nextStages = { ...S.config.stages };
        const nextSubs = { ...(S.config.subfolders || {}) };
        // 2. Migrate legacy "04 ARCHIVE" sitting inside the deliverable folder out to a sibling "- ARCHIVE" folder
        const oldArId = nextStages.archive;
        if (oldArId && nextSubs[oldArId]) {
          try {
            const oldAr = await drive.getFile(oldArId);
            if (oldAr && !oldAr.trashed && (oldAr.parents || []).includes(S.config.folderId)) {
              const p = project();
              const pfId = await projectsFolder();
              const newAr = await drive.createFolder(archiveFolderNameFor(p.name, p.createdAt), pfId);
              const children = drive.listFolderContents ? await drive.listFolderContents(oldArId).catch(() => []) : (drive.listFolder ? await drive.listFolder(oldArId).catch(() => []) : []);
              for (const child of (children || [])) {
                if (child && !child.trashed) {
                  await drive.moveFile(child.id, newAr.id, oldArId);
                }
              }
              nextStages.archive = newAr.id;
              delete nextSubs[oldArId];
              configChanged = true;
              migratedArchive = true;
              if (drive.trashFile) { try { await drive.trashFile(oldArId) } catch (e) { if (e && e.code === "auth") throw e } }
            }
          } catch (e) { if (e && e.code === "auth") throw e; console.warn("ALSO archive migrate:", e && e.code || e) }
        }
        // 3. Retire empty legacy "03 PUBLISHED" folder inside the deliverable folder (preserve untouched if it still holds files)
        const oldPubId = nextStages.published;
        if (oldPubId) {
          try {
            const oldPub = await drive.getFile(oldPubId);
            if (oldPub && !oldPub.trashed && (oldPub.parents || []).includes(S.config.folderId)) {
              const children = drive.listFolderContents ? await drive.listFolderContents(oldPubId).catch(() => null) : (drive.listFolder ? await drive.listFolder(oldPubId).catch(() => null) : null);
              if (Array.isArray(children) && children.filter(x => x && !x.trashed).length === 0) {
                delete nextStages.published;
                delete nextSubs[oldPubId];
                configChanged = true;
                removedEmptyPublished = true;
                if (drive.trashFile) { try { await drive.trashFile(oldPubId) } catch (e) { if (e && e.code === "auth") throw e } }
              }
            }
          } catch (e) { if (e && e.code === "auth") throw e; console.warn("ALSO published cleanup:", e && e.code || e) }
        }
        if (configChanged) {
          S.config = { ...S.config, stages: nextStages, subfolders: nextSubs };
          await data.saveConfig(project().id, S.config);
        }
      }
      // 4. Keep the parent project folder (+ sibling - REVIEW and - ARCHIVE) synced to the exact current project name.
      let renamedProject = false;
      if (isOwner() && S.config && S.config.folderId) {
        try {
          const rn = await api.syncProjectFolderNames();
          renamedProject = !!(rn && rn.renamed);
        } catch (e) { if (e && e.code === "auth") throw e; console.warn("ALSO sync project folder name:", e && e.code || e); }
      }
      S.tidied = moved;
      return { moved, migratedArchive, removedEmptyPublished, renamedProject };
    },

    // The files ALSO can show from this person's own submissions folder (01 WIP and 02 SHARED), newest first, each with
    // its stage. Files added there through Google Drive itself stay hidden from ALSO until picked once in Google's picker.
    async mySubmissionFiles() {
      if (!canRegister() || !S.config || !S.mySubmit || !S.mySubmit.sharedId) return [];
      await ensureConnected();
      const out = [];
      for (const [key, label] of SUBMIT_FOLDERS) {
        const id = S.mySubmit[key + "Id"]; if (!id) continue;
        try { (await drive.listFolder(id)).forEach(f => out.push({ ...f, stage: key, stageLabel: label })) }
        catch (e) { if (e.code === "auth") throw e; if (e.code !== "not-found") throw e }
      }
      return out.sort((a, b) => String(b.modifiedTime || "").localeCompare(String(a.modifiedTime || "")));
    },

    // Submit one file from this person's submissions folder: a file still in 01 WIP moves to 02 SHARED first (ISO 19650:
    // a submission is shared). Returns {file, bytes}.
    async useFile(fileId) {
      if (!canRegister()) fail("not-contributor");
      if (!S.config) fail("no-folder");
      await ensureConnected();
      let file = await api.checkPicked(fileId);
      const r = reviewReady() ? review() : null, from = (file.parents || []).find(p => myFolders().includes(p)) || "";
      if (r && from) {
        // Into the Owner's 01 UNREVIEWED (the submitter owns the file, so Google lets them move it), name unchanged.
        await drive.moveFile(file.id, r.unreviewedId, from);
        file = { ...file, parents: (file.parents || []).filter(x => x !== from).concat([r.unreviewedId]) };
      } else if (!r) {
        const sub = await api.ensureSubmitFolder();
        if (sub.wipId && (file.parents || []).includes(sub.wipId) && sub.sharedId) {
          await drive.moveFile(file.id, sub.sharedId, sub.wipId);
          file = { ...file, parents: (file.parents || []).filter(x => x !== sub.wipId).concat([sub.sharedId]) };
        }
      }
      const bytes = await drive.download(file.id);
      return { file, bytes };
    },

    // Fallback: a file added through Google Drive itself, found in Google's own picker (opens at 02 SHARED).
    // Returns {file, bytes} or null when closed.
    async pickForRegister() {
      if (!canRegister()) fail("not-contributor");
      if (!S.config) fail("no-folder");
      await ensureConnected();
      const start = reviewReady() ? review().unreviewedId : (await api.ensureSubmitFolder()).sharedId;
      const picked = await drive.pick({ folderId: start, lang: lang(), title: lang() === "id" ? "Pilih dokumen untuk diajukan" : "Pick the document to submit" });
      if (!picked.length) return null;
      return api.useFile(picked[0].id);
    },

    // The member explicitly picks one file from their own Google Drive. ALSO copies only that file
    // into the existing project submission destination; the original personal Drive file is never moved or shared.
    async pickPersonalDriveFileForRegister(o = {}) {
      if (!canRegister()) fail("not-contributor");
      if (!S.config) fail("no-folder");
      await ensureConnected();
      const picked = await drive.pick({ folderId: "root", showNav: true, lang: lang(), title: lang() === "id" ? "Pilih satu file dari Google Drive pribadi Anda" : "Choose one file from your personal Google Drive" });
      if (!picked.length) return null;
      const source = await drive.getFile(picked[0].id);
      if (!source || source.trashed) fail("trashed");
      if (source.mimeType === "application/vnd.google-apps.folder") fail("folder-picked");
      if (GOOGLE_NATIVE.test(source.mimeType || "")) fail("google-native");
      const bytes = await drive.download(source.id);
      let uploadName = (o && o.name) || source.name || "Document";
      if (!o || !o.name) {
        if (o && o.rev) uploadName = revName(uploadName, { rev: o.rev });
        if (o && o.code) uploadName = applyFolderSignature(uploadName, o.code);
      }
      const blob = new Blob([bytes], { type: source.mimeType || "application/octet-stream" });
      try { Object.defineProperty(blob, "name", { value: uploadName }); } catch (_) {}
      const destination = reviewReady() ? review().unreviewedId : (await api.ensureSubmitFolder()).sharedId;
      const copy = await drive.upload(blob, destination, uploadName);
      const file = await drive.getFile(copy.id);
      return { file, bytes };
    },

    // Multi-file personal Google Drive picker for batch registration (1 file -> exact single-file result; 2+ files -> per-file results).
    async pickPersonalDriveFilesForRegister(o = {}) {
      if (!canRegister()) fail("not-contributor");
      if (!S.config) fail("no-folder");
      await ensureConnected();
      const picked = await drive.pick({ folderId: "root", showNav: true, multi: true, lang: lang(), title: lang() === "id" ? "Pilih satu atau beberapa file dari Google Drive pribadi Anda" : "Choose one or multiple files from your personal Google Drive" });
      if (!picked.length) return [];
      const destination = reviewReady() ? review().unreviewedId : (await api.ensureSubmitFolder()).sharedId;
      const results = [];
      for (let i = 0; i < picked.length; i++) {
        const p = picked[i];
        if (o && typeof o.onProgress === "function") o.onProgress(i + 1, picked.length, p.name || "Document");
        try {
          const source = await drive.getFile(p.id);
          if (!source || source.trashed) fail("trashed");
          if (source.mimeType === "application/vnd.google-apps.folder") fail("folder-picked");
          if (GOOGLE_NATIVE.test(source.mimeType || "")) fail("google-native");
          const bytes = await drive.download(source.id);
          let uploadName = source.name || "Document";
          if (o && o.rev) uploadName = revName(uploadName, { rev: o.rev });
          if (o && o.code) uploadName = applyFolderSignature(uploadName, o.code);
          const blob = new Blob([bytes], { type: source.mimeType || "application/octet-stream" });
          try { Object.defineProperty(blob, "name", { value: uploadName }); } catch (_) {}
          const copy = await drive.upload(blob, destination, uploadName);
          const file = await drive.getFile(copy.id);
          results.push({ ok: true, file, bytes, originalName: source.name || "Document" });
        } catch (e) {
          if (e && e.code === "auth") throw e;
          if (picked.length === 1) throw e;
          results.push({ ok: false, code: (e && e.code) || "", name: p.name || p.id, error: projectDriveErrorText(e, lang()) || (e && e.message) || String(e) });
        }
      }
      return results;
    },

    // Google's picker showing only one folder, so this person confirms it once for ALSO. Returns true when confirmed.
    async grantFolder(folderId = "") {
      if (!S.config) fail("no-folder");
      const id = folderId || S.config.folderId;
      await ensureConnected();
      const picked = await drive.pick({ fileIds: [id], selectFolder: true, lang: lang(), title: lang() === "id" ? "Pilih folder proyek untuk ALSO" : "Select the project folder for ALSO" });
      return picked.some(x => x.id === id);
    },

    // Owner, Admin or Contributor: a file from this device (phone, tablet or laptop) is submitted: it goes into 02 SHARED
    // of their own submissions folder in Drive, never stays only on the device. Returns {file, bytes}.
    // o.name: the name the file gets in Drive (per-sheet review: "<name>_P01.pdf", the revision code ALSO gives it).
    async uploadForRegister(localFile, o = {}) {
      if (!canRegister()) fail("not-contributor");
      if (!S.config) fail("no-folder");
      if (!localFile) return null;
      await ensureConnected();
      // The Owner's 01 UNREVIEWED (owner's decision, 22:06 Jakarta), with the name it was submitted with.
      const folder = reviewReady() ? review().unreviewedId : (await api.ensureSubmitFolder()).sharedId;
      const up = await drive.upload(localFile, folder, (o && o.name) || localFile.name);
      const file = await api.checkPicked(up.id);
      const bytes = typeof localFile.arrayBuffer === "function" ? await localFile.arrayBuffer() : await drive.download(file.id);
      return { file, bytes };
    },

    // The Owner approves: the submission is copied into 03 PUBLISHED of the Owner's project folder (the Owner owns the
    // official copy, on the Owner's storage). Returns {copy, from} for the register update. Approving straight from
    // Shared is the Owner's own risk and is recorded as such by the caller.
    // With `pdf` (the Approved stamp: the document with its stamps drawn in), that PDF is uploaded as A1_<name>.pdf
    // instead of copying the file; `recordPdf` (the Document Lifecycle Record) goes next to it as its own file,
    // "A1_<name> - Lifecycle Record.pdf". Returns {copy, record, from}.
    // Per-sheet review (owner's plan, 2026-12-25): o.prefix "A1" (every sheet approved) or "B1" (partial sign-off), o.rev the
    // revision code ("C01" for A1, the submission's "P02" for B1): A1_<name>_C01.pdf and its Lifecycle Record next to it.
    async approve(entry, { pdf = null, recordPdf = null, prefix = "A1", rev = "" } = {}) {
      if (!isOwner()) fail("not-reviewed-yet");
      if (!S.config) fail("no-folder");
      if (!entry || !entry.driveFileId) fail("no-folder");
      await ensureConnected();
      const publishedDir = (S.config.stages && S.config.stages.published) || S.config.folderId;
      const archiveDir = (S.config.stages && S.config.stages.archive) || S.config.folderId;
      const pre = prefix === "B1" ? "B1" : "A1";
      // Approved deliverables (A1 and B1) return directly to their permanent home working folder (entry.sourceFolderId)
      // when available; safe fallback to legacy 03 PUBLISHED or project root if the working folder was trashed/absent.
      let to = publishedDir, toHomeFolder = false;
      if (entry.sourceFolderId) {
        try {
          const home = await drive.getFile(entry.sourceFolderId);
          if (home && !home.trashed && home.mimeType === "application/vnd.google-apps.folder") {
            to = entry.sourceFolderId;
            toHomeFolder = true;
          }
        } catch (e) { if (e && e.code === "auth") throw e; }
      }
      // Keep the home working folder clean (only the official A1/B1 PDF); store the Lifecycle Record in the sibling ARCHIVE folder.
      const recordDir = archiveDir || to;
      const asBlob = b => typeof Blob !== "undefined" && b instanceof Blob ? b : new Blob([b], { type: "application/pdf" });
      if (pdf) {
        const nm = entry.fileName || entry.title || "Document";
        const copy = await drive.upload(asBlob(pdf), to, rev ? revName(nm, { prefix: pre, rev, ext: ".pdf" }) : codeName(pre, pdfName(nm)));
        const record = recordPdf ? await drive.upload(asBlob(recordPdf), recordDir, rev ? recordFileName(nm, { prefix: pre, rev }) : recordName(nm)) : null;
        return { copy, record, from: entry.status || "shared", destinationId: to, recordFolderId: recordDir, toHomeFolder };
      }
      // The Admin's reviewed file (S4) when there is one, otherwise the submission itself (review skipped).
      const src = entry.reviewedFileId || entry.driveFileId, nm0 = entry.fileName || entry.title || "Document", name = rev ? revName(nm0, { prefix: pre, rev }) : codeName("A1", nm0);
      let copy;
      try { copy = await drive.copyFile(src, to, name) }
      catch (e) {
        if (e.code !== "not-found") throw e;
        // ALSO may need the Owner to confirm the submitted file once in Google's picker.
        const picked = await drive.pick({ fileIds: [src], lang: lang(), title: entry.title || entry.fileName || "" });
        if (!picked.length) return null;
        copy = await drive.copyFile(src, to, name);
      }
      return { copy, from: entry.status || "shared", destinationId: to, toHomeFolder };
    },

    // An Admin's Reviewed stamp: the submission moves from 01 UNREVIEWED (or an older submitter's 02 SHARED) into the
    // Owner's 02 REVIEWED and is renamed
    // S4-<the Admin's initials>_<name>. If Google refuses the move (another person's file), ALSO puts a copy with that
    // name there instead and the submission stays where it was. Returns {file, moved}.
    // o.rev: the submission's revision code (per-sheet review): S4-<initials>_<name>_P01.
    async review(entry, o = {}) {
      if (role() !== "admin") fail("not-admin");
      if (!S.config) fail("no-folder");
      if (!entry || !entry.driveFileId) fail("no-folder");
      await ensureConnected();
      const ini = initialsOf(user().name, user().email), nm = entry.fileName || entry.title || "Document";
      const to = await reviewedFolder(), name = o && o.rev ? revName(nm, { prefix: "S4", initials: ini, rev: o.rev }) : codeName("S4", nm, ini);
      const from = entry.driveParentId || "";
      try {
        await drive.moveFile(entry.driveFileId, to, from);
        const f = drive.renameFile ? await drive.renameFile(entry.driveFileId, name) : await drive.getFile(entry.driveFileId);
        return { file: { ...f, id: entry.driveFileId }, moved: true };
      } catch (e) {
        if (e.code === "auth") throw e;
        let copy;
        try { copy = await drive.copyFile(entry.driveFileId, to, name) }
        catch (e2) {
          if (e2.code !== "not-found") throw e2;
          const picked = await drive.pick({ fileIds: [entry.driveFileId], lang: lang(), title: entry.title || entry.fileName || "" });
          if (!picked.length) return null;
          copy = await drive.copyFile(entry.driveFileId, to, name);
        }
        return { file: copy, moved: false };
      }
    },

    // An Admin reopens the review they closed (per-sheet review, decision 6), while the Owner has placed nothing: the S4
    // file goes back to 01 UNREVIEWED with the name it was submitted with. A copy ALSO made instead of moving is put in the
    // trash. Returns true.
    async reopen(entry) {
      if (role() !== "admin") fail("not-admin");
      if (!S.config) fail("no-folder");
      if (!entry || !entry.driveFileId) fail("no-folder");
      await ensureConnected();
      const r = review(), id = entry.reviewedFileId || "";
      if (id && id === entry.driveFileId) {
        const f = await drive.getFile(id), from = (f.parents || [])[0] || "", to = (r && r.unreviewedId) || entry.driveParentId || "";
        if (to && from !== to) await drive.moveFile(id, to, from);
        if (drive.renameFile && entry.fileName && f.name !== entry.fileName) await drive.renameFile(id, entry.fileName);
      } else if (id && drive.trashFile) {
        try { await drive.trashFile(id) } catch (e) { if (e.code === "auth") throw e }
      }
      return true;
    },

    // A superseded published copy moves to 04 ARCHIVE. Returns true when moved. o.stamp(bytes) -> bytes: the archived
    // copy gets the grey SUPERSEDED stamp ("by C02, date") on page 1 (per-sheet review); a copy that can't be stamped is
    // still moved.
    async archiveCopy(entry, o = {}) {
      if (!isManager()) fail("not-manager");
      const to = S.config && S.config.stages && S.config.stages.archive, id = entry && (entry.publishedFileId || "");
      if (!to || !id) return false;
      await ensureConnected();
      const f = await drive.getFile(id);
      const from = (f.parents || [])[0] || "";
      if (o && typeof o.stamp === "function" && drive.download && drive.updateContent && /\.pdf$/i.test(f.name || "")) {
        try {
          const bytes = await o.stamp(await drive.download(id));
          if (bytes) await drive.updateContent(id, typeof Blob !== "undefined" && bytes instanceof Blob ? bytes : new Blob([bytes], { type: "application/pdf" }));
        } catch (e) { if (e.code === "auth") throw e }
      }
      if (from !== to) await drive.moveFile(id, to, from);
      // Its Document Lifecycle Record goes with it.
      if (from && from !== to && drive.listFolder) {
        try {
          const nm = entry.fileName || entry.title || "Document", pre = entry.status === "partial" ? "B1" : "A1";
          const names = [recordName(nm)].concat(entry.revCode ? [recordFileName(nm, { prefix: pre, rev: entry.revCode })] : []);
          const rec = (await drive.listFolder(from)).find(x => names.includes(x.name));
          if (rec) await drive.moveFile(rec.id, to, from);
        } catch (e) { if (e.code === "auth") throw e }
      }
      return true;
    },

    // A rejected/returned submission replaced by a new revision (e.g. P02 replacing P01): stamp SUPERSEDED (if PDF)
    // and move it out of 01 UNREVIEWED / 02 REVIEWED into 04 ARCHIVE (the Superseded folder). Callable by any submitter.
    async supersedeSubmission(entry, o = {}) {
      if (!canRegister()) fail("not-contributor");
      const to = S.config && S.config.stages && S.config.stages.archive;
      const id = entry && (entry.reviewedFileId || entry.driveFileId || "");
      if (!to || !id) return false;
      await ensureConnected();
      const f = await drive.getFile(id);
      if (!f || f.trashed) return false;
      const from = (f.parents || [])[0] || "";
      if (o && typeof o.stamp === "function" && drive.download && drive.updateContent && /\.pdf$/i.test(f.name || "")) {
        try {
          const bytes = await o.stamp(await drive.download(id));
          if (bytes) await drive.updateContent(id, typeof Blob !== "undefined" && bytes instanceof Blob ? bytes : new Blob([bytes], { type: "application/pdf" }));
        } catch (e) { if (e && e.code === "auth") throw e }
      }
      if (from !== to) await drive.moveFile(id, to, from);
      return true;
    },

    // Anyone who can see a register entry: get their own copy. A published document comes from the Owner's folder;
    // before that only the Owner, the Admins and the submitter can open the submission.
    async getCopy(entry) {
      if (!entry || !entry.driveFileId) fail("no-folder");
      const id = entry.publishedFileId || entry.reviewedFileId || entry.driveFileId;
      if (!entry.publishedFileId && !(canRegister() || entry.ownerUid === user().uid)) fail("not-published");
      await ensureConnected();
      // Files ALSO made are open to everyone they are shared with: read it straight away. Google's window comes up only
      // for a file ALSO can't see yet (e.g. added through Google Drive itself), and only once.
      let file;
      try { file = await drive.getFile(id) }
      catch (e) {
        if (e.code !== "not-found") throw e;
        const picked = await drive.pick({ fileIds: [id], lang: lang(), title: entry.title || entry.fileName || "" });
        if (!picked.length) return null;
        file = await drive.getFile(id);
      }
      if (file.trashed) fail("trashed");
      const bytes = await drive.download(id);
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
          const f = await drive.getFile(d.publishedFileId || d.driveFileId);
          ownerEmail = normEmail(f.owners && f.owners[0] && f.owners[0].emailAddress) || ownerEmail;
          // A published copy must stay in the Owner's project folder; a submission in the folder it was submitted from.
          // A reviewed submission moved into the Owner's 02 REVIEWED (inside the project folder) is where it should be.
          let where = d.publishedFileId ? ownerFolders() : ok.concat(reviewFolders(), d.driveParentId ? [d.driveParentId] : []);
          if (!d.publishedFileId && d.reviewedFileId === d.driveFileId) { try { where = where.concat([await reviewedFolder()]) } catch (e) { if (e.code === "auth") throw e } }
          status = f.trashed ? "trashed" : ((f.parents || []).some(p => where.includes(p)) ? "ok" : "moved");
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

    // Only the Project Owner may approve or decline an access request and apply the resulting Drive change.
    async decide(uid, approve) {
      if (!isOwner()) fail("not-owner");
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

    connect: () => drive.connect({ hint: user().email || "" }),
    accountMismatch: () => accountMismatch(),
    // Straight from a tap: forget the other Google account and let the person pick their ALSO account's one.
    switchAccount: () => { drive.disconnect(); return drive.connect({ hint: user().email || "", choose: true }) },
    disconnect: () => drive.disconnect()
  };
  return api;
}

// ---------- Owner-only Project Archive packing / unpacking / Drive Trash (informed by ISO 19650 handover) ----------
export const ARCHIVED_PROJECTS_FOLDER = ["ARCHIVED PROJECTS", "also-archived-projects"];

async function ensureAppProjectsRoot(drive) {
  let home = drive.findTaggedFolder ? await drive.findTaggedFolder(HOME_FOLDER[1]) : null;
  if (!home) home = await drive.createFolder(HOME_FOLDER[0], "", HOME_FOLDER[1]);
  let pf = drive.findTaggedFolder ? await drive.findTaggedFolder(PROJECTS_FOLDER[1], home.id) : null;
  if (!pf) pf = await drive.createFolder(PROJECTS_FOLDER[0], home.id, PROJECTS_FOLDER[1]);
  return pf.id;
}
async function ensureArchivedProjectsRoot(drive) {
  const pfId = await ensureAppProjectsRoot(drive);
  let ar = drive.findTaggedFolder ? await drive.findTaggedFolder(ARCHIVED_PROJECTS_FOLDER[1], pfId) : null;
  if (!ar) ar = await drive.createFolder(ARCHIVED_PROJECTS_FOLDER[0], pfId, ARCHIVED_PROJECTS_FOLDER[1]);
  return ar.id;
}
function stripArchivePrefix(name) {
  return String(name || "").replace(/^\[ARCHIVED\]\s*/i, "").trim();
}
function addArchivePrefix(name) {
  const clean = stripArchivePrefix(name);
  return clean ? `[ARCHIVED] ${clean}` : "[ARCHIVED] ALSO Project";
}
function buildArchiveSummaryText({ project = {}, config = {}, reason = "completed", note = "", docs = [] }) {
  const when = new Date().toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) + " WIB";
  const members = Object.entries(project.roles || {}).map(([uid, role]) => {
    const info = (project.memberInfo && project.memberInfo[uid]) || {};
    return `  - ${info.name || info.email || uid} (${role})${info.email ? " · " + info.email : ""}`;
  });
  const wfs = Object.values((config && config.workingFolders) || {}).map(w => `  - [${w.code || "DOC"}] ${w.path || ""}`);
  const docLines = (docs || []).map(d => `  - [${d.status || "shared"}] ${d.folderCode ? "[" + d.folderCode + "] " : ""}${d.title || d.fileName || d.id} (${d.revCode || "Rev " + (d.revision || "00")})`);
  return [
    "ALSO PROJECT ASSISTANT — PROJECT ARCHIVE PACK",
    "Informed by ISO 19650 project closeout & handover principles",
    "================================================================",
    `Project Name   : ${project.name || "Untitled"}`,
    `Project Code   : ${project.code || "—"}`,
    `Template       : ${project.template || "Custom Project"}`,
    `Archived At    : ${when}`,
    `Archive Reason : ${String(reason || "completed").toUpperCase()}`,
    note ? `Owner Note     : ${note}` : "",
    "",
    `TEAM ROSTER AT ARCHIVE (${members.length})`,
    ...(members.length ? members : ["  (Owner only)"]),
    "",
    `WORKING FOLDERS (${wfs.length})`,
    ...(wfs.length ? wfs : ["  (No custom working folders defined)"]),
    "",
    `DOCUMENT REGISTER INDEX (${docLines.length})`,
    ...(docLines.length ? docLines : ["  (No registered documents)"]),
    ""
  ].filter(v => v !== "").join("\n");
}
async function revokeNonOwnerDriveAccess(drive, folderIds, ownerEmail) {
  const owner = normEmail(ownerEmail);
  let revoked = 0;
  for (const fid of folderIds.filter(Boolean)) {
    try {
      const perms = await drive.listPermissions(fid);
      for (const p of (perms || [])) {
        if (p.role === "owner") continue;
        if (owner && normEmail(p.emailAddress) === owner) continue;
        try { await drive.removePermission(fid, p.id); revoked++; } catch (e) { if (e && e.code === "auth") throw e; }
      }
    } catch (e) { if (e && e.code === "auth") throw e; }
  }
  return revoked;
}

// Packs the entire project (working folder, - REVIEW, sibling - ARCHIVE, and Archive Summary) into ONE .zip file
// inside ALSO › ALSO PROJECT ASSISTANT › ARCHIVED PROJECTS, revokes all non-Owner Drive permissions, and trashes the
// original loose folders so ALSO PROJECT ASSISTANT stays clean with only live active projects.
export async function packProjectArchiveInDrive({ drive, config, project = {}, ownerEmail = "", reason = "completed", note = "", docs = [], onProgress = null }) {
  if (!drive || !config || !config.folderId) return { packed: false, revokedCount: 0, zipFileId: "", zipFileName: "", fileCount: 0 };
  const archivedRootId = await ensureArchivedProjectsRoot(drive);
  // Idempotent check: if a live .zip archive already sits inside ARCHIVED PROJECTS, do not duplicate it.
  if (config.archiveZipId) {
    try {
      const existing = await drive.getFile(config.archiveZipId);
      if (existing && !existing.trashed && (existing.parents || []).includes(archivedRootId)) {
        return { packed: true, alreadyPacked: true, archivedRootId, zipFileId: existing.id, zipFileName: existing.name || config.archiveZipName || "", fileCount: 0, revokedCount: 0, trashedOriginals: true };
      }
    } catch (e) { if (e && e.code === "auth") throw e; }
  }
  const cleanRootName = stripArchivePrefix(config.folderName || folderNameFor(project.name || "Project", project.createdAt));
  const entries = [];
  const skippedNative = [];
  let fileCount = 0;
  const listDir = async fid => {
    if (drive.listFolderContents) return drive.listFolderContents(fid);
    if (drive.listFolder) return drive.listFolder(fid);
    return [];
  };
  const collectFolder = async (fid, prefix, depth = 0) => {
    if (!fid || depth > 12) return;
    let folderMeta = null;
    try { folderMeta = await drive.getFile(fid); } catch (e) { if (e && e.code === "auth") throw e; return; }
    if (!folderMeta || folderMeta.trashed) return;
    entries.push({ path: prefix + "/", isDir: true });
    let children = [];
    try { children = await listDir(fid); } catch (e) { if (e && e.code === "auth") throw e; return; }
    for (const item of (children || [])) {
      if (!item || item.trashed) continue;
      const itemPath = prefix + "/" + String(item.name || "item").replace(/[\\/]/g, "_");
      if (item.mimeType === "application/vnd.google-apps.folder") {
        await collectFolder(item.id, itemPath, depth + 1);
      } else if (GOOGLE_NATIVE.test(item.mimeType || "")) {
        skippedNative.push(itemPath);
      } else {
        try {
          if (typeof onProgress === "function") onProgress(fileCount + 1, item.name || itemPath);
          const raw = await drive.download(item.id);
          const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw || 0);
          entries.push({ path: itemPath, bytes, date: item.modifiedTime ? new Date(item.modifiedTime) : new Date() });
          fileCount++;
        } catch (e) { if (e && e.code === "auth") throw e; }
      }
    }
  };

  await collectFolder(config.folderId, cleanRootName);
  const revId = config.review && config.review.folderId;
  if (revId) await collectFolder(revId, "REVIEW");
  const arId = config.stages && config.stages.archive;
  const siblingArchive = !!(arId && (!config.subfolders || !config.subfolders[arId]));
  if (siblingArchive) await collectFolder(arId, "DOCUMENT_ARCHIVE");

  const stamp = new Date().toISOString().slice(0, 10);
  const summaryLines = [
    buildArchiveSummaryText({ project, config, reason, note, docs }),
    "",
    `Packed files in ZIP: ${fileCount}`,
    ...(skippedNative.length ? ["Skipped Google-native files (export manually in Drive if needed):", ...skippedNative.map(s => "  - " + s)] : [])
  ].join("\n");
  entries.unshift({ path: `Project Archive Summary_${stamp}.txt`, bytes: new TextEncoder().encode(summaryLines) });

  const zipBytes = buildZip(entries);
  const zipName = addArchivePrefix(`${cleanRootName}_${stamp}.zip`).slice(0, 240);
  const zipBlob = new Blob([zipBytes], { type: "application/zip" });
  const zipFile = await drive.upload(zipBlob, archivedRootId, zipName);
  if (!zipFile || !zipFile.id) return { packed: false, revokedCount: 0, zipFileId: "", zipFileName: "", fileCount };

  // Only after the .zip is safely stored in ARCHIVED PROJECTS: revoke non-Owner access & trash original live folders.
  const revokedCount = await revokeNonOwnerDriveAccess(drive, [config.folderId, revId, config.review && config.review.unreviewedId, siblingArchive ? arId : ""], ownerEmail);
  const trashSafe = async fid => {
    if (!fid) return false;
    try { await drive.trashFile(fid); return true; } catch (e) { if (e && e.code === "auth") throw e; return false; }
  };
  const trashedMain = await trashSafe(config.folderId);
  const trashedReview = revId ? await trashSafe(revId) : false;
  const trashedArchive = siblingArchive ? await trashSafe(arId) : false;

  return {
    packed: true, alreadyPacked: false, archivedRootId,
    zipFileId: zipFile.id, zipFileName: zipFile.name || zipName,
    fileCount, skippedNative, revokedCount,
    trashedOriginals: trashedMain, trashedMain, trashedReview, trashedArchive
  };
}

// Unpacks an archived project back into ALSO › ALSO PROJECT ASSISTANT (extracting from its .zip archive when ZIP-packed,
// or moving legacy folders back), and optionally restores team permissions.
export async function unpackProjectArchiveInDrive({ drive, config, project = {}, restorePeople = [] }) {
  if (!drive || !config || !config.folderId) return { unpacked: false, restoredCount: 0 };
  const projectsRootId = await ensureAppProjectsRoot(drive);
  const restorePerms = async (mainId, revId, unrevId, arId) => {
    let restoredCount = 0;
    for (const person of (restorePeople || [])) {
      const email = normEmail(person && person.email);
      const dr = wantedDriveRole(person && person.role);
      if (!email || !dr) continue;
      try {
        await drive.addPermission(mainId, email, dr, "");
        if (revId) { const rr = wantedReviewRole(person.role); if (rr) await drive.addPermission(revId, email, rr, ""); }
        if (unrevId) { const ur = wantedUploadRole(person.role); if (ur) await drive.addPermission(unrevId, email, ur, ""); }
        if (arId) { const ar = wantedArchiveRole(person.role); if (ar) await drive.addPermission(arId, email, ar, ""); }
        restoredCount++;
      } catch (e) { if (e && e.code === "auth") throw e; }
    }
    return restoredCount;
  };

  // ZIP-packed project archive: extract straight back into fresh project folders in ALSO PROJECT ASSISTANT
  if (config.archiveZipId) {
    const rawZip = await drive.download(config.archiveZipId);
    const items = extractZip(rawZip instanceof Uint8Array ? rawZip : new Uint8Array(rawZip || 0));
    const cleanRootName = stripArchivePrefix(config.folderName || folderNameFor(project.name || "Project", project.createdAt));
    const mainDir = await drive.createFolder(cleanRootName, projectsRootId);
    const revDir = await drive.createFolder(cleanRootName + " - REVIEW", projectsRootId);
    const unrevDir = await drive.createFolder("01 UNREVIEWED", revDir.id);
    const revdDir = await drive.createFolder("02 REVIEWED", revDir.id);
    const arDir = await drive.createFolder(cleanRootName + " - ARCHIVE", projectsRootId);

    const dirCache = new Map([["", mainDir.id], [cleanRootName, mainDir.id], ["REVIEW", revDir.id], ["REVIEW/01 UNREVIEWED", unrevDir.id], ["REVIEW/02 REVIEWED", revdDir.id], ["DOCUMENT_ARCHIVE", arDir.id]]);
    const ensurePath = async relDir => {
      const norm = String(relDir || "").replace(/^\/+|\/+$/g, "");
      if (dirCache.has(norm)) return dirCache.get(norm);
      const segs = norm.split("/").filter(Boolean);
      let curKey = "", curId = mainDir.id;
      for (const seg of segs) {
        const nextKey = curKey ? curKey + "/" + seg : seg;
        if (dirCache.has(nextKey)) { curId = dirCache.get(nextKey); curKey = nextKey; continue; }
        const created = await drive.createFolder(seg, curId);
        dirCache.set(nextKey, created.id);
        curId = created.id; curKey = nextKey;
      }
      return curId;
    };

    let restoredFiles = 0;
    for (const entry of items) {
      const p = String(entry.path || "").replace(/^\/+/, "");
      if (!p || /^Project Archive Summary_.*\.txt$/i.test(p)) continue;
      if (entry.isDir) { await ensurePath(p); continue; }
      const slash = p.lastIndexOf("/");
      const parentPath = slash >= 0 ? p.slice(0, slash) : "";
      const fileName = slash >= 0 ? p.slice(slash + 1) : p;
      const parentId = await ensurePath(parentPath);
      const blob = new Blob([entry.bytes], { type: "application/octet-stream" });
      await drive.upload(blob, parentId, fileName);
      restoredFiles++;
    }

    const restoredCount = await restorePerms(mainDir.id, revDir.id, unrevDir.id, arDir.id);
    try { await drive.trashFile(config.archiveZipId); } catch (e) { if (e && e.code === "auth") throw e; }

    const restoredConfig = {
      folderId: mainDir.id,
      folderLink: mainDir.webViewLink || ("https://drive.google.com/drive/folders/" + mainDir.id),
      folderName: cleanRootName,
      ownerUid: config.ownerUid || "",
      ownerEmail: config.ownerEmail || "",
      subfolders: {},
      stages: { archive: arDir.id },
      review: { folderId: revDir.id, unreviewedId: unrevDir.id, reviewedId: revdDir.id, folderLink: revDir.webViewLink || ("https://drive.google.com/drive/folders/" + revDir.id) }
    };
    return { unpacked: true, projectsRootId, restoredConfig, restoredFiles, restoredCount, movedMain: true, movedReview: true, movedArchive: true };
  }

  // Legacy folder-based archive fallback (no archiveZipId)
  const restoreOne = async fid => {
    if (!fid) return false;
    try {
      const f = await drive.getFile(fid);
      if (!f || f.trashed) return false;
      const from = (f.parents || [])[0] || "";
      if (from !== projectsRootId) await drive.moveFile(fid, projectsRootId, from);
      const cleanName = stripArchivePrefix(f.name);
      if (drive.renameFile && cleanName && f.name !== cleanName) await drive.renameFile(fid, cleanName);
      return true;
    } catch (e) { if (e && e.code === "auth") throw e; return false; }
  };
  const movedMain = await restoreOne(config.folderId);
  const revId = config.review && config.review.folderId;
  const movedReview = revId ? await restoreOne(revId) : false;
  const arId = config.stages && config.stages.archive;
  const siblingArchive = !!(arId && (!config.subfolders || !config.subfolders[arId]));
  const movedArchive = siblingArchive ? await restoreOne(arId) : false;
  const restoredCount = await restorePerms(config.folderId, revId, config.review && config.review.unreviewedId, siblingArchive ? arId : "");
  return { unpacked: movedMain, projectsRootId, movedMain, movedReview, movedArchive, restoredCount };
}

// Moves the archived project's .zip archive (and any remaining folders) into Google Drive Trash (permanent deletion from ALSO).
export async function trashProjectInDrive({ drive, config }) {
  if (!drive || !config || (!config.folderId && !config.archiveZipId)) return { trashedMain: false, trashedZip: false, trashedReview: false, trashedArchive: false };
  const trashOne = async fid => {
    if (!fid) return false;
    try { await drive.trashFile(fid); return true; }
    catch (e) {
      if (e && e.code === "auth") throw e;
      if (e && e.code === "not-found") return true;
      return false;
    }
  };
  const trashedZip = config.archiveZipId ? await trashOne(config.archiveZipId) : false;
  const trashedFolder = config.folderId ? await trashOne(config.folderId) : false;
  const trashedReview = (config.review && config.review.folderId) ? await trashOne(config.review.folderId) : false;
  const arId = config.stages && config.stages.archive;
  const trashedArchive = (arId && (!config.subfolders || !config.subfolders[arId])) ? await trashOne(arId) : false;
  return { trashedMain: trashedZip || trashedFolder, trashedZip, trashedFolder, trashedReview, trashedArchive };
}
