// Number (or dot) on the installed app's icon for unread notifications (assets/js/also-badge.js, sw.js, also-inbox.js).
// Owner, 2026-12-24: "add notice badge on the apps for every received notification to make the users stay updated".
// No emulator. Needs: npm i --no-save fake-indexeddb@6 jsdom@26
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let pass = 0, fail = 0;
const t = (n, c, x = '') => { if (c) { pass++; console.log('PASS', n, x) } else { fail++; console.log('FAIL', n, x) } };
const ORIGIN = 'https://also-project-assistance.web.app';
const B = await import('../assets/js/also-badge.js');
const readCount = () => new Promise(res => { const q = indexedDB.open(B.BADGE_DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => { const db = q.result, g = db.transaction('kv').objectStore('kv').get('count'); g.onsuccess = () => { res(g.result); db.close() } } });

// ---------- 1. the open page sets the exact unread count ----------
const calls = [];
let shownNotes = [];
const note = tag => { const n = { tag, closed: false, close() { n.closed = true } }; return n };
const nav = { setAppBadge: async n => { calls.push(['set', n]) }, clearAppBadge: async () => { calls.push(['clear']) },
  serviceWorker: { getRegistration: async () => ({ getNotifications: async () => shownNotes.filter(n => !n.closed) }) } };
const items = [{ id: 'P1_general', read: false, at: 1 }, { id: 'M7', read: false, at: 2 }, { id: 'M3', read: true, at: 3 }, { id: 'notice:n1', read: false, at: 4 }];
t('nothing happens before the inbox has loaded (no wrong zero on page open)', await B.syncAppBadge([], { uid: 'hendra', loaded: false, nav }) === null && calls.length === 0);
shownNotes = [note('also-hendra_M7'), note('also-hendra_M3'), note('also-P1_general'), note('also-hendra_P1_general'), note('other-app')];
const n1 = await B.syncAppBadge(items, { uid: 'hendra', nav });
t('the icon shows the number of unread items', n1 === 3 && calls.at(-1)[0] === 'set' && calls.at(-1)[1] === 3, JSON.stringify(calls));
t('notifications of items already read are cleared (Android\'s dot follows them)', shownNotes[1].closed === true);
t('notifications of unread items stay, whether shown by the open page or while ALSO was closed', !shownNotes[0].closed && !shownNotes[2].closed && !shownNotes[3].closed);
t('another app\'s notification is never touched', !shownNotes[4].closed);
await new Promise(r => setTimeout(r, 50));
t('the count is kept for the service worker', await readCount() === 3);
const before = calls.length;
await B.syncAppBadge(items, { uid: 'hendra', nav });
t('the same list again changes nothing (no extra work on every repaint)', calls.length === before);
const allRead = items.map(x => ({ ...x, read: true }));
await B.syncAppBadge(allRead, { uid: 'hendra', nav });
t('when everything is read, the number goes away', calls.at(-1)[0] === 'clear', JSON.stringify(calls.at(-1)));
t('…and every ALSO notification in the shade is cleared, so no dot stays on Android', shownNotes.slice(0, 4).every(n => n.closed));
await new Promise(r => setTimeout(r, 50));
t('…and the kept count is 0', await readCount() === 0);
B.resetBadgeMemo();
t('no Badging API (Android): no error, the count is still returned', await B.syncAppBadge(items, { uid: 'hendra', nav: { serviceWorker: nav.serviceWorker } }) === 3);
t('item id from a notification tag', B.notificationItemId('also-hendra_P1_general', 'hendra') === 'P1_general' && B.notificationItemId('also-P1_general', 'hendra') === 'P1_general' && B.notificationItemId('x', 'hendra') === null);

// ---------- 2. sw.js adds one for each notification that arrives while ALSO is closed ----------
B.resetBadgeMemo();
await B.storeBadgeCount(2);
const handlers = {}, notes = [], badge = [];
const self = { location: new URL(ORIGIN + '/sw.js'), addEventListener: (n, f) => { handlers[n] = f }, skipWaiting() {},
  navigator: { setAppBadge: async n => { badge.push(n) } },
  registration: { showNotification: async (title, o) => { notes.push({ title, o }) } },
  clients: { claim: async () => {}, matchAll: async () => [], openWindow: async () => {} } };
vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, URL, Response: class {}, fetch: async () => ({}), String, Number, Math, Promise, console, indexedDB });
const push = async data => { let p; handlers.push({ data: { json: () => data }, waitUntil: x => { p = x } }); await p };
await push({ data: { title: 'Hendra mentioned you', body: 'cek', tag: 'vina_M1', kind: 'mention' } });
t('a notification while ALSO is closed raises the number on the icon by one', notes.length === 1 && badge.at(-1) === 3, JSON.stringify(badge));
await push({ data: { title: 'New message', body: 'x', tag: 'vina_P_general', kind: 'chat' } });
t('…and again for the next one', badge.at(-1) === 4 && await readCount() === 4);
await push({ data: { title: 'ALSO test', body: 'x', tag: 'test', kind: 'test' } });
t('the test notification does not change the number', badge.at(-1) === 4 && notes.length === 3);
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
t('sw.js still caches nothing', !/caches\.|cache\.put|addAll/.test(sw));

// ---------- 3. Android: open-page pop-ups go through the service worker (into the shade) ----------
const { JSDOM } = await import('jsdom');
const dom = new JSDOM('<!doctype html><body></body>', { url: ORIGIN + '/project-workspace-prototype.html' });
const swNotes = [];
class AndroidNotification { constructor() { throw new TypeError("Failed to construct 'Notification': Illegal constructor. Use ServiceWorkerRegistration.showNotification() instead.") } static permission = 'granted' }
Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, location: dom.window.location });
dom.window.Notification = AndroidNotification; globalThis.Notification = AndroidNotification;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { serviceWorker: { getRegistration: async () => ({ showNotification: async (title, o) => { swNotes.push({ title, o }) } }) } } });
const I = await import('../assets/js/also-inbox.js');
const pop = I.inboxPopups({ lang: () => 'en' });
const base = [{ id: 'P1_general', kind: 'chat', projectId: 'P1', projectName: 'Rusun', channel: 'general', fromName: 'Elfaza', text: 'lama', read: false, at: 1 }];
pop(base);
pop([{ ...base[0], text: 'Cek kolom K3', at: 2 }]);
await new Promise(r => setTimeout(r, 20));
t('on Android a new message is shown through the service worker (it goes into the shade and dots the icon)', swNotes.length === 1 && /New message in Rusun/.test(swNotes[0].title) && /Elfaza: Cek kolom K3/.test(swNotes[0].o.body) && swNotes[0].o.tag === 'also-P1_general', JSON.stringify(swNotes));
t('…and a tap on it opens that chat in ALSO', new URL(swNotes[0].o.data.link).origin === ORIGIN && /channel=general/.test(swNotes[0].o.data.link));

// ---------- 4. both app pages keep the icon in step with the bell ----------
for (const f of ['project-management.html', 'project-workspace-prototype.html']) {
  const h = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  t(`${f} sets the icon number from the inbox once it has loaded`, /import \* as B from "\.\/assets\/js\/also-badge\.js"/.test(h) && /B\.syncAppBadge\(inboxAll\(\),\{uid:[^}]*loaded:!!inbox\.loaded\}\)/.test(h) && /inbox\.items=items;inbox\.loaded=true/.test(h));
}

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
