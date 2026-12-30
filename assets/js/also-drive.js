// ALSO Project Assistant: Google Drive, from the browser (ADR-0002).
// Every Google call goes through this file, so tests can replace it with a fake.
//
//   Sign-in to Drive : Google Identity Services token client, scope drive.file only (ALSO sees only the files it
//                      creates and the files a person picks). The 1-hour access token stays in this tab
//                      (sessionStorage); nothing is stored online and there is no refresh token.
//   Drive REST v3    : create the project folder, share it, read a file's folder and state, download bytes.
//   Google Picker    : choose files, opened at the project folder; the caller checks the file's folder afterwards.
import { GOOGLE_CLIENT_ID, GOOGLE_APP_ID, PICKER_API_KEY, PICKER_UPLOAD_INTO_FOLDER } from "./also-drive-config.js";

export const SCOPE = "https://www.googleapis.com/auth/drive.file";
export const FOLDER_MIME = "application/vnd.google-apps.folder";
const API = "https://www.googleapis.com/drive/v3";
const TOKEN_KEY = "also.drive.token";
const FILE_FIELDS = "id,name,mimeType,parents,trashed,webViewLink,size,md5Checksum,ownedByMe,owners(emailAddress,displayName)";

// Replaceable in tests.
const env = {
  fetch: (...a) => globalThis.fetch(...a),
  google: () => globalThis.google,
  gapi: () => globalThis.gapi,
  storage: () => { try { return globalThis.sessionStorage } catch (e) { return null } },
  local: () => { try { return globalThis.localStorage } catch (e) { return null } },
  // The installed app (Add to Home screen / Install app) runs without browser tabs. There Google's pop-up window loses
  // its way (it reaches Google without its details: "Required parameter is missing: response_type"), so ALSO goes to
  // Google in the same window through drive-return.html instead (see connectInSameWindow).
  // The Android app (android/, Trusted Web Activity) counts as the installed app too: also-pwa.js marks its window.
  standalone: () => { try { if (globalThis.sessionStorage?.getItem("also.androidApp") === "1") return true } catch (e) {} try { return !!(globalThis.matchMedia && (globalThis.matchMedia("(display-mode: standalone)").matches || globalThis.matchMedia("(display-mode: fullscreen)").matches)) || globalThis.navigator?.standalone === true } catch (e) { return false } },
  // Phones and tablets: an installed app there has no separate windows, so Google's pop-up loses its way. On a computer
  // (Windows, Mac, Linux) an installed app opens Google's pop-up as a normal window, which works and needs no extra
  // return address in Google Cloud (owner's report 2026-12-24: redirect_uri_mismatch in the installed app on Windows).
  mobile: () => { try { const n = globalThis.navigator || {}; return n.userAgentData && typeof n.userAgentData.mobile === "boolean" ? n.userAgentData.mobile : /Android|iPhone|iPad|iPod|Mobile/i.test(n.userAgent || "") || (/Macintosh/.test(n.userAgent || "") && (n.maxTouchPoints || 0) > 1) } catch (e) { return false } },
  navigate: url => { globalThis.location.assign(url) },
  origin: () => globalThis.location ? globalThis.location.origin : "",
  here: () => globalThis.location ? globalThis.location.href : "",
  loadScript: src => new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-also-src="${src}"]`)) { resolve(); return }
    const s = document.createElement("script"); s.src = src; s.async = true; s.dataset.alsoSrc = src;
    s.onload = () => resolve(); s.onerror = () => reject(driveError("network", "Could not load " + src));
    document.head.appendChild(s);
  }),
  now: () => Date.now(),
  config: { clientId: GOOGLE_CLIENT_ID, appId: GOOGLE_APP_ID, pickerKey: PICKER_API_KEY, uploadTab: PICKER_UPLOAD_INTO_FOLDER }
};
export function __setEnvironment(o) { Object.assign(env, o || {}); token = readToken() }

export class DriveError extends Error { constructor(code, message, status) { super(message || code); this.code = code; this.status = status || 0 } }
const driveError = (code, message, status) => new DriveError(code, message, status);

// ---------- configuration ----------
export const configured = () => !!env.config.clientId;
export const pickerConfigured = () => !!(env.config.pickerKey && env.config.appId);
export const uploadTabOn = () => !!env.config.uploadTab;
// True when Drive connects in the same window: the installed app on a phone or tablet (through drive-return.html and
// Firebase's Google sign-in page, no extra return address in Google Cloud). The installed app on a computer and every browser tab use Google's pop-up.
export const isStandalone = () => env.standalone() && env.mobile();
export const REDIRECT_PAGE = "/drive-return.html";
const REDIRECT_KEY = "also.drive.redirect";

// ---------- token ----------
let token = readToken();
function readToken() {
  try { const t = JSON.parse(env.storage()?.getItem(TOKEN_KEY) || "null"); return t && t.value && t.exp > env.now() ? t : null } catch (e) { return null }
}
function saveToken(t) { token = t; try { if (t) env.storage()?.setItem(TOKEN_KEY, JSON.stringify(t)); else env.storage()?.removeItem(TOKEN_KEY) } catch (e) {} }
export const connected = () => !!(token && token.exp > env.now() + 60000);
export const connectedEmail = () => (connected() && token.email) || "";

let gisReady = null;
const loadGis = () => gisReady || (gisReady = env.google()?.accounts?.oauth2 ? Promise.resolve() : env.loadScript("https://accounts.google.com/gsi/client"));

// Loads Google's sign-in code ahead of a tap, so the Allow window opens straight from that tap.
export const preload = () => configured() ? loadGis().catch(() => {}) : Promise.resolve();

// Opens Google's window. Call it only from a tap or click, so the browser does not block the window.
// After the first Allow, Google normally returns a new token without asking again.
// choose: let the person pick the Google account (used when Drive was connected with another account than ALSO's).
export async function connect({ hint = "", choose = false } = {}) {
  if (!configured()) throw driveError("not-configured");
  if (isStandalone()) return connectInSameWindow(hint, choose);
  // Google's window opens only straight from a tap. If Google's sign-in code still had to load, the tap is used up by the
  // wait and the browser would block the window (and a window it re-opens later reaches Google without its details:
  // "Required parameter is missing: response_type"). So load it, then ask for one more tap ("popup-blocked").
  if (!env.google()?.accounts?.oauth2) { await loadGis(); throw driveError("popup-blocked", "Google's sign-in code was still loading."); }
  const oauth = env.google()?.accounts?.oauth2;
  if (!oauth) throw driveError("network", "Google sign-in did not load.");
  const resp = await new Promise((resolve, reject) => {
    const client = oauth.initTokenClient({
      client_id: env.config.clientId, scope: SCOPE, prompt: choose ? "select_account" : "", include_granted_scopes: true, login_hint: hint || undefined,
      callback: r => r && r.error ? reject(driveError(r.error === "access_denied" ? "not-granted" : "auth", r.error_description || r.error)) : resolve(r),
      error_callback: e => reject(driveError(e && e.type === "popup_failed_to_open" ? "popup-blocked" : "popup-closed", e && e.message))
    });
    client.requestAccessToken({ prompt: choose ? "select_account" : "" });
  });
  if (oauth.hasGrantedAllScopes && !oauth.hasGrantedAllScopes(resp, SCOPE)) throw driveError("not-granted");
  const t = { value: resp.access_token, exp: env.now() + Math.max(60, Number(resp.expires_in) || 3600) * 1000 - 30000, email: "", name: "" };
  saveToken(t);
  try { const a = await call("/about", { query: { fields: "user(emailAddress,displayName)" } }); t.email = a?.user?.emailAddress || ""; t.name = a?.user?.displayName || ""; saveToken(t) } catch (e) { if (e.code === "auth") throw e }
  return { email: t.email, name: t.name };
}
// The installed app on a phone or tablet: Google's pop-up loses its way there, so ALSO goes to Google in this window.
// drive-return.html does the trip through Firebase's own Google sign-in page (/__/auth/handler), the return address
// Google sign-in already uses, so no extra address is needed in Google Cloud (owner's rule: no setup steps; Google
// refused drive-return.html itself with redirect_uri_mismatch, 2026-12-24). It keeps the 1-hour drive.file token for
// this window and comes back to the page that asked. Never resolves (the page is left).
function connectInSameWindow(hint, choose = false) {
  try { env.local()?.setItem(REDIRECT_KEY, JSON.stringify({ back: env.here(), at: env.now(), hint: String(hint || "").slice(0, 200), choose: !!choose, started: false })) } catch (e) {}
  env.navigate(env.origin() + REDIRECT_PAGE);
  return new Promise(() => {});
}
export async function disconnect() {
  const v = token && token.value; saveToken(null);
  try { if (v) env.google()?.accounts?.oauth2?.revoke?.(v, () => {}) } catch (e) {}
}

// ---------- REST ----------
async function call(path, { method = "GET", query = {}, body, raw = false } = {}) {
  if (!connected()) throw driveError("auth", "Drive is not connected in this tab.");
  const q = new URLSearchParams({ supportsAllDrives: "true", ...query });
  let res;
  try {
    res = await env.fetch(API + path + "?" + q.toString(), {
      method, headers: { Authorization: "Bearer " + token.value, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) { throw driveError("network", e && e.message) }
  if (res.status === 204) return null;
  if (!res.ok) {
    let j = null; try { j = await res.json() } catch (e) {}
    throw mapError(res.status, j);
  }
  return raw ? res.arrayBuffer() : res.json();
}
export function mapError(status, j) {
  const err = j && j.error || {}, reason = (err.errors && err.errors[0] && err.errors[0].reason) || err.status || "", msg = err.message || "";
  if (status === 401) { saveToken(null); return driveError("auth", msg, status) }
  if (status === 404) return driveError("not-found", msg, status);
  if (status === 429 || /rateLimit|userRateLimit|RESOURCE_EXHAUSTED/i.test(reason)) return driveError("rate", msg, status);
  if (/storageQuotaExceeded|quotaExceeded/i.test(reason)) return driveError("quota", msg, status);
  if (status === 400 && (/invalidSharingRequest/i.test(reason) || /no Google account|not have a Google account|Google account associated/i.test(msg))) return driveError("no-google-account", msg, status);
  if (status === 403) return driveError("no-access", msg, status);
  return driveError("other", msg || ("Drive error " + status), status);
}

// The project folder: created in the connected person's own Drive. Editors (Admins) may share it, so an Admin's ALSO
// can add new project members when the owner is not around (owner's decision, ADR-0002).
// tag: an ALSO-only label (appProperties, not shown to people) so ALSO can find its own "ALSO" and "ALSO PROJECT ASSISTANT" folders again.
export const createFolder = (name, parentId = "", tag = "") => call("/files", {
  method: "POST", query: { fields: "id,name,webViewLink,parents" },
  body: { name: String(name).slice(0, 200), mimeType: FOLDER_MIME, writersCanShare: true, ...(parentId ? { parents: [parentId] } : {}), ...(tag ? { appProperties: { also: tag } } : {}) }
});
// Finds a folder ALSO made earlier with this tag (optionally inside parentId). drive.file only ever lists ALSO's own
// files, so a person's own folder that happens to be called "ALSO" is never taken over. Returns the folder or null.
export async function findTaggedFolder(tag, parentId = "") {
  const safe = v => String(v).replace(/[\\']/g, "");
  const q = `mimeType='${FOLDER_MIME}' and trashed=false and appProperties has { key='also' and value='${safe(tag)}' }` + (parentId ? ` and '${safe(parentId)}' in parents` : "");
  const r = await call("/files", { query: { q, spaces: "drive", pageSize: "10", orderBy: "createdTime", fields: "files(id,name,parents,webViewLink)" } });
  return (r && r.files && r.files[0]) || null;
}
// The files ALSO can see in one folder: files ALSO uploaded or created there, and files the person picked once in
// Google's picker (drive.file). Newest first.
export async function listFolder(folderId) {
  const q = `'${String(folderId).replace(/[\\']/g, "")}' in parents and trashed=false and mimeType!='${FOLDER_MIME}'`;
  const r = await call("/files", { query: { q, spaces: "drive", pageSize: "100", orderBy: "modifiedTime desc", fields: "files(id,name,mimeType,parents,modifiedTime,size,webViewLink)" } });
  return (r && r.files) || [];
}
// Lists immediate child folders and files. Callers must validate the requested folder's ancestry before using this.
export async function listFolderContents(folderId) {
  const q = `'${String(folderId).replace(/[\\\\']/g, "")}' in parents and trashed=false`;
  const files = [];
  let pageToken = "";
  // Fetch every page: Drive's API caps each response at 1000 items, and a project folder may contain more.
  // This lists metadata only; it does not download or preview document contents.
  do {
    const query = { q, spaces: "drive", pageSize: "1000", orderBy: "folder,name", fields: "nextPageToken,files(id,name,mimeType,parents,trashed,modifiedTime,size,webViewLink)" };
    if (pageToken) query.pageToken = pageToken;
    const r = await call("/files", { query });
    files.push(...((r && r.files) || []));
    pageToken = (r && r.nextPageToken) || "";
  } while (pageToken);
  return files;
}
// The id of the connected person's "My Drive" (to tell whether an older ALSO folder still sits loose there).
export const rootFolderId = () => call("/files/root", { query: { fields: "id" } }).then(r => (r && r.id) || "");
export const getFile = id => call("/files/" + encodeURIComponent(id), { query: { fields: FILE_FIELDS } });
export const listPermissions = id => call("/files/" + encodeURIComponent(id) + "/permissions", { query: { fields: "permissions(id,type,role,emailAddress,displayName,deleted)" } }).then(r => (r && r.permissions) || []);
export const addPermission = (id, email, role, message = "") => call("/files/" + encodeURIComponent(id) + "/permissions", {
  method: "POST", query: { sendNotificationEmail: "true", ...(message ? { emailMessage: String(message).slice(0, 500) } : {}), fields: "id,role,emailAddress" },
  body: { type: "user", role, emailAddress: email }
});
export const updatePermission = (id, permissionId, role) => call("/files/" + encodeURIComponent(id) + "/permissions/" + encodeURIComponent(permissionId), { method: "PATCH", query: { fields: "id,role" }, body: { role } });
export const removePermission = (id, permissionId) => call("/files/" + encodeURIComponent(id) + "/permissions/" + encodeURIComponent(permissionId), { method: "DELETE" });
// Uploads a file from this device into a folder (the project folder). Small files in one request, bigger ones
// with Google's resumable upload. Returns the new file's metadata.
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
export async function upload(file, folderId, name = "") {
  if (!connected()) throw driveError("auth", "Drive is not connected in this tab.");
  const meta = { name: String(name || file.name || "file").slice(0, 250), parents: [folderId], ...(file.type ? { mimeType: file.type } : {}) };
  const q = "supportsAllDrives=true&fields=" + encodeURIComponent(FILE_FIELDS);
  const auth = { Authorization: "Bearer " + token.value };
  let res;
  try {
    if ((file.size || 0) <= 5 * 1024 * 1024) {
      const boundary = "also" + Math.random().toString(36).slice(2);
      const body = new Blob(["--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n--" + boundary + "\r\nContent-Type: " + (file.type || "application/octet-stream") + "\r\n\r\n", file, "\r\n--" + boundary + "--"]);
      res = await env.fetch(UPLOAD + "?uploadType=multipart&" + q, { method: "POST", headers: { ...auth, "Content-Type": "multipart/related; boundary=" + boundary }, body });
    } else {
      const start = await env.fetch(UPLOAD + "?uploadType=resumable&" + q, { method: "POST", headers: { ...auth, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": file.type || "application/octet-stream", "X-Upload-Content-Length": String(file.size) }, body: JSON.stringify(meta) });
      if (!start.ok) { let j = null; try { j = await start.json() } catch (e) {} throw mapError(start.status, j) }
      const at = start.headers.get("Location");
      if (!at) throw driveError("other", "Google did not return an upload address.");
      res = await env.fetch(at, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
    }
  } catch (e) { if (e instanceof DriveError) throw e; throw driveError("network", e && e.message) }
  if (!res.ok) { let j = null; try { j = await res.json() } catch (e) {} throw mapError(res.status, j) }
  return res.json();
}
// Copies a file into a folder in the connected person's own Drive: the Owner's approval makes the official copy,
// owned by the Owner, in 03 PUBLISHED.
export const copyFile = (id, parentId, name = "") => call("/files/" + encodeURIComponent(id) + "/copy", {
  method: "POST", query: { fields: FILE_FIELDS }, body: { parents: [parentId], ...(name ? { name: String(name).slice(0, 250) } : {}) }
});
// Moves a file from one folder to another (the ISO 19650 stage folders).
export const moveFile = (id, toFolder, fromFolder) => call("/files/" + encodeURIComponent(id), { method: "PATCH", query: { addParents: toFolder, ...(fromFolder ? { removeParents: fromFolder } : {}), fields: "id,parents" }, body: {} });
// Renames a file (ISO 19650 status code prefix: S3 on submit, S4-<initials> on review). Needs edit access to the file.
export const renameFile = (id, name) => call("/files/" + encodeURIComponent(id), { method: "PATCH", query: { fields: FILE_FIELDS }, body: { name: String(name).slice(0, 250) } });
export const download = id => call("/files/" + encodeURIComponent(id), { query: { alt: "media" }, raw: true });
// Puts the trash on a file ALSO made (a copy that is no longer wanted). Google keeps it in the trash for 30 days.
export const trashFile = id => call("/files/" + encodeURIComponent(id), { method: "PATCH", query: { fields: "id,trashed" }, body: { trashed: true } });
// Replaces the content of a file ALSO made, keeping its id, name and folder (the archived copy gets its SUPERSEDED stamp).
export async function updateContent(id, file) {
  if (!connected()) throw driveError("auth", "Drive is not connected in this tab.");
  const q = "supportsAllDrives=true&fields=" + encodeURIComponent(FILE_FIELDS), auth = { Authorization: "Bearer " + token.value }, type = file.type || "application/pdf";
  let res;
  try {
    if ((file.size || 0) <= 5 * 1024 * 1024) res = await env.fetch(UPLOAD + "/" + encodeURIComponent(id) + "?uploadType=media&" + q, { method: "PATCH", headers: { ...auth, "Content-Type": type }, body: file });
    else {
      const start = await env.fetch(UPLOAD + "/" + encodeURIComponent(id) + "?uploadType=resumable&" + q, { method: "PATCH", headers: { ...auth, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": type, "X-Upload-Content-Length": String(file.size) }, body: "{}" });
      if (!start.ok) { let j = null; try { j = await start.json() } catch (e) {} throw mapError(start.status, j) }
      const at = start.headers.get("Location");
      if (!at) throw driveError("other", "Google did not return an upload address.");
      res = await env.fetch(at, { method: "PUT", headers: { "Content-Type": type }, body: file });
    }
  } catch (e) { if (e instanceof DriveError) throw e; throw driveError("network", e && e.message) }
  if (!res.ok) { let j = null; try { j = await res.json() } catch (e) {} throw mapError(res.status, j) }
  return res.json();
}

// ---------- Google Picker ----------
let pickerReady = null;
const loadPicker = () => pickerReady || (pickerReady = (env.google()?.picker ? Promise.resolve() : env.loadScript("https://apis.google.com/js/api.js")
  .then(() => new Promise((resolve, reject) => { const g = env.gapi(); if (!g) { reject(driveError("network", "Google Picker did not load.")); return } g.load("picker", { callback: resolve, onerror: () => reject(driveError("network", "Google Picker did not load.")) }) }))));

// folderId: open at this folder (Google still lets a person browse elsewhere: the caller checks the file's folder).
// fileIds: show only these files (used to get a copy of a registered file).
// Resolves to [{id,name,mimeType,parentId}], or [] when the person closes the picker.
// upload: also show Google's Upload tab, saving into folderId (only when uploadTabOn()).
// selectFolder: let a folder be chosen (to confirm the project folder for ALSO).
export async function pick({ folderId = "", fileIds = [], multi = false, title = "", lang = "en", upload = false, selectFolder = false, foldersOnly = false, showNav = false } = {}) {
  if (!pickerConfigured()) throw driveError("picker-not-configured");
  if (!connected()) throw driveError("auth", "Drive is not connected in this tab.");
  await loadPicker();
  const P = env.google()?.picker;
  if (!P) throw driveError("network", "Google Picker did not load.");
  return new Promise(resolve => {
    const mode = selectFolder ? P.DocsViewMode.LIST : (P.DocsViewMode.GRID || P.DocsViewMode.LIST);
    let view = new P.DocsView(P.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(!!selectFolder).setMode(mode);
    if (foldersOnly && typeof view.setMimeTypes === "function") view = view.setMimeTypes(FOLDER_MIME);
    if (fileIds.length) view = view.setFileIds(fileIds.join(",")); else if (folderId) view = view.setParent(folderId);
    if (showNav && !fileIds.length && typeof view.setLabel === "function") view = view.setLabel(lang === "id" ? "Drive Saya" : "My Drive");
    let b = new P.PickerBuilder().addView(view).setOAuthToken(token.value).setDeveloperKey(env.config.pickerKey).setAppId(env.config.appId)
      .setLocale(lang === "id" ? "id" : "en")
      .setCallback(data => {
        const action = data && data[P.Response.ACTION];
        if (action === P.Action.PICKED) resolve((data[P.Response.DOCUMENTS] || []).map(d => ({ id: d[P.Document.ID], name: d[P.Document.NAME], mimeType: d[P.Document.MIME_TYPE], parentId: d[P.Document.PARENT_ID] || "" })));
        else if (action === P.Action.CANCEL) resolve([]);
      });
    try { if (typeof location !== "undefined") b = b.setOrigin(location.protocol + "//" + location.host) } catch (e) {}
    // Fit Google's window inside the screen where Google allows it (on narrow phones Google still uses the full screen).
    try { if (typeof window !== "undefined" && window.innerWidth && typeof b.setSize === "function") b = b.setSize(Math.max(320, Math.min(1051, window.innerWidth - 24)), Math.max(320, Math.min(650, window.innerHeight - 48))) } catch (e) {}
    if (showNav && !fileIds.length) {
      let sharedView = new P.DocsView(P.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(!!selectFolder).setMode(mode);
      if (typeof sharedView.setOwnedByMe === "function") sharedView = sharedView.setOwnedByMe(false);
      if (typeof sharedView.setLabel === "function") sharedView = sharedView.setLabel(lang === "id" ? "Dibagikan kepada saya" : "Shared with me");
      let recentView = new P.DocsView(P.ViewId.DOCS).setMode(mode);
      if (typeof recentView.setLabel === "function") recentView = recentView.setLabel(lang === "id" ? "Terbaru" : "Recent");
      b = b.addView(sharedView).addView(recentView);
    }
    // With the navigation pane hidden a person sees only the first view (the project folder). The Upload tab and personal Drive views need it shown.
    if (upload && uploadTabOn() && folderId && !fileIds.length) b = b.addView(new P.DocsUploadView().setParent(folderId));
    else if (!showNav) b = b.enableFeature(P.Feature.NAV_HIDDEN);
    if (title) b = b.setTitle(title);
    if (multi) b = b.enableFeature(P.Feature.MULTISELECT_ENABLED);
    b.build().setVisible(true);
  });
}

// ---------- plain-language errors (never a Google code or a console step) ----------
const TEXT = {
  "not-configured": ["Google Drive isn't switched on in ALSO yet.", "Google Drive belum diaktifkan di ALSO."],
  "picker-not-configured": ["Picking files from Google Drive isn't switched on in ALSO yet. The ALSO team is finishing it.", "Memilih file dari Google Drive belum diaktifkan di ALSO. Tim ALSO sedang menyelesaikannya."],
  "popup-closed": ["The Google window was closed before you allowed access. Try again and press Allow.", "Jendela Google ditutup sebelum akses diizinkan. Coba lagi dan tekan Izinkan."],
  "popup-blocked": ["Google's window didn't open. Tap the button again.", "Jendela Google tidak terbuka. Tekan tombolnya sekali lagi."],
  "not-granted": ["ALSO needs permission to use its own files in your Google Drive. Try again and tick the Drive box before you press Continue.", "ALSO memerlukan izin untuk file miliknya di Google Drive Anda. Coba lagi dan centang kotak Drive sebelum menekan Lanjutkan."],
  "auth": ["Your Google Drive connection has ended. Press Reconnect Google Drive.", "Koneksi Google Drive Anda berakhir. Tekan Hubungkan ulang Google Drive."],
  "no-access": ["Google Drive refused this. You may not have access to that file or folder.", "Google Drive menolak ini. Anda mungkin tidak memiliki akses ke file atau folder itu."],
  "not-found": ["That file or folder is no longer available in Google Drive, or you don't have permission to view it.", "File atau folder ini tidak lagi tersedia di Google Drive, atau Anda tidak memiliki izin untuk melihatnya."],
  "quota": ["That Google Drive is full. Free up space in Drive, then try again.", "Google Drive itu penuh. Kosongkan ruang di Drive, lalu coba lagi."],
  "no-google-account": ["That email address has no Google account, so Google Drive can't share with it.", "Alamat email itu tidak memiliki akun Google, sehingga Google Drive tidak dapat berbagi dengannya."],
  "rate": ["Google Drive is busy. Wait a minute and try again.", "Google Drive sedang sibuk. Tunggu sebentar lalu coba lagi."],
  "network": ["Couldn't reach Google. Check the internet connection and try again.", "Tidak dapat terhubung ke Google. Periksa koneksi internet lalu coba lagi."],
  "other": ["Google Drive couldn't do that. Try again in a moment.", "Google Drive tidak dapat melakukannya. Coba lagi sebentar lagi."]
};
export function driveErrorText(e, lang = "en") {
  const code = e && e.code && TEXT[e.code] ? e.code : (e instanceof DriveError ? "other" : "");
  if (!code) return (e && e.message) || String(e);
  return TEXT[code][lang === "id" ? 1 : 0];
}
