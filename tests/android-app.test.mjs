// The Android app (android/, a Trusted Web Activity of the web app) and its web side.
// Checks that the app and https://also-project-assistance.web.app point at each other (package id, address, Digital
// Asset Links), that Hosting serves /.well-known/assetlinks.json and keeps the Android source off the site, that no
// signing key is in the repository, and that the web app treats its window as the installed app (same-window Google
// sign-in and Drive connect, no Install button) while ordinary Chrome tabs keep the pop-up.
// Run: node tests/android-app.test.mjs (no installs). The APK itself is built by .github/workflows/android-build.yml.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import vm from 'node:vm';

let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n) } else { fail++; console.log('FAIL', n, extra) } };
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PKG = 'com.alsoengineers.projectassistant', HOST = 'also-project-assistance.web.app';

// ---- the Android project ----
const gradle = read('android/app/build.gradle'), manifest = read('android/app/src/main/AndroidManifest.xml'), strings = read('android/app/src/main/res/values/strings.xml');
t('package id is ' + PKG, gradle.includes(`applicationId '${PKG}'`) && gradle.includes(`namespace '${PKG}'`));
t('the app opens the live projects page and tells it it is the Android app', strings.includes(`<string name="launch_url">https://${HOST}/project-management.html?source=android</string>`));
const stm = JSON.parse(strings.match(/name="asset_statements"[^>]*>([\s\S]*?)<\/string>/)[1].replace(/\\"/g, '"'));
t('app side of Digital Asset Links trusts the web app', stm[0].target.namespace === 'web' && stm[0].target.site === `https://${HOST}` && stm[0].relation[0] === 'delegate_permission/common.handle_all_urls');
t('launcher is the Trusted Web Activity with a Custom Tab fallback', manifest.includes('com.google.androidbrowserhelper.trusted.LauncherActivity') && /FALLBACK_STRATEGY"\s+android:value="customtabs"/.test(manifest));
t('links to the web app open in the app (verified)', manifest.includes('android:autoVerify="true"') && manifest.includes(`android:host="${HOST}"`));
t('Gradle wrapper is included (opens and runs with no setup)', statSync(new URL('../android/gradlew', import.meta.url)).size > 0 && statSync(new URL('../android/gradle/wrapper/gradle-wrapper.jar', import.meta.url)).size > 0 && /distributionUrl=.*gradle-[\d.]+-bin\.zip/.test(read('android/gradle/wrapper/gradle-wrapper.properties')));
const walk = d => readdirSync(new URL('../' + d, import.meta.url), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
const files = walk('android');
t('no signing key or keystore in the repository', !files.some(f => /\.(jks|keystore|p12|pem)$|keystore\.properties$/i.test(f)) && /\*\.jks/.test(read('android/.gitignore')) && /\*\.keystore/.test(read('android/.gitignore')));
t('launcher icons for every density, adaptive icon for Android 8+', ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'].every(d => files.includes(`android/app/src/main/res/mipmap-${d}/ic_launcher.png`) && files.includes(`android/app/src/main/res/mipmap-${d}/ic_launcher_foreground.png`)) && files.includes('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml'));

// ---- the web side: Digital Asset Links on Firebase Hosting ----
const links = JSON.parse(read('well-known/assetlinks.json'));
const a = links.find(x => x.target && x.target.namespace === 'android_app');
t('assetlinks.json names the Android app', a && a.target.package_name === PKG && a.relation.includes('delegate_permission/common.handle_all_urls'));
t('fingerprints are a list of SHA-256 values (AA:BB:… 32 bytes)', Array.isArray(a.target.sha256_cert_fingerprints) && a.target.sha256_cert_fingerprints.every(f => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f)));
const fb = JSON.parse(read('firebase.json')).hosting;
t('/.well-known/assetlinks.json is served from well-known/ (Hosting skips dot folders)', (fb.rewrites || []).some(r => r.source === '/.well-known/assetlinks.json' && r.destination === '/well-known/assetlinks.json'));
t('…as application/json, never cached stale', fb.headers.some(h => h.source === '/.well-known/assetlinks.json' && h.headers.some(x => x.key === 'Content-Type' && x.value === 'application/json') && h.headers.some(x => x.value === 'no-cache')));
t('the Android source is not published on the app site', fb.ignore.includes('android/**') && !fb.ignore.some(p => /well-known/.test(p)));

// ---- the web app inside the Android app ----
const pwaSrc = read('assets/js/also-pwa.js');
function pwaWindow({ search = '', referrer = '', session = new Map(), standalone = false }) {
  const btn = { hidden: true, textContent: '' };
  const w = {
    location: { search, protocol: 'https:' }, navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/131' },
    document: { referrer, readyState: 'complete', querySelectorAll: () => [btn], addEventListener() {} },
    sessionStorage: { getItem: k => session.has(k) ? session.get(k) : null, setItem: (k, v) => session.set(k, String(v)) },
    matchMedia: () => ({ matches: standalone }), addEventListener() {}, alert() {}, URLSearchParams
  };
  w.window = w; vm.createContext(w); vm.runInContext(pwaSrc, w); return { w, btn, session };
}
let p = pwaWindow({ search: '?source=android' });
t('opened by the Android app (?source=android): its window counts as the app', p.session.get('also.androidApp') === '1' && p.w.alsoAndroidApp() === true);
t('…and no Install app button inside the app', p.btn.hidden === true);
p = pwaWindow({ referrer: `android-app://${PKG}/` });
t('Chrome\'s referrer from this app marks the window too', p.session.get('also.androidApp') === '1');
p = pwaWindow({ referrer: 'android-app://com.google.android.gm/' });
t('a Custom Tab opened from another app (e.g. Gmail) is not the ALSO app', !p.session.has('also.androidApp'));
p = pwaWindow({ search: '?source=app' });
t('an ordinary tab or the installed web app is not marked', !p.session.has('also.androidApp'));
p = pwaWindow({ session: new Map([['also.androidApp', '1']]) });
t('the mark stays for the app window after moving to another page (sign-in, workspace)', p.w.alsoAndroidApp() === true);

const G = await import('../assets/js/also-drive.js');
const sess = new Map();
globalThis.sessionStorage = { getItem: k => sess.has(k) ? sess.get(k) : null, setItem: (k, v) => sess.set(k, String(v)), removeItem: k => sess.delete(k) };
G.__setEnvironment({ mobile: () => true });
t('a phone/tablet Chrome tab connects Drive with Google\'s pop-up', G.isStandalone() === false);
sess.set('also.androidApp', '1');
t('the Android app connects Drive in the same window (drive-return.html, no Google Cloud setup)', G.isStandalone() === true);
const idx = read('index.html');
t('Google sign-in in the Android app uses the same-window redirect (signin-popup.test.mjs runs it)', /const standaloneApp=\(\)=>\{let androidApp=false;try\{androidApp=sessionStorage\.getItem\("also\.androidApp"\)==="1"\}catch\(e\)\{\}if\(androidApp\)return true;/.test(idx));
const blocked = { getItem() { throw new Error('SecurityError') } };
globalThis.sessionStorage = blocked;
t('blocked storage never breaks the installed-app check', G.isStandalone() === false);

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
