// Project invitation by email between two real accounts on the Auth + Firestore emulators, using the app's own code.
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync, mkdirSync, writeFileSync } from 'fs';
globalThis.document={visibilityState:'visible',addEventListener(){},getElementById:()=>({})};globalThis.addEventListener=()=>{};
globalThis.location={origin:'https://also-project-assistance.web.app',pathname:'/project-management.html'};
const dir=new URL('./.e2e-tmp/',import.meta.url); mkdirSync(dir,{recursive:true});
const dataSrc=readFileSync(new URL('../assets/js/also-data.js',import.meta.url),'utf8');
for(const u of ['a','b']){
  writeFileSync(new URL(`istub-${u}.mjs`,dir),`import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
export const app=initializeApp({apiKey:'demo',projectId:'demo-also',authDomain:'x'},'iuser-${u}');
export const auth=getAuth(app); connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
export const useEmulator=true;
export const displayName=u=>u.displayName||u.email;
export const freshIdToken=async u=>u.getIdToken(true);
export async function signUp(email,name){const c=await createUserWithEmailAndPassword(auth,email,'secret123');await updateProfile(c.user,{displayName:name});return c.user}
`);
  writeFileSync(new URL(`idata-${u}.mjs`,dir),dataSrc.replace(/"\.\/also-firebase\.js(\?v=[0-9a-f]+)?"/,`"./istub-${u}.mjs"`).replace('"https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"','"firebase/firestore"'));
}
const [SA,SB,A,B]=await Promise.all(['istub-a','istub-b','idata-a','idata-b'].map(f=>import(new URL(f+'.mjs',dir))));
let pass=0,fail=0; const t=(n,c)=>{if(c){pass++;console.log('PASS',n)}else{fail++;console.log('FAIL',n)}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,ms=10000)=>{const s=Date.now();while(Date.now()-s<ms){if(f())return true;await sleep(100)}return false};
const env=await initializeTestEnvironment({projectId:'demo-also',firestore:{host:'127.0.0.1',port:8085,rules:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')}});
// Mark both emails as confirmed in the Auth emulator, as Google sign-in or a confirmation link would.
async function confirm(user){const r=await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-also/accounts:update`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify({localId:user.uid,emailVerified:true})});if(!r.ok)throw new Error(await r.text());await user.reload();await user.getIdToken(true)}
const ua=await SA.signUp('hendra@x.com','Hendra Nugroho'), ub=await SB.signUp('Second.Account@Gmail.com','Second Account');
await confirm(ua);await confirm(ub);
await A.ensureProfile(ua);await B.ensureProfile(ub);
let bInv=[],bProj=[],bErr=null;
B.watchMyInvites(ub,l=>{bInv=l},e=>{bErr=e.code});B.watchMyProjects(ub,l=>{bProj=l},e=>{bErr=e.code});
const {id}=await A.createProject(ua,{name:'Gedung Kantor',description:'',template:'Custom Project',location:'Jambi',status:'New'},{emails:[{email:'second.account@gmail.com',role:'member'}]});
t('invitation appears for the second account (email typed in lower case, account has capitals)', await until(()=>bInv.length===1&&bInv[0].projectId===id));
t('no error loading invitations', bErr===null);
t('invitation shows project name, inviter and role', bInv[0]?.projectName==='Gedung Kantor'&&bInv[0]?.invitedByName==='Hendra Nugroho'&&bInv[0]?.role==='member');
t('project not in the second account\'s list before accepting', bProj.length===0);
await B.acceptInvite(ub,bInv[0]);
t('after Accept the project appears for the second account', await until(()=>bProj.some(p=>p.id===id)));
t('second account is a Member (shared with me, not owner)', B.projectRole(bProj.find(p=>p.id===id),ub.uid)==='member');
t('invitation is gone after accepting', await until(()=>bInv.length===0));
console.log(`\n${pass}/${pass+fail} passed`);
await env.cleanup(); process.exit(fail?1:0);
