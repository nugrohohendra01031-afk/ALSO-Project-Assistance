// Closed-app notifications on the device side: assets/js/also-push.js (turn on/off, device record, telling the sender),
// the bell's offer (assets/js/also-inbox.js) and sw.js (showing a notification and opening the right page on a tap).
// Firebase is replaced by small stand-ins that record what the app does. Run: node tests/push-client.test.mjs
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
let pass = 0, fail = 0; const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const ORIGIN = 'https://also-project-assistance.web.app';
const SENDER = 'https://script.google.com/macros/s/AKfycbx' + 'A'.repeat(60) + '/exec';
const VAPID = 'B' + 'x'.repeat(86);

// ---------- browser stand-ins ----------
const store = new Map();
globalThis.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
class FakeNotification { static permission = 'default'; static next = 'granted'; static async requestPermission() { FakeNotification.asked++; FakeNotification.permission = FakeNotification.next; return FakeNotification.permission } }
FakeNotification.asked = 0;
globalThis.window = globalThis; globalThis.Notification = FakeNotification; globalThis.PushManager = function () {};
Object.defineProperty(globalThis, 'location', { value: new URL(ORIGIN + '/project-management.html'), configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X710) Chrome/131', serviceWorker: { registered: [], register: async u => { navigator.serviceWorker.registered.push(u); return { scope: '/' } }, ready: Promise.resolve({}) } }, configurable: true });

// ---------- module stand-ins (same technique as the other tests: the app's file with its imports pointed at stubs) ----------
const dir = new URL('./.e2e-tmp/push/', import.meta.url); mkdirSync(dir, { recursive: true });
writeFileSync(new URL('cfg.mjs', dir), `export const PUSH_CONFIG = globalThis.__cfg;`);
writeFileSync(new URL('fb.mjs', dir), `export const app = { name: 'app' }; export const auth = { currentUser: null }; export const beforeSignOutHooks = [];`);
writeFileSync(new URL('data.mjs', dir), `export const db = { name: 'db' }; export const inboxWriteHooks = [];`);
writeFileSync(new URL('fs.mjs', dir), `export const writes = []; export const doc = (db, ...p) => p.join('/'); export const serverTimestamp = () => 'SERVER_TIME';
export const setDoc = async (path, data) => { if (globalThis.__failWrite) throw Object.assign(new Error('denied'), { code: 'permission-denied' }); writes.push({ op: 'set', path, data }) };
export const deleteDoc = async path => { writes.push({ op: 'delete', path }) };`);
writeFileSync(new URL('msg.mjs', dir), `export const calls = []; export const isSupported = async () => globalThis.__msgSupported !== false;
export const getMessaging = app => ({ app }); export const getToken = async (m, o) => { calls.push({ fn: 'getToken', o }); return globalThis.__token };
export const deleteToken = async () => { calls.push({ fn: 'deleteToken' }); return true };`);
globalThis.__cfg = { vapidKey: '', senderUrl: '' };
globalThis.__token = 'fcm-token-' + 'z'.repeat(60);
let src = readFileSync(new URL('../assets/js/also-push.js', import.meta.url), 'utf8')
  .replace('"./also-push-config.js"', '"./cfg.mjs"').replace('"./also-firebase.js"', '"./fb.mjs"').replace('"./also-data.js"', '"./data.mjs"')
  .replace('"https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"', '"./fs.mjs"').replace('"https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging.js"', '"./msg.mjs"');
t('the test reached every import of also-push.js', !/gstatic|also-(push-config|firebase|data)\.js"/.test(src));
writeFileSync(new URL('push.mjs', dir), src);
const P = await import(new URL('push.mjs', dir)), FS = await import(new URL('fs.mjs', dir)), MSG = await import(new URL('msg.mjs', dir));
const D = await import(new URL('data.mjs', dir)), FB = await import(new URL('fb.mjs', dir));
const I = await import('../assets/js/also-inbox.js');
const user = { uid: 'hendra', getIdToken: async () => 'id-token-of-hendra' };
let fetched = []; const fetchImpl = async (url, o) => { fetched.push({ url, o }); return { json: async () => ({ ok: true, devices: 1, sent: 1 }) } };

// ---------- 1. Nothing happens until both settings are filled in ----------
t('with empty settings, closed-app notifications are off', P.pushConfigured() === false && P.pushSupported() === false && P.pushPanelState(user) === '');
t('with empty settings, posting does not call any sender', await P.sendPush(user, [{ uid: 'elfaza', itemId: 'x' }], { fetchImpl }) === false && fetched.length === 0);
t('the bell keeps its old offer (pop-ups while a tab is open)', /while ALSO is open in a tab/.test(I.notifyPromptHTML('en', { push: P.pushPanelState(user) })));
t('only an Apps Script web app address is accepted as the sender', !P.pushConfigured({ vapidKey: VAPID, senderUrl: 'https://evil.example/exec' }) && !P.pushConfigured({ vapidKey: VAPID, senderUrl: SENDER.replace('/exec', '/dev') }) && P.pushConfigured({ vapidKey: VAPID, senderUrl: SENDER }));
t('a VAPID key must look like one', !P.pushConfigured({ vapidKey: 'paste here', senderUrl: SENDER }));
const cfgFile = readFileSync(new URL('../assets/js/also-push-config.js', import.meta.url), 'utf8');
const cfgValue = name => (cfgFile.match(new RegExp(name + ': "([^"]*)"')) || [])[1];
const shipped = { vapidKey: cfgValue('vapidKey'), senderUrl: cfgValue('senderUrl') };
t('the settings file has both values in a usable form, or both empty', (shipped.vapidKey === '' && shipped.senderUrl === '') || P.pushConfigured(shipped));

// ---------- 2. Turned on after a tap ----------
globalThis.__cfg.vapidKey = VAPID; globalThis.__cfg.senderUrl = SENDER;
t('with both settings, this device can use them', P.pushSupported() === true);
t('the bell offers notifications even when ALSO is closed', P.pushPanelState(user) === 'off' && /even when ALSO is closed/.test(I.notifyPromptHTML('en', { push: 'off' })) && /meskipun ALSO ditutup/.test(I.notifyPromptHTML('id', { push: 'off' })));
t('nothing is asked on page load', FakeNotification.asked === 0 && await P.refreshPush(user, 'en') === false && FakeNotification.asked === 0);
let res = await P.enablePush(user, 'id');
t('a tap asks the browser once and turns it on', res === 'granted' && FakeNotification.asked === 1, res);
const w = FS.writes.at(-1), dev = store.get('also.push.device');
t('this device is recorded under your own account, with a random device id', w.op === 'set' && w.path === 'pushDevices/hendra/devices/' + dev && /^[0-9a-f]{32}$/.test(dev));
t('the record holds only the address, language, kind of device and server time', JSON.stringify(Object.keys(w.data).sort()) === '["lang","platform","token","updatedAt"]' && w.data.token === globalThis.__token && w.data.lang === 'id' && w.data.platform === 'android' && w.data.updatedAt === 'SERVER_TIME');
t('the address comes from Firebase with the VAPID key and ALSO\'s own sw.js', MSG.calls[0].o.vapidKey === VAPID && navigator.serviceWorker.registered.includes('/sw.js') && MSG.calls[0].o.serviceWorkerRegistration);
t('it now shows as on, with Send a test and Turn off', P.pushOnHere(user) && P.pushPanelState(user) === 'on' && /Send a test/.test(I.notifyPromptHTML('en', { push: 'on' })) && /Turn off/.test(I.notifyPromptHTML('en', { push: 'on' })));
t('it is on for this account only', !P.pushOnHere({ uid: 'elfaza' }));
const pop = I.inboxPopups({ lang: () => 'en', quiet: () => P.pushOnHere(user) });
let shown = 0; globalThis.Notification = class extends FakeNotification { constructor() { super(); shown++ } }; globalThis.Notification.permission = 'granted';
pop([]); pop([{ id: 'a', kind: 'chat', read: false, at: 1, projectName: 'P', channel: 'general' }]);
t('while it is on, the open tab shows no second pop-up (sw.js shows it)', shown === 0);
globalThis.Notification = FakeNotification;

// ---------- 3. Posting tells the sender ----------
t('the app registers itself to hear every inbox write', D.inboxWriteHooks.length === 1);
fetched = [];
const refs = [{ uid: 'elfaza', itemId: 'P_general' }, { uid: 'hendra', itemId: 'self' }, ...Array.from({ length: 60 }, (_, i) => ({ uid: 'u' + i, itemId: 'M' + i }))];
await P.sendPush(user, refs, { fetchImpl });
const body = JSON.parse(fetched[0].o.body);
t('it posts to the sender address only', fetched.length === 1 && fetched[0].url === SENDER && fetched[0].o.method === 'POST');
t('as a simple request (no CORS preflight to Apps Script)', fetched[0].o.headers['Content-Type'].startsWith('text/plain'));
t('with your sign-in token and the written items (never your own, at most 50)', body.idToken === 'id-token-of-hendra' && body.items.length === 50 && !body.items.some(x => x.uid === 'hendra') && body.items[0].itemId === 'P_general');
t('no message text is sent: the sender reads the real item itself', Object.keys(body).join() === 'idToken,items' && Object.keys(body.items[0]).join() === 'uid,itemId');
t('a sender that cannot be reached never breaks posting', await P.sendPush(user, refs, { fetchImpl: async () => { throw new Error('offline') } }) === false);
fetched = []; const tr = await P.testPush(user, 'en', { fetchImpl });
t('"Send a test" asks the sender for a test to your own devices', JSON.parse(fetched[0].o.body).action === 'test' && tr.sent === 1 && /Test notification sent/.test(P.testResultText(tr, 'en')));
t('test results read plainly in both languages', /belum disiapkan/.test(P.testResultText({ ok: false, error: 'not-set-up' }, 'id')) && /not registered/.test(P.testResultText({ ok: true, devices: 0, sent: 0 }, 'en')));

// ---------- 4. Keeping it fresh, turning it off, signing out ----------
FS.writes.length = 0;
t('opening a page again the same day writes nothing', await P.refreshPush(user, 'id') === true && FS.writes.length === 0);
store.set('also.push.day', '2000-01-01');
t('once a day the address is refreshed (Firebase may change it)', await P.refreshPush(user, 'id') === true && FS.writes.length === 1);
await P.disablePush(user);
t('Turn off removes this device and its Firebase address', FS.writes.at(-1).op === 'delete' && FS.writes.at(-1).path === 'pushDevices/hendra/devices/' + dev && MSG.calls.some(c => c.fn === 'deleteToken') && !P.pushOnHere(user));
await P.enablePush(user, 'en'); FB.auth.currentUser = user;
t('signing out first removes this device (a shared computer stops getting your notifications)', FB.beforeSignOutHooks.length === 1 && (await FB.beforeSignOutHooks[0](), FS.writes.at(-1).op === 'delete' && !P.pushOnHere(user)));
await P.enablePush(user, 'en'); FakeNotification.permission = 'denied';
t('if permission is taken back in the browser, the device record is removed on the next visit', await P.refreshPush(user, 'en') === false && FS.writes.at(-1).op === 'delete');
t('a blocked browser gets a plain explanation instead of a button', P.pushPanelState(user) === 'blocked' && /blocked/.test(I.notifyPromptHTML('en', { push: 'blocked' })) && !/<button/.test(I.notifyPromptHTML('en', { push: 'blocked' })));
FakeNotification.permission = 'default'; FakeNotification.next = 'denied';
t('saying no in the browser leaves it off', await P.enablePush(user, 'en') === 'denied' && !P.pushOnHere(user));
FakeNotification.next = 'granted'; FakeNotification.permission = 'default'; globalThis.__failWrite = true;
t('if the device cannot be recorded, it reports failed and stays off', await P.enablePush(user, 'en') === 'failed' && !P.pushOnHere(user));
globalThis.__failWrite = false;
t('kinds of device', P.platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131') === 'windows' && P.platformOf('Mozilla/5.0 (iPad; CPU OS 17_0)') === 'ios' && P.platformOf('Mozilla/5.0 (Linux; Android 13; HUAWEI)') === 'android');

// ---------- 5. sw.js: showing the notification and opening the right page ----------
const handlers = {}, notes = [], opened = [], navigated = [];
let windows = [];
const self = { location: new URL(ORIGIN + '/sw.js'), addEventListener: (n, f) => { handlers[n] = f }, skipWaiting() {},
  registration: { showNotification: async (title, o) => { notes.push({ title, o }) } },
  clients: { claim: async () => {}, matchAll: async () => windows, openWindow: async u => { opened.push(u) } } };
vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, URL, Response: class {}, fetch: async () => ({}), String, console });
const push = async data => { let p; handlers.push({ data: { json: () => data }, waitUntil: x => { p = x } }); await p };
await push({ data: { title: 'Hendra mentioned you in Project Beta', body: 'Hendra: cek gambar', link: ORIGIN + '/project-workspace-prototype.html?project=P&review=D-1', tag: 'vina_M1', kind: 'mention' }, from: '1234', fcmMessageId: 'x' });
t('a push shows a notification with the title and text', notes[0].title === 'Hendra mentioned you in Project Beta' && notes[0].o.body === 'Hendra: cek gambar');
t('it uses the ALSO icon and a tag, so a newer message replaces the older one', notes[0].o.icon === '/assets/icons/icon-192.png' && notes[0].o.tag === 'also-vina_M1' && notes[0].o.renotify === true);
await push({ data: { title: 'x', link: 'https://evil.example/phish' } });
t('a link to another site is never opened: it becomes the ALSO portfolio', notes[1].o.data.link === ORIGIN + '/project-management.html');
let p; handlers.push({ data: null, waitUntil: x => { p = x } }); await p;
t('an empty push still shows a plain ALSO notification (browsers require one)', notes[2].title === 'ALSO Project Assistant');
const click = async link => { let q; let closed = false; handlers.notificationclick({ notification: { data: { link }, close: () => { closed = true } }, waitUntil: x => { q = x } }); await q; return closed };
t('a tap with ALSO closed opens the linked page in the app', await click(ORIGIN + '/project-workspace-prototype.html?project=P&review=D-1') && opened[0] === ORIGIN + '/project-workspace-prototype.html?project=P&review=D-1');
windows = [{ url: ORIGIN + '/project-management.html', focus: async function () { return this }, navigate: async u => { navigated.push(u) } }];
await click(ORIGIN + '/project-workspace-prototype.html?project=P&channel=general#connect');
t('a tap with ALSO open brings it forward on that page (no second window)', navigated[0] === ORIGIN + '/project-workspace-prototype.html?project=P&channel=general#connect' && opened.length === 1);
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
t('sw.js still caches nothing', !/caches\.|cache\.put|addAll/.test(sw));

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
