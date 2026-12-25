// assets/js/also-drive.js against a stand-in for Google (sign-in window, Drive REST, Picker).
// Checks the requests ALSO sends (drive.file plus metadata-only scope, private Drive listing, folder settings, sharing, uploads), how Google's errors
// become plain words, where the picker opens, and the message when the Picker key is not pasted yet.
// Run: node tests/drive-client.test.mjs
import * as G from '../assets/js/also-drive.js';
import { PICKER_API_KEY, GOOGLE_CLIENT_ID } from '../assets/js/also-drive-config.js';

let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } };
const reqs = [];
let replies = [];
const reply = (status, body, headers = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body, arrayBuffer: async () => new Uint8Array([5, 6]).buffer, headers: { get: k => headers[k] || null } });
const fetchFake = async (url, init = {}) => { reqs.push({ url, ...init }); const r = replies.shift(); return typeof r === 'function' ? r(url, init) : r };
let tokenOpts = null, consent = { access_token: 'tok1', expires_in: 3599, scope: G.SCOPE };
const google = { accounts: { oauth2: {
  initTokenClient: o => { tokenOpts = o; return { requestAccessToken: () => setTimeout(() => consent.error ? o.callback(consent) : o.callback(consent), 0) } },
  hasGrantedAllScopes: (r, ...scopes) => scopes.every(s => (r.scope || '').split(' ').includes(s)), revoke: () => {} } } };
let now = 1_000_000;
G.__setEnvironment({ fetch: fetchFake, google: () => google, storage: (() => { const s = store(); return () => s })(), loadScript: async () => {}, now: () => now });

t('the committed client id is the ALSO web client', GOOGLE_CLIENT_ID.startsWith('553775068834-') && GOOGLE_CLIENT_ID.endsWith('.apps.googleusercontent.com'));
t('Drive is configured once the client id is set', G.configured());
t('not connected before Allow', !G.connected());
replies = [reply(200, { user: { emailAddress: 'hendra@gmail.com', displayName: 'Hendra' } })];
const who = await G.connect({ hint: 'hendra@gmail.com' });
t('Connect requests drive.file plus metadata-only access', tokenOpts.scope === G.SCOPE && tokenOpts.scope.includes('https://www.googleapis.com/auth/drive.file') && tokenOpts.scope.includes('https://www.googleapis.com/auth/drive.metadata.readonly') && tokenOpts.client_id === GOOGLE_CLIENT_ID);
t('Connect tells Google which account to suggest', tokenOpts.login_hint === 'hendra@gmail.com');
t('after Allow ALSO knows which Google account is connected', who.email === 'hendra@gmail.com' && G.connected() && G.connectedEmail() === 'hendra@gmail.com');
t('requests carry the token', reqs[0].headers.Authorization === 'Bearer tok1' && reqs[0].url.includes('/drive/v3/about'));

replies = [reply(200, { id: 'F12345678901', name: 'ALSO - Rusun', webViewLink: 'https://drive.google.com/drive/folders/F12345678901' })];
const f = await G.createFolder('ALSO - Rusun');
const body = JSON.parse(reqs.slice(-1)[0].body);
t('the folder is created as a folder, and Editors (Admins) may share it', body.mimeType === 'application/vnd.google-apps.folder' && body.writersCanShare === true && body.name === 'ALSO - Rusun' && f.id === 'F12345678901');

// My Drive / ALSO / ALSO PROJECT ASSISTANT: ALSO tags its own two folders and finds them again by the tag, never by name
replies = [reply(200, { id: 'H12345678901', name: 'ALSO' })];
await G.createFolder('ALSO', '', 'home');
t('the ALSO folder is created at the top of My Drive with a hidden ALSO tag', JSON.parse(reqs.slice(-1)[0].body).appProperties?.also === 'home' && !JSON.parse(reqs.slice(-1)[0].body).parents);
replies = [reply(200, { files: [{ id: 'P12345678901', name: 'ALSO PROJECT ASSISTANT', parents: ['H12345678901'] }] })];
const pf = await G.findTaggedFolder('project-assistant', 'H12345678901');
let q = new URL(reqs.slice(-1)[0].url).searchParams.get('q');
t('finding ALSO PROJECT ASSISTANT asks for ALSO\'s tagged folder inside ALSO, not in the trash', pf.id === 'P12345678901' && /appProperties has \{ key='also' and value='project-assistant' \}/.test(q) && /'H12345678901' in parents/.test(q) && /trashed=false/.test(q));
replies = [reply(200, { files: [] })];
t('no tagged folder yet gives null (ALSO then makes it)', (await G.findTaggedFolder('home')) === null);
replies = [reply(200, { id: 'root0AAA' })];
t('ALSO reads the id of My Drive to spot older folders left loose there', (await G.rootFolderId()) === 'root0AAA' && /\/files\/root\?/.test(reqs.slice(-1)[0].url));
replies = [reply(200, { files: [{ id: 'S1', name: 'Plan.pdf' }] })];
const lf = await G.listFolder('W12345678901');
q = new URL(reqs.slice(-1)[0].url).searchParams.get('q');
t('ALSO\'s own file list asks only for files in that folder, not folders or trash', lf.length === 1 && /'W12345678901' in parents/.test(q) && /trashed=false/.test(q) && /mimeType!='application\/vnd\.google-apps\.folder'/.test(q));


replies = [
  reply(200, { files: [{ id: 'FOLDER1', name: '01 Drawings', mimeType: 'application/vnd.google-apps.folder', parents: ['W12345678901'] }], nextPageToken: 'page-2' }),
  reply(200, { files: [{ id: 'FILE2', name: 'Structure.pdf', mimeType: 'application/pdf', parents: ['W12345678901'] }] })
];
const allItems = await G.listFolderContents('W12345678901');
const pageCalls = reqs.slice(-2).map(x => new URL(x.url).searchParams);
t('the project browser retrieves folders and files across every Drive results page', allItems.length === 2 && allItems.some(x => x.mimeType === 'application/vnd.google-apps.folder') && pageCalls[0].get('pageSize') === '1000' && pageCalls[1].get('pageToken') === 'page-2');

replies = [reply(200, { files: [{ id: 'PERSONAL1', name: 'Private.pdf', mimeType: 'application/pdf', parents: ['root0AAA'] }] })];
const personalItems = await G.listMyDrive();
const personalParams = new URL(reqs.slice(-1)[0].url).searchParams;
t('personal Drive listing is scoped to the signed-in account root and requests metadata fields only', personalItems.length === 1 && personalItems[0].id === 'PERSONAL1' && personalParams.get('corpora') === 'user' && personalParams.get('q') === "'root' in parents and trashed=false" && !personalParams.get('fields').includes('content') && !personalParams.has('alt'));

replies = [reply(200, { id: 'perm1', role: 'reader' })];
await G.addPermission('F12345678901', 'elfaza@gmail.com', 'reader', 'Hendra shared the folder');
let last = reqs.slice(-1)[0];
t('sharing adds a user permission and Google emails the person', last.method === 'POST' && /\/files\/F12345678901\/permissions\?/.test(last.url) && /sendNotificationEmail=true/.test(last.url) && JSON.parse(last.body).emailAddress === 'elfaza@gmail.com' && JSON.parse(last.body).role === 'reader');
replies = [reply(204, null)];
await G.removePermission('F12345678901', 'perm1');
t('removing access deletes the permission', reqs.slice(-1)[0].method === 'DELETE');

// Google's errors in plain words
replies = [reply(400, { error: { message: "You are trying to invite x. Since there is no Google account associated with this email address, ...", errors: [{ reason: 'invalidSharingRequest' }] } })];
let err = await G.addPermission('F12345678901', 'vina@company.co.id', 'reader').catch(e => e);
t('an address without a Google account is recognised', err.code === 'no-google-account' && /no Google account/.test(G.driveErrorText(err)));
replies = [reply(403, { error: { message: 'quota', errors: [{ reason: 'storageQuotaExceeded' }] } })];
err = await G.getFile('x1234567890').catch(e => e);
t('a full Drive is recognised', err.code === 'quota' && /full/.test(G.driveErrorText(err)) && /penuh/.test(G.driveErrorText(err, 'id')));
replies = [reply(404, { error: { message: 'File not found' } })];
err = await G.getFile('x1234567890').catch(e => e);
t('a missing file is recognised', err.code === 'not-found');
t('no error text shows a Google code or a console step', ['auth', 'quota', 'no-access', 'not-found', 'rate', 'picker-not-configured'].every(c => !/console|API|OAuth|40\d/.test(G.driveErrorText({ code: c }))));
replies = [reply(401, { error: { message: 'Invalid Credentials' } })];
err = await G.getFile('x1234567890').catch(e => e);
t('an ended connection asks to reconnect, and the token is dropped', err.code === 'auth' && !G.connected() && /Reconnect/.test(G.driveErrorText(err)));

// Upload into the project folder
replies = [reply(200, { user: { emailAddress: 'ari@gmail.com' } })];
await G.connect();
const small = new Blob([new Uint8Array(100)], { type: 'application/pdf' }); small.name = 'Beam.pdf';
replies = [reply(200, { id: 'U12345678901', parents: ['F12345678901'] })];
const up = await G.upload(small, 'F12345678901', 'Beam.pdf');
last = reqs.slice(-1)[0];
t('a small file uploads in one request into the project folder', /upload\/drive\/v3\/files\?uploadType=multipart/.test(last.url) && /multipart\/related/.test(last.headers['Content-Type']) && up.id === 'U12345678901');
const text = await last.body.text();
t('the upload names the project folder as its parent', text.includes('"parents":["F12345678901"]') && text.includes('"name":"Beam.pdf"'));
const big = new Blob([new Uint8Array(6 * 1024 * 1024)], { type: 'application/pdf' }); big.name = 'DED.pdf';
replies = [reply(200, {}, { Location: 'https://www.googleapis.com/upload/drive/v3/files?upload_id=abc' }), reply(200, { id: 'U22345678901', parents: ['F12345678901'] })];
const up2 = await G.upload(big, 'F12345678901', 'DED.pdf');
t('a big file uses Google\'s resumable upload', /uploadType=resumable/.test(reqs.slice(-2)[0].url) && reqs.slice(-1)[0].method === 'PUT' && reqs.slice(-1)[0].url.includes('upload_id=abc') && up2.id === 'U22345678901');

// Picker
t('the picker is switched on exactly when the config file has a Picker key', G.pickerConfigured() === !!PICKER_API_KEY);
G.__setEnvironment({ config: { clientId: GOOGLE_CLIENT_ID, appId: '553775068834', pickerKey: '', uploadTab: false } });
t('with no Picker key the picker counts as not switched on', !G.pickerConfigured());
err = await G.pick({ folderId: 'F12345678901' }).catch(e => e);
t('with no Picker key, picking shows a plain "not switched on yet" message', err.code === 'picker-not-configured' && /isn't switched on/.test(G.driveErrorText(err)));
const built = { views: [], features: [] };
class DocsView { constructor() { this.o = {} } setIncludeFolders(v) { this.o.folders = v; return this } setSelectFolderEnabled(v) { this.o.selFolder = v; return this } setMode(m) { this.o.mode = m; return this } setParent(p) { this.o.parent = p; return this } setFileIds(i) { this.o.ids = i; return this } }
class DocsUploadView { constructor() { this.o = { upload: true } } setParent(p) { this.o.parent = p; return this } }
class PickerBuilder { addView(v) { built.views.push(v.o); return this } setOAuthToken(x) { built.token = x; return this } setDeveloperKey(k) { built.key = k; return this } setAppId(a) { built.app = a; return this } setLocale() { return this } setCallback(cb) { built.cb = cb; return this } setOrigin() { return this } setSize(w, h) { built.size = [w, h]; return this } setTitle() { return this } enableFeature(f) { built.features.push(f); return this } build() { return { setVisible: () => setTimeout(() => built.cb({ action: 'picked', docs: [{ id: 'X12345678901', name: 'A.pdf', mimeType: 'application/pdf', parentId: 'F12345678901' }] }), 0) } } }
google.picker = { DocsView, DocsUploadView, PickerBuilder, ViewId: { DOCS: 'docs' }, DocsViewMode: { LIST: 'list', GRID: 'grid' }, Feature: { NAV_HIDDEN: 'nav', MULTISELECT_ENABLED: 'multi' }, Response: { ACTION: 'action', DOCUMENTS: 'docs' }, Action: { PICKED: 'picked', CANCEL: 'cancel' }, Document: { ID: 'id', NAME: 'name', MIME_TYPE: 'mimeType', PARENT_ID: 'parentId' } };
G.__setEnvironment({ config: { clientId: GOOGLE_CLIENT_ID, appId: '553775068834', pickerKey: 'test-key', uploadTab: false } });
globalThis.window = { innerWidth: 390, innerHeight: 800 }; // a phone
const picked = await G.pick({ folderId: 'F12345678901' });
delete globalThis.window;
t('the picker opens at the project folder with the navigation pane hidden', built.views[0].parent === 'F12345678901' && built.features.includes('nav') && built.key === 'test-key' && built.app === '553775068834');
t('Google\'s window shows files as a grid and is sized to fit inside the screen', built.views[0].mode === 'grid' && Array.isArray(built.size) && built.size[0] === 366 && built.size[1] === 650);
t('the picker returns the chosen file with its folder', picked[0].id === 'X12345678901' && picked[0].parentId === 'F12345678901');
built.views = []; built.features = [];
G.__setEnvironment({ config: { clientId: GOOGLE_CLIENT_ID, appId: '553775068834', pickerKey: 'test-key', uploadTab: true } });
await G.pick({ folderId: 'F12345678901', upload: true });
t('with the Upload tab on, it saves into the project folder', built.views.some(v => v.upload && v.parent === 'F12345678901') && !built.features.includes('nav'));
built.views = []; built.features = [];
await G.pick({ fileIds: ['X12345678901'] });
t('getting a copy shows just that file', built.views[0].ids === 'X12345678901' && !built.views[0].parent && !built.views.some(v => v.upload));

// Google's sign-in code not loaded yet at the tap: ALSO loads it and asks for one more tap instead of opening a
// window the browser would block ("Required parameter is missing: response_type" when the browser re-opens it)
let gisHere = false; tokenOpts = null;
G.__setEnvironment({ google: () => gisHere ? google : undefined });
err = await G.connect().catch(e => e);
t('with Google\'s code still loading, Connect opens no window and asks for another tap', err.code === 'popup-blocked' && tokenOpts === null && /Tap the button again/.test(G.driveErrorText(err)) && !/pop-ups|setting/i.test(G.driveErrorText(err)));
gisHere = true; replies = [reply(200, { user: { emailAddress: 'hendra@gmail.com' } })];
await G.connect();
t('the next tap opens Google\'s window', !!tokenOpts && G.connected());

// The installed app on a phone: ALSO opens drive-return.html in the same window (no pop-up). That page goes to Google
// through Firebase's own sign-in page, so ALSO never sends Google a return address that isn't allowed yet.
{
  const local = store(); let went = '';
  G.disconnect(); tokenOpts = null;
  G.__setEnvironment({ standalone: () => true, mobile: () => true, local: () => local, navigate: u => { went = u }, origin: () => 'https://also-project-assistance.web.app', here: () => 'https://also-project-assistance.web.app/project-workspace-prototype.html?project=P1' });
  t('ALSO knows it runs as the installed app on a phone', G.isStandalone());
  G.connect({ hint: 'elfaza@gmail.com' });
  await new Promise(r => setTimeout(r, 0));
  const saved = JSON.parse(local.getItem('also.drive.redirect') || 'null');
  t('the installed app on a phone opens drive-return.html in the same window, with no pop-up', went === 'https://also-project-assistance.web.app/drive-return.html' && tokenOpts === null);
  t('it never sends Google a return address of its own (no redirect_uri_mismatch, nothing to set up in Google Cloud)', !/accounts\.google\.com|redirect_uri/.test(went));
  t('it remembers the page to come back to and the Google account to suggest', saved && /project=P1/.test(saved.back) && saved.hint === 'elfaza@gmail.com' && saved.started === false && saved.at > 0);
  // The installed app on a computer (Windows, Mac): Google's pop-up works there and needs no extra return address
  went = ''; tokenOpts = null; G.disconnect();
  G.__setEnvironment({ mobile: () => false });
  t('the installed app on a computer uses Google\'s pop-up, not the same window', !G.isStandalone());
  replies = [reply(200, { user: { emailAddress: 'reviewer@gmail.com' } })];
  await G.connect({ hint: 'reviewer@gmail.com' });
  t('so it never sends drive-return.html to Google (no redirect_uri_mismatch)', went === '' && !!tokenOpts && G.connected());
  G.__setEnvironment({ standalone: () => false });
}

// Switching to the ALSO account's Google account: Google lets the person pick the account
tokenOpts = null; replies = [reply(200, { user: { emailAddress: 'elfaza@gmail.com' } })];
await G.connect({ hint: 'elfaza@gmail.com', choose: true });
t('switching account asks Google to show the account picker, suggesting the ALSO account', tokenOpts && tokenOpts.prompt === 'select_account' && tokenOpts.login_hint === 'elfaza@gmail.com');

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
