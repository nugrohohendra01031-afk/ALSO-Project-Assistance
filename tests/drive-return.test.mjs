// drive-return.html (assets/js/also-drive-return.js): Google Drive sign-in for the installed app on a phone or tablet.
// Google returns through Firebase's own sign-in page (already allowed on ALSO's Google client), so nothing has to be
// set up in Google Cloud. Runs the page's logic with stand-ins for Firebase, storage and the address bar.
// Run: node tests/drive-return.test.mjs
import { readFileSync } from 'node:fs';
import { runDriveReturn, KEY, TOKEN, RETURNED, SCOPE } from '../assets/js/also-drive-return.js';
let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m } };
const ORIGIN = 'https://also-project-assistance.web.app';
const back = ORIGIN + '/project-workspace-prototype.html?project=P1';

async function run({ saved, result = null, error = null, info = { scope: 'openid ' + SCOPE + ' email', expires_in: '3599' }, token = 'ya29.x', startFails = false }) {
  const local = store(), session = store(), out = { replaced: '', shown: '', started: null, signedOut: 0 };
  if (saved) local.setItem(KEY, JSON.stringify(saved));
  const ret = await runDriveReturn({
    local, session, origin: ORIGIN, now: () => Date.now(),
    replace: u => { out.replaced = u }, show: s => { out.shown = s },
    getResult: async () => { if (error) throw error; return result },
    startRedirect: async hint => { if (startFails) throw new Error('x'); out.started = hint },
    accessToken: r => r ? token : '', tokenInfo: async () => info, signOut: async () => { out.signedOut++ }
  });
  return { ...out, ret, local, session, savedNow: JSON.parse(local.getItem(KEY) || 'null') };
}
const fresh = { back, at: Date.now(), hint: 'elfaza@gmail.com', started: false };
const result = { user: { email: 'elfaza@gmail.com', displayName: 'Elfaza' } };

// First visit: go to Google through Firebase's own sign-in page
let r = await run({ saved: fresh });
t('first visit goes to Google (through Firebase) with the right Google account suggested', r.ret === 'started' && r.started === 'elfaza@gmail.com' && r.savedNow.started === true && !r.replaced);

// Back from Google with an answer
r = await run({ saved: { ...fresh, started: true }, result });
const tok = JSON.parse(r.session.getItem(TOKEN) || 'null');
t('the Drive token is kept for this window, with the Google account', tok && tok.value === 'ya29.x' && tok.exp > Date.now() + 3000000 && tok.email === 'elfaza@gmail.com' && tok.name === 'Elfaza');
t('it goes back to the page that asked (the project stays open)', r.replaced === back && r.session.getItem(RETURNED) === 'ok');
t('the separate Drive sign-in is signed out at once (the ALSO sign-in is untouched)', r.signedOut === 1);
t('the request is used once', r.local.getItem(KEY) === null);

r = await run({ saved: { ...fresh, started: true }, result, info: { scope: 'openid email profile', expires_in: '3599' } });
t('without the Drive box ticked, no token is kept', !r.session.getItem(TOKEN) && r.session.getItem(RETURNED) === 'not-granted' && r.signedOut === 1);
r = await run({ saved: { ...fresh, started: true }, result, info: null });
t('if Google\'s permission check can\'t be read, the token is still kept for an hour', !!r.session.getItem(TOKEN) && r.session.getItem(RETURNED) === 'ok');
r = await run({ saved: { ...fresh, started: true }, result, token: '' });
t('an answer with no Drive token keeps nothing', !r.session.getItem(TOKEN) && r.session.getItem(RETURNED) === 'not-granted');
r = await run({ saved: { ...fresh, started: true }, result: { user: { email: 'other.person@gmail.com', displayName: 'Other' } } });
t('an answer from a different Google account than the signed-in ALSO user is rejected and NEVER stored', !r.session.getItem(TOKEN) && r.session.getItem(RETURNED) === 'wrong-account' && r.signedOut === 1);
r = await run({ saved: { ...fresh, started: true }, error: { code: 'auth/user-cancelled' } });
t('pressing Cancel at Google comes back with a plain "not allowed" note', r.replaced === back && r.session.getItem(RETURNED) === 'not-granted' && !r.session.getItem(TOKEN));
r = await run({ saved: { ...fresh, started: true }, error: { code: 'auth/network-request-failed' } });
t('another Google or Firebase problem comes back as "didn\'t connect"', r.session.getItem(RETURNED) === 'auth');

// Answers this window did not ask for
r = await run({ result });
t('with no request started in this window nothing is kept', !r.session.getItem(TOKEN) && !r.replaced && !!r.shown && r.signedOut === 1);
r = await run({ saved: { ...fresh, started: true, at: Date.now() - 3600000 }, result });
t('an old request (over 15 minutes) is refused', !r.session.getItem(TOKEN) && !r.replaced);
r = await run({ saved: fresh, result });
t('an answer before ALSO even went to Google is refused', !r.session.getItem(TOKEN) && !r.replaced);

// Google's screen closed (back here with no answer), errors, and safety
r = await run({ saved: { ...fresh, started: true } });
t('closing Google\'s screen goes back to ALSO (no endless loop)', r.replaced === back && r.session.getItem(RETURNED) === 'closed' && r.started === null && r.local.getItem(KEY) === null);
r = await run({});
t('opening the page by itself does nothing and shows the way back', r.ret === 'stopped' && r.started === null && !r.replaced);
r = await run({ saved: fresh, startFails: true });
t('if Google can\'t be opened, it goes back with "didn\'t connect"', r.replaced === back && r.session.getItem(RETURNED) === 'auth');
r = await run({ saved: { ...fresh, started: true, back: 'https://evil.example/x' }, result });
t('it never goes back to another site', r.replaced === ORIGIN + '/project-management.html');

// The page itself: Firebase's own Google sign-in (already-allowed return address), a separate sign-in, no Google URL of its own
const html = readFileSync(new URL('../drive-return.html', import.meta.url), 'utf8');
t('the page uses Firebase\'s Google sign-in with the Drive scope, in a separate sign-in kept only for this window',
  /signInWithRedirect\(auth, p\)/.test(html) && /addScope\(SCOPE\)/.test(html) && /initializeApp\(firebaseConfig, "also-drive"\)/.test(html) && /browserSessionPersistence/.test(html));
t('the page never sends Google a return address of its own (no redirect_uri_mismatch)', !/redirect_uri|oauth2\/v2\/auth/.test(html));
t('the page code is stamped with each build (imports written as assets/js/…js")', /"\.\/assets\/js\/also-firebase\.js"/.test(html) && /"\.\/assets\/js\/also-drive-return\.js"/.test(html));

// Sign-out and sign-in session isolation: Google Drive MUST detach on sign-out and NEVER belong to a previous account
const fbJs = readFileSync(new URL('../assets/js/also-firebase.js', import.meta.url), 'utf8');
const idxHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
t('also-firebase.js clears Drive session tokens on sign-out and enforces email match on requireUser()',
  /export function clearDriveSession\(\)/.test(fbJs) &&
  /export function enforceDriveAccountMatch\(/.test(fbJs) &&
  /signOutToLogin[\s\S]*clearDriveSession\(\)/.test(fbJs) &&
  /requireUser[\s\S]*enforceDriveAccountMatch\(u\.email\)/.test(fbJs));
t('index.html clears Drive session on sign-out and before new sign-in, and enforces email match on workspace entry',
  /clearDriveSession\(\)/.test(idxHtml) && /enforceDriveAccountMatch\(/.test(idxHtml));

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
