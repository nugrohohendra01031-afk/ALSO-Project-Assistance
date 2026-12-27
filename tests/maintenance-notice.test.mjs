// The maintenance notice shown to an account that is refused during the pause:
// it names the refused address (to that person only) and offers Google's account picker.
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const check = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };

const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'https://also-project-assistance.web.app/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage });
const M = await import('../assets/js/also-maintenance.js');
const $ = s => document.querySelector(s);

let picker = 0;
M.showMaintenance({ denied: true, email: 'elafza.athika@gmail.com', emailConfirmed: true, onTeamSignIn: () => {}, onOtherAccount: () => picker++ });
check($('#maintenance .mdenied')?.textContent.includes("can't open the app"), 'refusal message shown');
check($('#maintenance .memail')?.textContent === 'elafza.athika@gmail.com', 'refused address shown exactly');
check(!$('#maintenance .mdenied').textContent.includes('not confirmed'), 'no unconfirmed note for a confirmed address');
check($('#maintenance .mother')?.textContent === 'Use a different Google account', 'different-account button shown');
$('#maintenance .mother').click();
check(picker === 1 && !$('#maintenance'), 'button closes the notice and opens the account picker');

M.showMaintenance({ denied: true, email: '<img src=x onerror=alert(1)>@x.com', emailConfirmed: false, onTeamSignIn: () => {} });
check(!$('#maintenance img') && $('#maintenance .memail').textContent.startsWith('<img'), 'address is shown as text, never as page code');
check($('#maintenance .mdenied').textContent.includes('not confirmed'), 'unconfirmed address is called out');
check(!$('#maintenance .mother'), 'no picker button without a handler');
$('#maintenance').remove();

localStorage.setItem('also.language', 'id');
M.showMaintenance({ denied: true, email: 'a@b.com', onTeamSignIn: () => {}, onOtherAccount: () => {} });
check($('#maintenance .mdenied').textContent.includes('Masuk sebagai a@b.com'), 'Indonesian text names the address');
check($('#maintenance .mother').textContent === 'Gunakan akun Google lain', 'Indonesian button label');
$('#maintenance').remove();

M.showMaintenance({ onTeamSignIn: () => {} });
check(!$('#maintenance .mdenied') && !$('#maintenance .mother'), 'ordinary visitor sees no refusal or address');

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
check(/showMaintenance\(\{denied:true,email,emailConfirmed,onTeamSignIn:\(\)=>\{\},onOtherAccount:/.test(page), 'sign-in page passes the refused address and the picker');
check(/const email=u\.email\|\|""/.test(page) && page.indexOf('const email=u.email') < page.indexOf('await signOut(auth).catch(()=>{});\n    showMaintenance'), 'address is read before signing the account out');

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
