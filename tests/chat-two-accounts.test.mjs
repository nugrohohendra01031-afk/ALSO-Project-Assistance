// Project chat with three real accounts (Owner, Member, Viewer) on the Auth + Firestore emulators.
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { openRules } from './rules-for-tests.mjs';
import { doc, setDoc } from 'firebase/firestore';
import { mkdirSync, writeFileSync } from 'fs';
// The page's data code (assets/js/also-data.js) loaded three times, once per signed-in person, against the emulators.
const dir=new URL('./.e2e-tmp/',import.meta.url); mkdirSync(dir,{recursive:true});
const dataSrc=readFileSync(new URL('../assets/js/also-data.js',import.meta.url),'utf8');
for(const u of ['a','b','c']){
  writeFileSync(new URL(`stub-${u}.mjs`,dir),`import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
export const app=initializeApp({apiKey:'demo',projectId:'demo-also',authDomain:'x'},'user-${u}');
export const auth=getAuth(app); connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
export const useEmulator=true;
export const displayName=u=>u.displayName||u.email;
export const sendProjectInvitation=async()=>({data:{ok:true,emailStatus:'sent'}});
export const freshIdToken=async()=>'test-token';
export async function signUp(email,name){const c=await createUserWithEmailAndPassword(auth,email,'secret123');await updateProfile(c.user,{displayName:name});return c.user}
`);
  writeFileSync(new URL(`data-${u}.mjs`,dir),dataSrc.replace('"./also-firebase.js"',`"./stub-${u}.mjs"`).replace('"https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"','"firebase/firestore"'));
}
const [SA,SB,SC,A,B,C]=await Promise.all(['stub-a','stub-b','stub-c','data-a','data-b','data-c'].map(f=>import(new URL(f+'.mjs',dir))));
let pass=0,fail=0; const t=(n,c)=>{if(c){pass++;console.log('PASS',n)}else{fail++;console.log('FAIL',n)}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,ms=10000)=>{const s=Date.now();while(Date.now()-s<ms){if(f())return true;await sleep(100)}return false};
const env=await initializeTestEnvironment({projectId:'demo-also',firestore:{host:'127.0.0.1',port:8085,rules:openRules()}});
const ua=await SA.signUp('alice@x.com','Alice Wijaya'), ub=await SB.signUp('bob@x.com','Bob Santoso'), uc=await SC.signUp('carol@x.com','Carol Viewer');
const P='proj1';
await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'projects/'+P),{name:'Gedung',ownerUid:ua.uid,createdBy:ua.uid,
  roles:{[ua.uid]:'owner',[ub.uid]:'member',[uc.uid]:'viewer'},memberUids:[ua.uid,ub.uid,uc.uid],
  memberInfo:{[ua.uid]:{name:'Alice Wijaya'},[ub.uid]:{name:'Bob Santoso'},[uc.uid]:{name:'Carol Viewer'}}}));
const seen={a:[],b:[],c:[]},err={};
const ws=[['a',A],['b',B],['c',C]].map(([k,M])=>M.watchChannel(P,'general',50,l=>{seen[k]=l},e=>{err[k]=e.code}));
await sleep(800);
t('all three members can open #general (empty)', !err.a&&!err.b&&!err.c && seen.b.length===0);
await A.sendChatMessage(P,'general',ua,'Alice Wijaya','Good morning @Bob Santoso, pour is at 10:00');
t('Bob sees Alice\'s message live', await until(()=>seen.b.some(m=>m.text.includes('pour is at 10:00')&&m.uid===ua.uid&&m.name==='Alice Wijaya'&&!m.pending)));
t('Carol (Viewer) sees it live too', await until(()=>seen.c.length===1));
t('message has a server time', Math.abs(seen.b[0].at-Date.now())<60000);
let viewerErr=null; try{await C.sendChatMessage(P,'general',uc,'Carol Viewer','can I post?')}catch(e){viewerErr=e.code}
t('Carol (Viewer) cannot post', viewerErr==='permission-denied');
await B.sendChatMessage(P,'general',ub,'Bob Santoso','Noted.\nTruck mixer confirmed');
t('Alice sees Bob\'s two-line reply live, in order', await until(()=>seen.a.length===2&&seen.a[1].text==='Noted.\nTruck mixer confirmed'&&seen.a[0].uid===ua.uid));
let delErr=null; try{await B.deleteChatMessage(P,'general',seen.b[0].id)}catch(e){delErr=e.code}
t('Bob (Member) cannot delete Alice\'s message', delErr==='permission-denied');
await A.deleteChatMessage(P,'general',seen.a[1].id);
t('Alice (Owner) deletes Bob\'s message; it disappears for Bob', await until(()=>seen.b.length===1));
let blankErr=null; try{await B.sendChatMessage(P,'general',ub,'Bob','   ')}catch(e){blankErr=e.message}
t('blank message stopped before sending', !!blankErr);
// Channels are separate. Use point reads for this assertion so the test does not
// create a second live listener on the same account; live delivery is covered above.
const ideaRef=await A.sendChatMessage(P,'ideas',ua,'Alice Wijaya','idea');
const ideaInIdeas=await B.getChatMessage(P,'ideas',ideaRef.id);
const ideaInGeneral=await B.getChatMessage(P,'general',ideaRef.id);
t('#ideas is separate from #general', ideaInIdeas?.text==='idea' && ideaInGeneral===null && seen.b.length===1);
// older messages
for(let i=0;i<55;i++) await B.sendChatMessage(P,'general',ub,'Bob Santoso','msg '+i);
await until(()=>seen.a.length===50&&seen.a[49].text==='msg 54'&&!seen.a[49].pending);
const last=seen.a.slice(-1)[0], more50=await new Promise(r=>{const u=A.watchChannel(P,'general',50,(l,m)=>{u();r(m)})});
t('newest 50 shown, "older" button offered', seen.a.length===50 && last.text==='msg 54' && more50===true);
const all=await new Promise(r=>{let v;const u=A.watchChannel(P,'general',100,(l,m)=>{v=[l.length,m]});setTimeout(()=>{u();r(v)},2000)});
t('"Show older" loads the rest (56 total, no more)', all[0]===56 && all[1]===false);
// removed member loses access
await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'projects/'+P),{name:'Gedung',ownerUid:ua.uid,createdBy:ua.uid,roles:{[ua.uid]:'owner',[uc.uid]:'viewer'},memberUids:[ua.uid,uc.uid],memberInfo:{}}));
let rmErr=null; try{await B.sendChatMessage(P,'general',ub,'Bob','still here?')}catch(e){rmErr=e.code}
t('Bob removed from project: can no longer post', rmErr==='permission-denied');
// A fresh read must be denied using the updated project membership. The
// cancellation lifecycle of an already-open client listener is a separate concern.
let readErr=null;
try{await B.getChatMessage(P,'general',seen.b[0].id)}catch(e){readErr=e.code}
t('Bob removed from project: cannot read existing chat messages', readErr==='permission-denied');
console.log(`\n${pass} PASS, ${fail} FAIL`); ws.forEach(u=>u()); await env.cleanup(); process.exit(fail?1:0);
