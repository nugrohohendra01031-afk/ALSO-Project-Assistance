// The bell's list and pop-ups (assets/js/also-inbox.js) and installing the app from the browser
// (manifest.webmanifest, sw.js, assets/js/also-pwa.js). Runs in jsdom: npm i --no-save jsdom@26
import { JSDOM } from 'jsdom';
import { readFileSync, existsSync } from 'node:fs';
let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const ORIGIN = 'https://also-project-assistance.web.app';
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="out"></div><button data-install-app hidden></button></body></html>', { url: ORIGIN + '/project-management.html', pretendToBeVisual: true });
const w = dom.window;
const shown = [];
class FakeNotification { constructor(title, opts) { this.title = title; this.opts = opts; shown.push(this) } close() {} }
FakeNotification.permission = 'default';
FakeNotification.requestPermission = async () => { FakeNotification.permission = 'granted'; return 'granted' };
Object.assign(globalThis, { window: w, document: w.document, location: w.location, localStorage: w.localStorage, Notification: FakeNotification });
w.Notification = FakeNotification;
const I = await import('../assets/js/also-inbox.js');
const now = Date.now();
const items = [
  { id: 'P1_general', kind: 'chat', projectId: 'P1', projectName: 'Project Beta', channel: 'general', fromName: 'Hendra', text: 'Rapat <b>jam 9</b>', link: '', read: false, at: now - 60000 },
  { id: 'm1', kind: 'mention', projectId: 'P1', projectName: 'Project Beta', channel: 'general', fromName: 'Hendra', text: '@Elfaza cek', link: ORIGIN + '/project-workspace-prototype.html?project=P1&review=D-1&markup=MK-1', read: false, at: now - 30000 },
  { id: 'P2_doc_D-9', kind: 'update', projectId: 'P2', projectName: 'Gedung Server', channel: 'documents', fromName: 'Ali', text: 'Registered S-01', link: 'https://evil.example/x', read: true, at: now - 90000 }
];
const notices = [{ id: 'n1', type: 'terms', date: new Date(now - 10000).toISOString(), title: 'Terms updated', title_id: 'Ketentuan diperbarui', body: 'Read the new terms.', link: '/terms.html' }];

// ---- list ----
let all = items.concat(I.noticeItems(notices, 'uE', 'en'));
t('unread count covers project items and notices', I.inboxUnread(all) === 3);
const out = w.document.getElementById('out');
out.innerHTML = I.inboxRowsHTML(all, { lang: 'en' });
const rows = [...out.querySelectorAll('.inbox-row')];
t('high-priority document status pins above other notifications (notices, mentions, chat newest first)', rows.length === 4 && rows[0].dataset.inboxId === 'P2_doc_D-9' && rows[1].dataset.inboxId === 'notice:n1' && rows[2].dataset.inboxId === 'm1');
t('message text is shown as text, never as page code', !out.querySelector('.inbox-text b b') && /Rapat <b>jam 9<\/b>/.test(out.textContent));
t('a mention says who mentioned you and in which project', /Hendra mentioned you in Project Beta/.test(rows[2].textContent));
t('the filter lists every project and ALSO notices', [...out.querySelectorAll('.inbox-filter option')].map(o => o.textContent).join('|') === 'Everything|ALSO notices|Project Beta|Gedung Server' || [...out.querySelectorAll('.inbox-filter option')].map(o => o.value).join('|') === '|P1|P2|notices', [...out.querySelectorAll('.inbox-filter option')].map(o => o.value).join('|'));
out.innerHTML = I.inboxRowsHTML(all, { lang: 'en', filter: 'P2' });
t('filtering by project shows only that project', [...out.querySelectorAll('.inbox-row')].map(r => r.dataset.inboxId).join() === 'P2_doc_D-9');
out.innerHTML = I.inboxRowsHTML(all, { lang: 'en', filter: 'notices' });
t('filtering ALSO notices shows only notices', [...out.querySelectorAll('.inbox-row')].map(r => r.dataset.inboxId).join() === 'notice:n1');
out.innerHTML = I.inboxRowsHTML(I.noticeItems(notices, 'uE', 'id'), { lang: 'id' });
t('Indonesian notice title', /Ketentuan diperbarui/.test(out.textContent));
I.markNoticesRead('uE', ['notice:n1']);
t('a read notice stays read for that account on this device', I.noticeItems(notices, 'uE').every(x => x.read) && I.noticeItems(notices, 'other').every(x => !x.read));
// ---- high-priority document status, sticky non-clearable items, and Clear / Clear all ----
{
  const stickyDoc = { id: 'P1_doc_D-1', kind: 'update', docId: 'D-1', docStage: 'returned', actionRequired: true, priority: 'high', projectId: 'P1', projectName: 'Project Beta', channel: 'documents', fromName: 'Ari', text: 'Returned for revision: Plan A (P01).', guidance: 'What to do: Open markups and submit P02.', link: ORIGIN + '/project-workspace-prototype.html?project=P1&review=D-1', read: false, at: now - 120000 };
  const memberJoin = { id: 'P1_drive_access-u2', kind: 'request', projectId: 'P1', projectName: 'Project Beta', channel: 'members', fromName: 'Ari', text: 'Ari joined as Member. Google Drive access is pending Owner authorisation.', link: '', read: true, at: now - 1000 };
  out.innerHTML = I.inboxRowsHTML([items[0], memberJoin], { lang: 'en' });
  t('pending member Drive notice remains sticky after it is read', I.isStickyInboxItem(memberJoin) && !!out.querySelector('[data-inbox-lock="P1_drive_access-u2"]') && !out.querySelector('[data-inbox-clear="P1_drive_access-u2"]'));
  t('pending member Drive notice is clearly labelled', /Project member joined · Drive access pending/.test(out.textContent));
  const stampDoc = { id: 'P1_doc_D-2', kind: 'update', docId: 'D-2', docStage: 'under_review', actionRequired: false, priority: 'high', projectId: 'P1', projectName: 'Project Beta', channel: 'documents', fromName: 'Ari', text: 'Status: Under review — Ari stamped REVIEWED on sheet 1.', guidance: 'Wait for Close review — no action needed yet.', link: ORIGIN + '/project-workspace-prototype.html?project=P1&review=D-2', read: false, at: now - 5000 };
  out.innerHTML = I.inboxRowsHTML([items[0], stampDoc, stickyDoc], { lang: 'en' });
  const r2 = [...out.querySelectorAll('.inbox-row')];
  t('action-required document status pins above informational doc status and chat', r2[0].dataset.inboxId === 'P1_doc_D-1' && r2[1].dataset.inboxId === 'P1_doc_D-2' && r2[2].dataset.inboxId === 'P1_general');
  t('high-priority section header and guidance text render cleanly', /HIGH PRIORITY · DOCUMENT STATUS/.test(out.textContent) && /What to do: Open markups and submit P02\./.test(out.textContent) && /ACTION REQUIRED · REVISE/.test(out.textContent));
  t('sticky action-required doc item has lock icon and NO Clear button', I.isStickyInboxItem(stickyDoc) && !out.querySelector('[data-inbox-clear="P1_doc_D-1"]') && !!out.querySelector('[data-inbox-lock="P1_doc_D-1"]'));
  t('ordinary chat and informational doc items have Clear buttons, and Clear all appears', !I.isStickyInboxItem(items[0]) && !I.isStickyInboxItem(stampDoc) && !!out.querySelector('[data-inbox-clear="P1_general"]') && !!out.querySelector('[data-inbox-clear="P1_doc_D-2"]') && !!out.querySelector('[data-inbox-clear-all]'));
  out.innerHTML = I.inboxRowsHTML([stickyDoc], { lang: 'en' });
  t('when ONLY sticky doc status items exist, Clear all button is hidden', !out.querySelector('[data-inbox-clear-all]'));
  I.dismissNotices('uE', ['notice:n1']);
  t('dismissNotices clears a notice for that account only', I.noticeItems(notices, 'uE').length === 0 && I.noticeItems(notices, 'other').length === 1);
}
out.innerHTML = I.inboxRowsHTML([], { lang: 'en' });
t('empty bell explains what will show there', /Messages, @mentions and document updates from all your projects/.test(out.textContent));

// ---- where an item leads ----
t('a mention opens the markup link of this app', I.inboxTarget(items[1]) === items[1].link);
const chatUrl = new URL(I.inboxTarget(items[0]));
t('a chat item opens that project on its channel', chatUrl.pathname === '/project-workspace-prototype.html' && chatUrl.searchParams.get('project') === 'P1' && chatUrl.searchParams.get('channel') === 'general' && chatUrl.hash === '#connect');
t('a link to another site is never followed', new URL(I.inboxTarget(items[2])).origin === ORIGIN);

// ---- pop-ups ----
t('the pop-up offer shows while permission was never asked', /Turn on notifications/.test(I.notifyPromptHTML('en')));
I.notifyNotNow();
t('"Not now" is remembered', I.notifyPromptHTML('en') === '');
w.localStorage.removeItem('also.notify.notNow');
t('asking happens only when called (after a click)', FakeNotification.permission === 'default' && await I.askNotify() === 'granted');
t('no offer once allowed', I.notifyPromptHTML('en') === '');
let clicked = null;
const pop = I.inboxPopups({ lang: () => 'en', onClick: x => { clicked = x.id } });
pop(items);
t('items already there when the page opens do not pop up', shown.length === 0);
pop([{ ...items[0], text: 'Lokasi lantai 2', at: now }, items[1], items[2]]);
t('a newer message pops up once, with who and what', shown.length === 1 && /New message in Project Beta/.test(shown[0].title) && /Hendra: Lokasi lantai 2/.test(shown[0].opts.body));
shown[0].onclick();
t('clicking the pop-up opens the item', clicked === 'P1_general');
pop([{ ...items[0], text: 'Lokasi lantai 2', at: now }, items[1], items[2]]);
t('the same item does not pop up twice', shown.length === 1);

// ---- install from the browser ----
const man = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
t('manifest names the app and opens the projects page in its own window', man.name === 'ALSO Project Assistant' && man.short_name === 'ALSO' && man.display === 'standalone' && man.start_url.startsWith('/project-management.html') && man.scope === '/');
const png = p => { const b = readFileSync(new URL('..' + p, import.meta.url)); return b.slice(1, 4).toString() === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null };
t('icons exist at the sizes they declare (192, 512, maskable 512)', man.icons.length === 3 && man.icons.every(i => { const d = png(i.src); return d && i.sizes === d[0] + 'x' + d[1] }) && man.icons.some(i => i.purpose === 'maskable'));
for (const f of ['index.html', 'project-management.html', 'project-workspace-prototype.html']) {
  const h = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  t(f + ' links the manifest, icons and install script', h.includes('<link rel="manifest" href="manifest.webmanifest">') && h.includes('assets/js/also-pwa.js') && h.includes('apple-touch-icon'));
}
t('both app pages have an Install app button', ['project-management.html', 'project-workspace-prototype.html'].every(f => readFileSync(new URL('../' + f, import.meta.url), 'utf8').includes('data-install-app hidden')));
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
t('the service worker caches nothing, so a new release is always served', !/caches\.|cache\.put|addAll/.test(sw));
t('it only handles this site\'s own page loads (Firebase and sign-in untouched)', /r\.mode !== "navigate"/.test(sw) && /origin !== self\.location\.origin/.test(sw) && /r\.method !== "GET"/.test(sw));
const fb = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'));
t('sw.js and the manifest are never kept stale by the browser', fb.hosting.headers.some(h => h.source === '/sw.js' && h.headers.some(x => x.value === 'no-cache')) && fb.hosting.headers.some(h => h.source === '**/*.webmanifest'));
// also-pwa.js: Android/Chrome install prompt
const pwaSrc = readFileSync(new URL('../assets/js/also-pwa.js', import.meta.url), 'utf8');
async function pwaPage(ua, standalone = false) {
  const d = new JSDOM('<!doctype html><body><button data-install-app hidden>Install app</button></body>', { url: ORIGIN + '/project-management.html', runScripts: 'outside-only', pretendToBeVisual: true });
  Object.defineProperty(d.window.navigator, 'userAgent', { value: ua, configurable: true });
  d.window.matchMedia = () => ({ matches: standalone });
  d.window.alertText = ''; d.window.alert = m => { d.window.alertText = m };
  d.window.eval(pwaSrc); await new Promise(r => setTimeout(r, 50)); return d.window;
}
let pw = await pwaPage('Mozilla/5.0 (Linux; Android 14) Chrome/131');
const btn = () => pw.document.querySelector('[data-install-app]');
t('no Install button until the browser offers installing', btn().hidden === true);
let prompted = 0; const ev = new pw.Event('beforeinstallprompt'); ev.prompt = () => { prompted++ }; ev.userChoice = Promise.resolve({ outcome: 'accepted' });
pw.dispatchEvent(ev);
t('the browser offers it: Install app appears', btn().hidden === false && btn().textContent === 'Install app');
btn().click();
t('pressing it opens the browser\'s own install prompt', prompted === 1);
pw = await pwaPage('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1');
t('on iPhone the button shows the Add to Home Screen steps', btn().hidden === false && (btn().click(), /Add to Home Screen/.test(pw.alertText)));
pw = await pwaPage('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1', true);
t('once installed, no Install button', btn().hidden === true);

// ---- What's new (owner, 2026-12-25): every user sees what was upgraded, once, and can read it again in the bell ----
{
  const ann = JSON.parse(readFileSync(new URL('../announcements.json', import.meta.url), 'utf8'));
  const newest = ann.items.filter(x => (x.type || 'update') === 'update').sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  t('announcements.json has a What\'s new entry with short lines in English and Indonesian', newest && Array.isArray(newest.items) && newest.items.length >= 3 && Array.isArray(newest.items_id) && newest.items_id.length === newest.items.length && newest.title && newest.title_id);
  t('ids are unique', new Set(ann.items.map(x => x.id)).size === ann.items.length);
  const uid = 'uWN';
  const pending = I.whatsNewPending(ann.items, uid);
  t('a user who has not seen the newest upgrade gets it once', pending && pending.id === newest.id);
  let closed = 0;
  const card = I.showWhatsNew(pending, { lang: 'en', onClose: () => { closed++ } });
  t('the card shows the title and every line', card && /What's new/i.test(card.textContent) && card.querySelectorAll('li').length === newest.items.length && card.textContent.includes(newest.items[0].slice(0, 30)));
  I.markWhatsNewShown(uid, pending.id);
  card.querySelector('[data-whatsnew-close]').click();
  t('Got it closes the card', closed === 1 && !w.document.getElementById('alsoWhatsNew'));
  t('…and it is not shown again to that user', I.whatsNewPending(ann.items, uid) === null);
  t('another user on the same device still gets it once', !!I.whatsNewPending(ann.items, 'uOther'));
  const id = I.showWhatsNew(newest, { lang: 'id' });
  t('in Indonesian the card uses the Indonesian lines, English technical terms kept', /YANG BARU/.test(id.textContent) && id.textContent.includes(newest.items_id[0].slice(0, 20)));
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  t('Escape closes it', !w.document.getElementById('alsoWhatsNew'));
  const rowsN = I.noticeItems(ann.items, 'uOther', 'en');
  t('the upgrade also stays in the bell as an ALSO notice', rowsN.some(x => x.id === 'notice:' + newest.id && x.kind === 'notice'));
  const next = [{ id: 'later-update', type: 'update', date: new Date(Date.parse(newest.date) + 86400000).toISOString(), title: 'Next upgrade', items: ['One more thing'] }].concat(ann.items);
  t('the next upgrade is shown again, once', I.whatsNewPending(next, uid) && I.whatsNewPending(next, uid).id === 'later-update');
  const terms = [{ id: 'terms-x', type: 'terms', date: new Date(Date.parse(newest.date) + 2 * 86400000).toISOString(), title: 'Terms' }].concat(ann.items);
  I.markWhatsNewShown('uT', newest.id);
  t('a terms notice is not a What\'s new card', I.whatsNewPending(terms, 'uT') === null);
}

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
