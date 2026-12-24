// drive-return.html: where Google comes back to in the installed app. Keeps the token for this window only when the
// answer belongs to the request this window started, clears the address, and goes back to the page that asked.
// Runs the page's own script with stand-ins. Run: node tests/drive-return.test.mjs
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };
const html = readFileSync(new URL('../drive-return.html', import.meta.url), 'utf8');
const script = html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>'));
const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m } };
async function run({ hash, saved, about = { user: { emailAddress: 'elfaza@gmail.com', displayName: 'Elfaza' } } }) {
  const local = store(), session = store(), out = { replaced: '', cleared: '' };
  if (saved) local.setItem('also.drive.redirect', JSON.stringify(saved));
  const el = () => ({ textContent: '', hidden: true });
  const els = { msg: el(), back: el() };
  const env = {
    location: { hash, pathname: '/drive-return.html', origin: 'https://also-project-assistance.web.app', replace: u => { out.replaced = u } },
    history: { replaceState: (a, b, p) => { out.cleared = p } }, localStorage: local, sessionStorage: session,
    document: { getElementById: id => els[id] }, setTimeout: (f) => 0,
    fetch: async () => ({ ok: true, json: async () => about }), URLSearchParams
  };
  new Function(...Object.keys(env), script)(...Object.values(env));
  for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
  return { ...out, local, session, els };
}
const back = 'https://also-project-assistance.web.app/project-workspace-prototype.html?project=P1';
const ok = { state: 'abc123abc123abc123abc123', back, at: Date.now() };
let r = await run({ hash: '#state=abc123abc123abc123abc123&access_token=ya29.x&expires_in=3599&scope=https://www.googleapis.com/auth/drive.file', saved: ok });
const tok = JSON.parse(r.session.getItem('also.drive.token') || 'null');
t('a matching answer keeps the token for this window, with the Google account', tok && tok.value === 'ya29.x' && tok.exp > Date.now() + 3000000 && tok.email === 'elfaza@gmail.com');
t('the address with the token is cleared before anything else', r.cleared === '/drive-return.html');
t('it goes back to the page that asked (the project stays open)', r.replaced === back && r.session.getItem('also.drive.returned') === 'ok');
t('the request is used once', r.local.getItem('also.drive.redirect') === null);

r = await run({ hash: '#state=WRONG&access_token=ya29.evil&scope=https://www.googleapis.com/auth/drive.file', saved: ok });
t('an answer for another request is refused and no token is kept', !r.session.getItem('also.drive.token') && !r.replaced && !r.els.back.hidden);
r = await run({ hash: '#state=abc123abc123abc123abc123&access_token=ya29.x&scope=https://www.googleapis.com/auth/drive.file' });
t('with no request started in this window nothing is kept', !r.session.getItem('also.drive.token') && !r.replaced);
r = await run({ hash: '#state=abc123abc123abc123abc123&access_token=ya29.x&scope=https://www.googleapis.com/auth/drive.file', saved: { ...ok, at: Date.now() - 3600000 } });
t('an old request (over 15 minutes) is refused', !r.session.getItem('also.drive.token'));
r = await run({ hash: '#state=abc123abc123abc123abc123&error=access_denied', saved: ok });
t('pressing Cancel at Google comes back with a plain "not allowed" note', r.replaced === back && r.session.getItem('also.drive.returned') === 'not-granted' && !r.session.getItem('also.drive.token'));
r = await run({ hash: '#state=abc123abc123abc123abc123&access_token=ya29.x&scope=openid', saved: ok });
t('without the Drive box ticked, no token is kept', !r.session.getItem('also.drive.token') && r.session.getItem('also.drive.returned') === 'not-granted');
r = await run({ hash: '#state=abc123abc123abc123abc123&access_token=ya29.x&scope=https://www.googleapis.com/auth/drive.file', saved: { ...ok, back: 'https://evil.example/x' } });
t('it never goes back to another site', r.replaced === 'https://also-project-assistance.web.app/project-management.html');

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
