// The notification sender (apps-script/push-sender/Code.gs), run in Node with stand-ins for the Apps Script services
// (UrlFetchApp, Utilities, CacheService, PropertiesService, ContentService). Firestore and Firebase Cloud Messaging are
// played by a fake that records every request. Sign-in tokens are real RS256 tokens signed with a test key.
// Run: node tests/push-sender.test.mjs (no installs needed).
import { readFileSync } from 'node:fs';
import { createSign, createVerify, generateKeyPairSync, createHash, createPublicKey } from 'node:crypto';
import vm from 'node:vm';
let pass = 0, fail = 0; const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const PROJECT = 'also-project-assistance', ORIGIN = 'https://also-project-assistance.web.app';

// ---------- keys ----------
const google = generateKeyPairSync('rsa', { modulusLength: 2048 });         // plays Google's securetoken signing key
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });       // someone else's key
const sa = generateKeyPairSync('rsa', { modulusLength: 2048 });             // the service account
const jwk = { ...google.publicKey.export({ format: 'jwk' }), kid: 'kid-1', alg: 'RS256', use: 'sig' };
const b64u = b => Buffer.from(b).toString('base64url');
function idToken({ sub = 'hendra', aud = PROJECT, iss = 'https://securetoken.google.com/' + PROJECT, exp = 3600, iat = 0, alg = 'RS256', kid = 'kid-1', key = google.privateKey } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const input = b64u(JSON.stringify({ alg, kid, typ: 'JWT' })) + '.' + b64u(JSON.stringify({ iss, aud, sub, user_id: sub, iat: now + iat, exp: now + exp, auth_time: now - 10, name: 'Hendrá' }));
  return input + '.' + createSign('RSA-SHA256').update(input).sign(key, 'base64url');
}
const saKey = JSON.stringify({ type: 'service_account', project_id: PROJECT, client_email: 'also-push@also-project-assistance.iam.gserviceaccount.com', private_key: sa.privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' });

// ---------- fake Google ----------
const toSigned = buf => Array.from(buf, b => b > 127 ? b - 256 : b);
const toBuf = arr => Buffer.from(arr.map(b => b & 255));
const db = { items: {}, devices: {} };
const fsTime = ms => new Date(ms).toISOString().replace('Z', '') + '123Z';   // Firestore gives microseconds
function putItem(uid, itemId, x) {
  const f = {}; for (const [k, v] of Object.entries(x)) f[k] = k === 'at' ? { timestampValue: fsTime(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) };
  db.items[`inbox/${uid}/items/${itemId}`] = f;
}
function putDevice(uid, id, token, lang = 'en', at = Date.now()) { (db.devices[uid] ||= []).push({ name: id, fields: { token: { stringValue: token }, lang: { stringValue: lang }, platform: { stringValue: 'android' }, updatedAt: { timestampValue: fsTime(at) } } }) }
let log = [], fcmFails = new Set(), jwkFetches = 0;
const resp = (code, body) => ({ getResponseCode: () => code, getContentText: () => typeof body === 'string' ? body : JSON.stringify(body) });
function route(url, o = {}) {
  log.push({ url, o });
  const auth = (o.headers || {}).Authorization;
  if (url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')) { jwkFetches++; return resp(200, { keys: [jwk] }) }
  if (url === 'https://oauth2.googleapis.com/token') {
    const [h, p, s] = o.payload.assertion.split('.');
    const good = createVerify('RSA-SHA256').update(h + '.' + p).verify(sa.publicKey, Buffer.from(s, 'base64url'));
    const claims = JSON.parse(Buffer.from(p, 'base64url'));
    if (!good || o.payload.grant_type !== 'urn:ietf:params:oauth:grant-type:jwt-bearer') return resp(400, { error: 'invalid_grant' });
    log.at(-1).claims = claims;
    return resp(200, { access_token: 'ya29.test', expires_in: 3600 });
  }
  if (auth !== 'Bearer ya29.test') return resp(401, { error: 'unauthenticated' });
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
  if (url === base + ':batchGet') {
    const names = JSON.parse(o.payload).documents;
    return resp(200, names.map(n => { const path = n.split('/documents/')[1]; return db.items[path] ? { found: { name: n, fields: db.items[path], createTime: 'x', updateTime: 'x' }, readTime: 'x' } : { missing: n, readTime: 'x' } }));
  }
  let m = new RegExp('^' + base.replace(/[()]/g, '\\$&') + '/pushDevices/([^/:]+):runQuery$').exec(url);
  if (m) { const q = JSON.parse(o.payload).structuredQuery; const list = (db.devices[m[1]] || []).slice().sort((a, b) => b.fields.updatedAt.timestampValue.localeCompare(a.fields.updatedAt.timestampValue)).slice(0, q.limit);
    return resp(200, list.length ? list.map(d => ({ document: { name: base + '/pushDevices/' + m[1] + '/devices/' + d.name, fields: d.fields }, readTime: 'x' })) : [{ readTime: 'x' }]) }
  if (url === `https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`) { const msg = JSON.parse(o.payload).message; return fcmFails.has(msg.message?.token || msg.token) ? resp(404, { error: { status: 'NOT_FOUND' } }) : resp(200, { name: 'projects/x/messages/1' }) }
  return resp(404, 'unknown ' + url);
}
let props = { SERVICE_ACCOUNT_KEY: saKey }, cache = new Map();
const ctx = {
  console, BigInt, JSON, Math, Date, Number, String, Array, Object, RegExp, encodeURIComponent,
  Logger: { log: () => {} },
  UrlFetchApp: { fetch: (u, o) => route(u, o), fetchAll: reqs => reqs.map(r => route(r.url, r)) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null }) },
  CacheService: { getScriptCache: () => ({ get: k => cache.has(k) ? cache.get(k) : null, put: (k, v) => cache.set(k, String(v)) }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ text: s, setMimeType() { return this } }) },
  Utilities: {
    DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
    computeDigest: (a, s) => toSigned(createHash('sha256').update(String(s), 'utf8').digest()),
    base64DecodeWebSafe: s => { if (/[^A-Za-z0-9_\-=]/.test(s) || s.length % 4) throw new Error('Could not decode string.'); return toSigned(Buffer.from(s, 'base64url')) },
    base64EncodeWebSafe: v => (typeof v === 'string' ? Buffer.from(v, 'utf8') : toBuf(v)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    computeRsaSha256Signature: (s, pem) => toSigned(createSign('RSA-SHA256').update(s).sign(pem)),
    newBlob: bytes => ({ getDataAsString: () => toBuf(bytes).toString('utf8') }),
    formatDate: d => d.toISOString().slice(0, 10).replace(/-/g, '')
  }
};
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../apps-script/push-sender/Code.gs', import.meta.url), 'utf8'), ctx);
const post = body => JSON.parse(ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text);
const fcm = () => log.filter(x => x.url.includes('fcm.googleapis.com')).map(x => JSON.parse(x.o.payload).message);
const reset = () => { log = []; };

// ---------- data: Hendra posts in Project Beta ----------
const now = Date.now();
putItem('elfaza', 'P_general', { kind: 'chat', projectId: 'P', projectName: 'Project Beta', channel: 'general', fromUid: 'hendra', fromName: 'Hendra', text: 'Rapat jam 9', link: '', read: false, at: now - 2000 });
putItem('vina', 'M1', { kind: 'mention', projectId: 'P', projectName: 'Project Beta', channel: 'general', fromUid: 'hendra', fromName: 'Hendra', text: '@Vina cek gambar', link: ORIGIN + '/project-workspace-prototype.html?project=P&review=D-1&markup=MK-1', read: false, at: now - 1000 });
putItem('vina', 'EVIL', { kind: 'mention', projectId: 'P', projectName: 'P', channel: 'general', fromUid: 'hendra', fromName: 'Hendra', text: 'x', link: 'https://evil.example/phish', read: false, at: now - 1000 });
putItem('elfaza', 'BYOTHER', { kind: 'chat', projectId: 'P', projectName: 'P', channel: 'x', fromUid: 'olga', fromName: 'Olga', text: 'not Hendra', link: '', read: false, at: now - 1000 });
putItem('elfaza', 'OLD', { kind: 'chat', projectId: 'P', projectName: 'P', channel: 'old', fromUid: 'hendra', fromName: 'Hendra', text: 'old', link: '', read: false, at: now - 3600e3 });
putItem('elfaza', 'READ', { kind: 'chat', projectId: 'P', projectName: 'P', channel: 'r', fromUid: 'hendra', fromName: 'Hendra', text: 'read', link: '', read: true, at: now - 1000 });
putItem('hendra', 'SELF', { kind: 'chat', projectId: 'P', projectName: 'P', channel: 's', fromUid: 'hendra', fromName: 'Hendra', text: 'self', link: '', read: false, at: now - 1000 });
putDevice('elfaza', 'phone', 'tok-elfaza-phone-' + 'a'.repeat(30), 'id', now - 1000);
putDevice('elfaza', 'laptop', 'tok-elfaza-laptop-' + 'b'.repeat(30), 'en', now - 5000);
putDevice('vina', 'tab', 'tok-vina-tab-' + 'c'.repeat(30), 'en');
putDevice('hendra', 'phone', 'tok-hendra-phone-' + 'd'.repeat(30), 'en');

t('opening the address shows that the sender is running', ctx.doGet().text === 'ALSO push sender is running.');
t('a request that is not JSON is refused', post('{nope').error === 'bad-request');

// 1. A chat message and a mention
let r = post({ idToken: idToken(), items: [{ uid: 'elfaza', itemId: 'P_general' }, { uid: 'vina', itemId: 'M1' }] });
let m = fcm();
t('a real chat item and a real mention are delivered', r.ok && r.items === 2 && r.sent === 3, JSON.stringify(r));
t("Elfaza's two devices each get the chat message", m.filter(x => x.token.startsWith('tok-elfaza')).length === 2);
const elfazaPhone = m.find(x => x.token.startsWith('tok-elfaza-phone'));
t('her phone is set to Indonesian, so the title is in Indonesian', elfazaPhone.webpush.data.title === 'Pesan baru di Project Beta · #general', elfazaPhone.webpush.data.title);
t('the text is the item text with the sender name', elfazaPhone.webpush.data.body === 'Hendra: Rapat jam 9');
t('a chat item opens the project chat channel', elfazaPhone.webpush.data.link === ORIGIN + '/project-workspace-prototype.html?project=P&channel=general#connect');
const vinaMsg = m.find(x => x.token.startsWith('tok-vina'));
t('the mention title names who mentioned her (English device)', vinaMsg.webpush.data.title === 'Hendra mentioned you in Project Beta');
t('the mention keeps its link to the marked-up document', vinaMsg.webpush.data.link === ORIGIN + '/project-workspace-prototype.html?project=P&review=D-1&markup=MK-1');
t('the tag lets a newer message replace the older one on the device', elfazaPhone.webpush.data.tag === 'elfaza_P_general');
t('every data value is text (FCM needs strings)', m.every(x => Object.values(x.webpush.data).every(v => typeof v === 'string')));
t('sent as urgent, kept up to a day if the device is off', m.every(x => x.webpush.headers.Urgency === 'high' && x.webpush.headers.TTL === '86400'));
const tok = log.find(x => x.url === 'https://oauth2.googleapis.com/token');
t('the service account asks Google only for messaging and database scopes', tok && tok.claims.scope === 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore' && tok.claims.aud === 'https://oauth2.googleapis.com/token' && tok.claims.exp - tok.claims.iat === 3600);
t('the device lists and the sends run in parallel batches (few round trips)', log.length <= 8, `(${log.length} requests)`);

// 2. Same items again: not sent twice
reset(); r = post({ idToken: idToken(), items: [{ uid: 'elfaza', itemId: 'P_general' }, { uid: 'vina', itemId: 'M1' }] });
t('the same items are never sent twice', r.ok && r.sent === 0 && fcm().length === 0, JSON.stringify(r));
// 3. A newer message in the same channel (same item id, new time) is sent again
putItem('elfaza', 'P_general', { kind: 'chat', projectId: 'P', projectName: 'Project Beta', channel: 'general', fromUid: 'hendra', fromName: 'Hendra', text: 'Lokasi lantai 2', link: '', read: false, at: Date.now() - 500 });
reset(); r = post({ idToken: idToken(), items: [{ uid: 'elfaza', itemId: 'P_general' }] });
t('a newer message in the same channel is delivered again', r.sent === 2 && fcm()[0].webpush.data.body === 'Hendra: Lokasi lantai 2');
t('the Google key list and the access token are reused, not fetched again', !log.some(x => x.url.includes('/jwk/') || x.url.includes('oauth2')));

// 4. Items that must not produce a notification
const none = (name, items) => { reset(); const x = post({ idToken: idToken(), items }); t(name, x.ok && x.sent === 0 && fcm().length === 0, JSON.stringify(x)) };
none('an item written by someone else cannot be sent by Hendra', [{ uid: 'elfaza', itemId: 'BYOTHER' }]);
none('an item older than 10 minutes is not sent', [{ uid: 'elfaza', itemId: 'OLD' }]);
none('an item already read is not sent', [{ uid: 'elfaza', itemId: 'READ' }]);
none("an item in the sender's own inbox is not sent", [{ uid: 'hendra', itemId: 'SELF' }]);
none('an item that does not exist is not sent', [{ uid: 'elfaza', itemId: 'NOPE' }]);
none('ids with path characters are ignored', [{ uid: '../x', itemId: 'P_general' }, { uid: 'elfaza', itemId: 'a/b' }]);
reset(); r = post({ idToken: idToken(), items: [{ uid: 'vina', itemId: 'EVIL' }] });
t('a link to another site is replaced by the project chat link', r.sent === 1 && fcm()[0].webpush.data.link.startsWith(ORIGIN + '/project-workspace-prototype.html?project=P'));
reset(); r = post({ idToken: idToken(), items: Array.from({ length: 80 }, (_, i) => ({ uid: 'elfaza', itemId: 'X' + i })) });
t('at most 50 items are looked up per call', JSON.parse(log.find(x => x.url.endsWith(':batchGet')).o.payload).documents.length === 50);

// 5. Sign-in checks
const refused = (name, token) => { reset(); const x = post({ idToken: token, items: [{ uid: 'vina', itemId: 'M1' }] }); t(name, x.ok === false && x.error === 'not-signed-in' && fcm().length === 0, JSON.stringify(x)) };
refused('no sign-in token: refused', '');
refused('a token signed with another key: refused', idToken({ key: stranger.privateKey }));
refused('a token for another Firebase project: refused', idToken({ aud: 'other-project' }));
refused('a token from another issuer: refused', idToken({ iss: 'https://accounts.google.com' }));
refused('an expired token: refused', idToken({ exp: -10 }));
refused('a token issued in the future: refused', idToken({ iat: 3600, exp: 7200 }));
refused('an unsigned token (alg none): refused', (() => { const p = idToken().split('.'); return b64u(JSON.stringify({ alg: 'none', kid: 'kid-1' })) + '.' + p[1] + '.' })());
refused('a token with an unknown key id: refused', idToken({ kid: 'kid-unknown' }));
refused('a token whose content was changed after signing: refused', (() => { const p = idToken().split('.'); const c = JSON.parse(Buffer.from(p[1], 'base64url')); c.sub = 'olga'; return p[0] + '.' + b64u(JSON.stringify(c)) + '.' + p[2] })());
t('an unknown key id makes the sender look at Google\'s key list again (keys rotate)', jwkFetches === 2, `(${jwkFetches})`);
refused('a second unknown key id within 5 minutes: refused without asking Google again', idToken({ kid: 'kid-other' }));
t('so made-up key ids cannot make the sender call Google over and over', jwkFetches === 2, `(${jwkFetches})`);

// 6. Test notification to your own devices
reset(); r = post({ idToken: idToken(), action: 'test', lang: 'id' });
t('"Send a test" reaches your own registered device', r.ok && r.devices === 1 && r.sent === 1 && fcm()[0].token.startsWith('tok-hendra') && fcm()[0].webpush.data.body === 'Notifikasi berfungsi di perangkat ini.', JSON.stringify(r));
reset(); r = post({ idToken: idToken({ sub: 'nodevice' }), action: 'test' });
t('with no registered device the test says so', r.ok && r.devices === 0 && r.sent === 0);
fcmFails.add('tok-vina-tab-' + 'c'.repeat(30));
putItem('vina', 'M2', { kind: 'mention', projectId: 'P', projectName: 'Project Beta', channel: 'general', fromUid: 'hendra', fromName: 'Hendra', text: 'x', link: '', read: false, at: Date.now() - 100 });
reset(); r = post({ idToken: idToken(), items: [{ uid: 'vina', itemId: 'M2' }] });
t('a device that no longer exists is counted as failed, nothing breaks', r.ok && r.sent === 0 && r.failed === 1, JSON.stringify(r));

// 7. Limits and setup
cache.clear(); let last;
for (let i = 0; i < 31; i++) last = post({ idToken: idToken({ sub: 'busy' }), items: [] });
t('more than 30 calls a minute from one person are refused', last.ok === false && last.error === 'too-many');
t('another person is not affected', post({ idToken: idToken({ sub: 'calm' }), items: [] }).ok === true);
props = {}; cache.clear();
t('without the service account key the sender says it is not set up', post({ idToken: idToken(), items: [{ uid: 'vina', itemId: 'M1' }] }).error === 'not-set-up');
props = { SERVICE_ACCOUNT_KEY: '{"type":"authorized_user"}' };
t('a key that is not a service account key is not accepted', post({ idToken: idToken(), items: [] }).error === 'not-set-up');
props = { SERVICE_ACCOUNT_KEY: saKey }; cache.clear();
const code = readFileSync(new URL('../apps-script/push-sender/Code.gs', import.meta.url), 'utf8');
t('no key or secret is written in the script', !/BEGIN PRIVATE KEY|ya29\.|AIza[0-9A-Za-z_-]{20,}/.test(code));
const manifest = JSON.parse(readFileSync(new URL('../apps-script/push-sender/appsscript.json', import.meta.url), 'utf8'));
t('the script asks only for permission to call web addresses (no Gmail, Drive or other access)', JSON.stringify(manifest.oauthScopes) === JSON.stringify(['https://www.googleapis.com/auth/script.external_request']));
t('it runs as the owner and anyone may call it (the sign-in check guards it)', manifest.webapp.executeAs === 'USER_DEPLOYING' && manifest.webapp.access === 'ANYONE_ANONYMOUS' && manifest.runtimeVersion === 'V8');

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
