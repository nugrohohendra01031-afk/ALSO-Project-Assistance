// Online status with two real accounts on the Auth + Firestore emulators, using the app's own code (assets/js/also-data.js).
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync, mkdirSync, writeFileSync } from 'fs';
// A minimal stand-in for the browser page that startPresence() talks to.
const handlers=[];
globalThis.document={visibilityState:'visible',addEventListener:(ev,f)=>{if(ev==='visibilitychange')handlers.push(f)},getElementById:()=>({})};
globalThis.addEventListener=()=>{};
const dir=new URL('./.e2e-tmp/',import.meta.url); mkdirSync(dir,{recursive:true});
const dataSrc=readFileSync(new URL('../assets/js/also-data.js',import.meta.url),'utf8');
for(const u of ['a','b']){
  writeFileSync(new URL(`pstub-${u}.mjs`,dir),`import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
export const app=initializeApp({apiKey:'demo',projectId:'demo-also',authDomain:'x'},'puser-${u}');
export const auth=getAuth(app); connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
export const useEmulator=true;
export const displayName=u=>u.displayName||u.email;
export const freshIdToken=async()=>'test-token';
export async function signUp(email,name){const c=await createUserWithEmailAndPassword(auth,email,'secret123');await updateProfile(c.user,{displayName:name});return c.user}
`);
  writeFileSync(new URL(`pdata-${u}.mjs`,dir),dataSrc.replace(/"\.\/also-firebase\.js(\?v=[0-9a-f]+)?"/,`"./pstub-${u}.mjs"`).replace('"https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"','"firebase/firestore"'));
}
const [SA,SB,A,B]=await Promise.all(['pstub-a','pstub-b','pdata-a','pdata-b'].map(f=>import(new URL(f+'.mjs',dir))));
let pass=0,fail=0; const t=(n,c)=>{if(c){pass++;console.log('PASS',n)}else{fail++;console.log('FAIL',n)}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,ms=10000)=>{const s=Date.now();while(Date.now()-s<ms){if(f())return true;await sleep(100)}return false};
const env=await initializeTestEnvironment({projectId:'demo-also',firestore:{host:'127.0.0.1',port:8085,rules:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')}});
const ua=await SA.signUp('alice@x.com','Alice Wijaya'), ub=await SB.signUp('bob@x.com','Bob Santoso');
let seen={};const w=B.presenceWatcher(d=>{seen={...d}});
w.watch([ua.uid]);
await sleep(800);
t('before Alice opens ALSO, Bob sees "Not seen yet"', B.presenceText(seen[ua.uid])==='Not seen yet' && !B.isOnline(seen[ua.uid]));
A.startPresence(ua);
t('Alice opens ALSO: Bob sees her online live', await until(()=>B.isOnline(seen[ua.uid])));
t('label reads "Active now"', B.presenceText(seen[ua.uid])==='Active now');
t('Indonesian label reads "Aktif sekarang"', B.presenceText(seen[ua.uid],'id')==='Aktif sekarang');
document.visibilityState='hidden'; handlers.forEach(f=>f());
t('Alice leaves the tab: Bob sees her offline live', await until(()=>seen[ua.uid]&&seen[ua.uid].online===false));
t('label reads "Last seen 1 min ago"', B.presenceText(seen[ua.uid])==='Last seen 1 min ago');
t('older visit reads "Last seen 3 h ago"', B.presenceText({online:false,lastSeen:Date.now()-3*3600e3})==='Last seen 3 h ago');
t('an old "online" beat no longer counts as online', !B.isOnline({online:true,lastSeen:Date.now()-10*60e3}));
let e=null;try{const {doc,setDoc,serverTimestamp,getFirestore}=await import('firebase/firestore');await setDoc(doc(B.db,'presence',ua.uid),{online:true,lastSeen:serverTimestamp()})}catch(x){e=x.code}
t('Bob cannot set Alice\'s status', e==='permission-denied');
w.watch([]);
console.log(`\n${pass}/${pass+fail} passed`);
await env.cleanup(); process.exit(fail?1:0);
