// ALSO Project Assistant: notification sender (Google Apps Script web app, free, under the owner's own Google account).
//
// What it does: when someone posts in a project chat, @mentions a person, changes a document or asks for file access,
// their app writes a small item into each recipient's inbox (inbox/{uid}/items, checked by firestore.rules) and then
// calls this script with the sender's Firebase sign-in token and the list of items it just wrote. This script:
//   1. checks the sign-in token itself (Google's public keys, project, issuer, expiry), so nobody can pretend to be someone else;
//   2. reads each named inbox item from Firestore and sends a notification only if that item really exists, was written by
//      the same person in the last few minutes and was not sent before (so the script can never be used to send made-up text);
//   3. sends it through Firebase Cloud Messaging to that recipient's registered devices (pushDevices/{uid}/devices).
// It reads Firestore and sends with a Google service account whose key is kept in this script's Script Properties
// (SERVICE_ACCOUNT_KEY). The key is never written in this file or in the repository.
//
// Setup and updates: docs/PUSH_NOTIFICATIONS_SETUP.md. Tests: tests/push-sender.test.mjs.

var PROJECT_ID = 'also-project-assistance';
var APP_ORIGIN = 'https://also-project-assistance.web.app';
var ISSUER = 'https://securetoken.google.com/' + PROJECT_ID;
var JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
var FIRESTORE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';
var FCM_SEND = 'https://fcm.googleapis.com/v1/projects/' + PROJECT_ID + '/messages:send';
var SCOPES = 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore';
var MAX_ITEMS = 50;            // items per call (one chat message to a 50-person project)
var MAX_DEVICES = 10;          // newest devices per person
var ITEM_MAX_AGE_S = 600;      // only items written in the last 10 minutes
var PER_MINUTE = 30;           // calls per person per minute
var PER_DAY = 1500;            // calls per person per day (Apps Script allows ~20,000 web requests a day in total)
var ID_RE = /^[A-Za-z0-9_-]{1,200}$/;

function doGet() {
  return ContentService.createTextOutput('ALSO push sender is running.');
}

function doPost(e) {
  var out;
  try { out = handle_(JSON.parse((e && e.postData && e.postData.contents) || '{}')); }
  catch (err) { out = { ok: false, error: 'bad-request' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(req) {
  var user = verifyIdToken_(String(req.idToken || ''));
  if (!user) return { ok: false, error: 'not-signed-in' };
  if (!rateOk_(user.uid)) return { ok: false, error: 'too-many' };
  if (!getServiceAccount_()) return { ok: false, error: 'not-set-up' };
  if (req.action === 'test') return sendTest_(user, req.lang === 'id' ? 'id' : 'en');
  var refs = cleanRefs_(req.items);
  if (!refs.length) return { ok: true, sent: 0 };
  var items = readItems_(refs, user.uid);
  if (!items.length) return { ok: true, sent: 0 };
  var devicesByUid = readDevices_(unique_(items.map(function (x) { return x.uid; })));
  var messages = [];
  items.forEach(function (it) {
    (devicesByUid[it.uid] || []).forEach(function (d) { messages.push({ token: d.token, data: payloadFor_(it, d.lang) }); });
  });
  var res = sendAll_(messages);
  items.forEach(function (it) { markSent_(it); });
  return { ok: true, items: items.length, sent: res.sent, failed: res.failed };
}

// ---------- 1. the sender's Firebase sign-in token (RS256, Google's public keys) ----------
function verifyIdToken_(token) {
  var parts = token.split('.');
  if (parts.length !== 3 || token.length > 4096) return null;
  var header, payload;
  try { header = JSON.parse(b64urlText_(parts[0])); payload = JSON.parse(b64urlText_(parts[1])); } catch (err) { return null; }
  if (!header || header.alg !== 'RS256' || !header.kid || !payload) return null;
  var now = Math.floor(Date.now() / 1000);
  if (payload.aud !== PROJECT_ID || payload.iss !== ISSUER) return null;
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) return null;
  if (!(payload.exp > now) || !(payload.iat <= now + 300)) return null;
  if (payload.auth_time != null && !(payload.auth_time <= now + 300)) return null;
  var key = publicKey_(header.kid);
  if (!key) return null;
  if (!rs256Verify_(parts[0] + '.' + parts[1], b64urlBytes_(parts[2]), key)) return null;
  return { uid: payload.sub };
}

function publicKey_(kid) {
  var cache = CacheService.getScriptCache();
  var keys = null, raw = cache.get('jwk');
  if (raw) { try { keys = JSON.parse(raw); } catch (err) { keys = null; } }
  if (!keys || !findKey_(keys, kid)) {
    // Google rotates its keys; look again for an unknown key id, but at most once every 5 minutes.
    if (keys) { if (cache.get('jwk:looked')) return null; cache.put('jwk:looked', '1', 300); }
    var r = UrlFetchApp.fetch(JWK_URL, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return null;
    keys = (JSON.parse(r.getContentText()).keys || []).filter(function (k) { return k.kty === 'RSA' && k.n && k.e; });
    cache.put('jwk', JSON.stringify(keys), 21600);
  }
  return findKey_(keys, kid);
}
function findKey_(keys, kid) { for (var i = 0; i < keys.length; i++) if (keys[i].kid === kid) return keys[i]; return null; }

// RSASSA-PKCS1-v1_5 with SHA-256: signature^e mod n must equal 00 01 FF..FF 00 || DigestInfo(SHA-256) || hash.
function rs256Verify_(signingInput, sigBytes, jwk) {
  var nBytes = b64urlBytes_(jwk.n), k = nBytes.length;
  while (k > 0 && (nBytes[nBytes.length - k] & 255) === 0) k--;
  if (k < 256 || sigBytes.length !== k) return false;
  var n = bytesToBig_(nBytes), e = bytesToBig_(b64urlBytes_(jwk.e)), s = bytesToBig_(sigBytes);
  if (s >= n) return false;
  var m = modPow_(s, e, n).toString(16);
  while (m.length < k * 2) m = '0' + m;
  var hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, signingInput, Utilities.Charset.UTF_8);
  var digestInfo = '3031300d060960864801650304020105000420' + bytesToHex_(hash);
  var ps = ''; for (var i = 0; i < k - 3 - digestInfo.length / 2; i++) ps += 'ff';
  return m === '0001' + ps + '00' + digestInfo;
}
function modPow_(b, e, n) {
  var r = BigInt(1); b = b % n;
  while (e > BigInt(0)) { if (e & BigInt(1)) r = (r * b) % n; e = e >> BigInt(1); b = (b * b) % n; }
  return r;
}
function bytesToHex_(bytes) { var h = ''; for (var i = 0; i < bytes.length; i++) h += ('0' + (bytes[i] & 255).toString(16)).slice(-2); return h; }
function bytesToBig_(bytes) { var h = bytesToHex_(bytes); return BigInt('0x' + (h || '0')); }
function b64urlBytes_(s) { s = String(s).replace(/=+$/, ''); while (s.length % 4) s += '='; return Utilities.base64DecodeWebSafe(s); }
function b64urlText_(s) { return Utilities.newBlob(b64urlBytes_(s)).getDataAsString('UTF-8'); }

// ---------- limits ----------
function rateOk_(uid) {
  var cache = CacheService.getScriptCache(), now = new Date();
  var mKey = 'rl:m:' + uid + ':' + Math.floor(now.getTime() / 60000);
  var dKey = 'rl:d:' + uid + ':' + Utilities.formatDate(now, 'Asia/Jakarta', 'yyyyMMdd');
  var m = Number(cache.get(mKey) || 0), d = Number(cache.get(dKey) || 0);
  if (m >= PER_MINUTE || d >= PER_DAY) return false;
  cache.put(mKey, String(m + 1), 120);
  cache.put(dKey, String(d + 1), 21600);
  return true;
}
function cleanRefs_(list) {
  var seen = {}, out = [];
  (Array.isArray(list) ? list : []).slice(0, MAX_ITEMS).forEach(function (r) {
    if (!r || !ID_RE.test(String(r.uid || '')) || !ID_RE.test(String(r.itemId || ''))) return;
    var k = r.uid + '/' + r.itemId; if (seen[k]) return; seen[k] = 1;
    out.push({ uid: String(r.uid), itemId: String(r.itemId) });
  });
  return out;
}
function unique_(a) { var s = {}, o = []; a.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }

// ---------- 2. read the inbox items and the recipients' devices (service account) ----------
function readItems_(refs, senderUid) {
  var names = refs.map(function (r) { return 'projects/' + PROJECT_ID + '/databases/(default)/documents/inbox/' + r.uid + '/items/' + r.itemId; });
  var r = api_('post', FIRESTORE + ':batchGet', { documents: names });
  if (!r || !Array.isArray(r)) return [];
  var now = Date.now(), cache = CacheService.getScriptCache(), out = [];
  r.forEach(function (row) {
    if (!row || !row.found || !row.found.fields) return;
    var f = fields_(row.found.fields), m = /\/inbox\/([^/]+)\/items\/([^/]+)$/.exec(row.found.name || '');
    if (!m) return;
    var at = Date.parse(f.at || '');
    if (f.fromUid !== senderUid || m[1] === senderUid || f.read !== false || !(at > 0) || now - at > ITEM_MAX_AGE_S * 1000 || at - now > 60000) return;
    if (['chat', 'mention', 'update', 'request'].indexOf(f.kind) < 0) return;
    var it = { uid: m[1], itemId: m[2], kind: f.kind, projectId: String(f.projectId || ''), projectName: String(f.projectName || ''),
      channel: String(f.channel || ''), fromName: String(f.fromName || ''), text: String(f.text || ''), link: String(f.link || ''), at: at };
    if (cache.get(sentKey_(it))) return;
    out.push(it);
  });
  return out;
}
function sentKey_(it) { return 'sent:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, it.uid + '/' + it.itemId + '@' + it.at, Utilities.Charset.UTF_8)); }
function markSent_(it) { CacheService.getScriptCache().put(sentKey_(it), '1', 21600); }

function readDevices_(uids) {
  var token = accessToken_(), byUid = {};
  if (!token || !uids.length) return byUid;
  var reqs = uids.map(function (uid) {
    return { url: FIRESTORE + '/pushDevices/' + uid + ':runQuery', method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'devices' }], orderBy: [{ field: { fieldPath: 'updatedAt' }, direction: 'DESCENDING' }], limit: MAX_DEVICES } }) };
  });
  var res = UrlFetchApp.fetchAll(reqs);
  uids.forEach(function (uid, i) {
    var list = [];
    try {
      if (res[i].getResponseCode() === 200) JSON.parse(res[i].getContentText()).forEach(function (row) {
        if (!row || !row.document) return;
        var f = fields_(row.document.fields || {});
        if (typeof f.token === 'string' && f.token.length >= 20 && f.token.length <= 4096) list.push({ token: f.token, lang: f.lang === 'id' ? 'id' : 'en' });
      });
    } catch (err) {}
    byUid[uid] = list;
  });
  return byUid;
}
function fields_(f) {
  var o = {};
  Object.keys(f || {}).forEach(function (k) {
    var v = f[k];
    if ('stringValue' in v) o[k] = v.stringValue;
    else if ('booleanValue' in v) o[k] = v.booleanValue;
    else if ('timestampValue' in v) o[k] = v.timestampValue;
    else if ('integerValue' in v) o[k] = Number(v.integerValue);
  });
  return o;
}

// ---------- 3. the notification itself (same wording as the bell, assets/js/also-inbox.js) ----------
function payloadFor_(it, lang) {
  var id = lang === 'id', p = it.projectName || (id ? 'proyek' : 'a project'), who = it.fromName || (id ? 'Seseorang' : 'Someone'), title;
  if (it.kind === 'mention') title = id ? who + ' menyebut Anda di ' + p : who + ' mentioned you in ' + p;
  else if (it.kind === 'request') title = id ? who + ' meminta akses file di ' + p : who + ' asks for file access in ' + p;
  else if (it.kind === 'update') title = id ? 'Pembaruan dokumen di ' + p : 'Document update in ' + p;
  else title = (id ? 'Pesan baru di ' : 'New message in ') + p + ' · #' + it.channel;
  return { title: title.slice(0, 120), body: ((it.fromName ? it.fromName + ': ' : '') + it.text).slice(0, 180), link: linkFor_(it), tag: (it.uid + '_' + it.itemId).slice(0, 150), kind: it.kind };
}
function linkFor_(it) {
  if (it.link.indexOf(APP_ORIGIN + '/project-workspace-prototype.html?') === 0 && it.link.length <= 1000 && !/\s/.test(it.link)) return it.link;
  return APP_ORIGIN + '/project-workspace-prototype.html?project=' + encodeURIComponent(it.projectId) + '&channel=' + encodeURIComponent(it.channel || 'general') + '#connect';
}

function sendTest_(user, lang) {
  var devices = readDevices_([user.uid])[user.uid] || [];
  if (!devices.length) return { ok: true, sent: 0, devices: 0 };
  var id = lang === 'id';
  var res = sendAll_(devices.map(function (d) {
    return { token: d.token, data: { title: 'ALSO Project Assistant', body: id ? 'Notifikasi berfungsi di perangkat ini.' : 'Notifications work on this device.',
      link: APP_ORIGIN + '/project-management.html', tag: 'test', kind: 'test' } };
  }));
  return { ok: true, devices: devices.length, sent: res.sent, failed: res.failed };
}

function sendAll_(messages) {
  if (!messages.length) return { sent: 0, failed: 0 };
  var token = accessToken_();
  if (!token) return { sent: 0, failed: messages.length };
  var res = UrlFetchApp.fetchAll(messages.map(function (m) {
    return { url: FCM_SEND, method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify({ message: { token: m.token, webpush: { headers: { Urgency: 'high', TTL: '86400' }, data: m.data } } }) };
  }));
  var sent = 0;
  res.forEach(function (r) { if (r.getResponseCode() === 200) sent++; });
  return { sent: sent, failed: messages.length - sent };
}

// ---------- the service account (key in Script Properties, never in code) ----------
function getServiceAccount_() {
  var raw = PropertiesService.getScriptProperties().getProperty('SERVICE_ACCOUNT_KEY');
  if (!raw) return null;
  try {
    var k = JSON.parse(raw);
    if (k.type !== 'service_account' || !k.client_email || !k.private_key) return null;
    return { email: k.client_email, key: k.private_key, tokenUri: k.token_uri || 'https://oauth2.googleapis.com/token' };
  } catch (err) { return null; }
}
function accessToken_() {
  var cache = CacheService.getScriptCache(), t = cache.get('sa:token');
  if (t) return t;
  var sa = getServiceAccount_();
  if (!sa) return null;
  var now = Math.floor(Date.now() / 1000);
  var enc = function (o) { return Utilities.base64EncodeWebSafe(JSON.stringify(o)).replace(/=+$/, ''); };
  var input = enc({ alg: 'RS256', typ: 'JWT' }) + '.' + enc({ iss: sa.email, scope: SCOPES, aud: sa.tokenUri, iat: now, exp: now + 3600 });
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(input, sa.key)).replace(/=+$/, '');
  var r = UrlFetchApp.fetch(sa.tokenUri, { method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: input + '.' + sig } });
  if (r.getResponseCode() !== 200) return null;
  t = JSON.parse(r.getContentText()).access_token;
  if (t) cache.put('sa:token', t, 3000);
  return t || null;
}
function api_(method, url, body) {
  var token = accessToken_();
  if (!token) return null;
  var r = UrlFetchApp.fetch(url, { method: method, contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token }, payload: body ? JSON.stringify(body) : undefined });
  if (r.getResponseCode() !== 200) return null;
  return JSON.parse(r.getContentText());
}

// Run this once from the editor (Run > checkSetup) after pasting the key: it reports what is missing in the log.
function checkSetup() {
  var sa = getServiceAccount_();
  if (!sa) { Logger.log('SERVICE_ACCOUNT_KEY is missing or is not a service account key. See docs/PUSH_NOTIFICATIONS_SETUP.md step 3.'); return; }
  Logger.log('Service account: ' + sa.email);
  Logger.log(accessToken_() ? 'Google accepted the key. Setup looks right.' : 'Google refused the key. Create a new key (step 2) and paste it again.');
}
