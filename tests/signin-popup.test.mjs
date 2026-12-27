// Google and Microsoft sign-in on the sign-in page (index.html): the pop-up comes first, and the same-tab redirect is
// used only when a pop-up can't open. A redirect keeps its step in sessionStorage, which some phone browsers lose on
// the way back from Google ("missing initial state", seen on 2026-12-24). Runs the page's own social() with stand-ins.
// Run: node tests/signin-popup.test.mjs
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('const standaloneApp='), end = html.indexOf('const google=new GoogleAuthProvider()');
t('the sign-in page has the pop-up-first sign-in', start > 0 && end > start);
t('the page imports signInWithPopup from Firebase', /import \{[^}]*signInWithPopup[^}]*\} from "https:\/\/www\.gstatic\.com\/firebasejs\//.test(html));
const body = html.slice(start, end);
const make = ({ popup, redirect = async () => {}, standalone = false, session = {} }) => {
  const log = [];
  const env = { log, auth: {}, lang: () => 'en', L: (en) => en, notFromFile: () => true,
    matchMedia: q => ({ matches: standalone && /standalone/.test(q) }), navigator: {},
    clearDriveSession: () => {}, sessionStorage: { getItem: k => k in session ? session[k] : null },
    applyRemember: async () => { log.push('remember') }, showError: e => log.push('error:' + (e && e.code)),
    signInWithPopup: async () => { log.push('popup'); return popup() }, signInWithRedirect: async () => { log.push('redirect'); return redirect() } };
  const social = new Function(...Object.keys(env), body + '\nreturn social;')(...Object.values(env));
  const button = { textContent: 'Continue with Google', disabled: false };
  return { env, log, social, button };
};
const err = code => Object.assign(new Error(code), { code });

let x = make({ popup: async () => ({ user: {} }) });
let p = x.social(x.button, {});
t('the pop-up opens straight from the tap (nothing awaited before it)', x.log[0] === 'popup');
await p;
t('a pop-up sign-in never uses the redirect', x.log.join() === 'popup' && !x.button.disabled && x.button.textContent === 'Continue with Google');

x = make({ popup: async () => { throw err('auth/popup-blocked') } });
await x.social(x.button, {});
t('a blocked pop-up falls back to the same-tab redirect (Remember me applied first)', x.log.join() === 'popup,remember,redirect');

x = make({ popup: async () => { throw err('auth/operation-not-supported-in-this-environment') } });
await x.social(x.button, {});
t('a browser without pop-ups falls back to the redirect', x.log.includes('redirect'));

x = make({ popup: async () => { throw err('auth/popup-closed-by-user') } });
await x.social(x.button, {});
t('closing Google\'s window just puts the button back (no redirect)', !x.log.includes('redirect') && !x.button.disabled);
t('closing Google\'s window shows no error text', /case "auth\/popup-closed-by-user"[^;]*return "";/.test(html));

x = make({ popup: async () => { throw err('auth/network-request-failed') } });
await x.social(x.button, {});
t('other errors are shown and the button comes back', x.log.join() === 'popup,error:auth/network-request-failed' && !x.button.disabled);
t('the "missing initial state" error has a plain message', /case "auth\/missing-initial-state"/.test(html));

x = make({ popup: async () => ({}), standalone: true });
await x.social(x.button, {});
t('in the installed app, sign-in stays in the same window (no pop-up)', x.log.join() === 'remember,redirect');

x = make({ popup: async () => ({}), session: { 'also.androidApp': '1' } });
await x.social(x.button, {});
t('in the Android app (android/, marked by also-pwa.js), sign-in stays in the same window too', x.log.join() === 'remember,redirect');

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
