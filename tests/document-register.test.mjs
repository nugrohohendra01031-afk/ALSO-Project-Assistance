// Shared document register on the Firestore + Auth emulators, through the app's own data code
// (assets/js/also-data.js) with the real rules. Checks who sees which register entries by project role,
// shared markups and comments (two people commenting at once), activity merge, and who may change or remove.
// Run: firebase emulators:exec --only firestore,auth "node tests/document-register.test.mjs"
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync, mkdirSync, writeFileSync } from 'fs';
import { openRules } from './rules-for-tests.mjs';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
const dir=new URL('./.e2e-tmp/',import.meta.url); mkdirSync(dir,{recursive:true});
const people=['hendra','elfaza','budi','vina','olga'];
for(const n of people){
  writeFileSync(new URL(`dr-stub-${n}.mjs`,dir),`import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
export const app=initializeApp({apiKey:'demo',projectId:'demo-also',authDomain:'x'},'${n}');
export const auth=getAuth(app); connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
export const useEmulator=true; export const displayName=u=>u.displayName||u.email; export const freshIdToken=async()=>'t';
export async function signUp(email,name){const c=await createUserWithEmailAndPassword(auth,email,'secret123');await updateProfile(c.user,{displayName:name});return c.user}`);
  writeFileSync(new URL(`dr-data-${n}.mjs`,dir),readFileSync(new URL('../assets/js/also-data.js',import.meta.url),'utf8')
    .replace(/"\.\/also-firebase\.js(\?v=[0-9a-f]+)?"/,`"./dr-stub-${n}.mjs"`).replace('"https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"','"firebase/firestore"'));
}
const store=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.sessionStorage=store();globalThis.localStorage={...store(),getItem:k=>k==='also.remember'?'0':null};
let pass=0,fail=0;const t=(n,c,extra='')=>{if(c){pass++;console.log('PASS',n,extra)}else{fail++;console.log('FAIL',n,extra)}};
const denied=async p=>{try{await p;return false}catch(e){return /permission/i.test(e.code||e.message)}};
const env=await initializeTestEnvironment({projectId:'demo-also',firestore:{host:'127.0.0.1',port:8085,rules:openRules()}});
await env.clearFirestore();
const A={};
for(const n of people){const S=await import(new URL(`dr-stub-${n}.mjs`,dir)),D=await import(new URL(`dr-data-${n}.mjs`,dir));A[n]={D,u:await S.signUp(`${n}@x.test`,n[0].toUpperCase()+n.slice(1))}}
const uid=n=>A[n].u.uid,P='proj1';
await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'projects',P),{name:'Rusun',ownerUid:uid('hendra'),createdBy:uid('hendra'),
  roles:{[uid('hendra')]:'owner',[uid('elfaza')]:'member',[uid('budi')]:'member',[uid('vina')]:'viewer'},
  memberUids:[uid('hendra'),uid('elfaza'),uid('budi'),uid('vina')],memberInfo:{}}));
const SHA='a'.repeat(64),SHA2='b'.repeat(64);
const rec=(id,extra={})=>({id,title:'DRAFT DED STR',fileName:'str.pdf',type:'PDF',size:12345,revision:'00',sha256:SHA,fileLink:'https://drive.google.com/file/d/abc/view',visibleTo:['member'],...extra});

// 1. Register and see by role
await A.hendra.D.registerDocument(P,A.hendra.u,'Hendra Nugroho',rec('D-1'));
t('owner registers a document (metadata only)',true);
let L=await A.elfaza.D.listDocuments(P,'member',uid('elfaza'));
t('member sees an entry shared with Members',L.length===1&&L[0].id==='D-1'&&L[0].ownerName==='Hendra Nugroho'&&L[0].sha256===SHA&&L[0].shared===true);
t('the register entry carries no file content',!('blob' in L[0])&&!('data' in L[0]));
L=await A.vina.D.listDocuments(P,'viewer',uid('vina'));
t('viewer does not see an entry shared with Members only',L.length===0);
t('someone outside the project cannot read the register',await denied(A.olga.D.listDocuments(P,'member',uid('olga'))));
t('a member cannot list entries hidden from Members (whole collection query refused)',await denied(A.elfaza.D.listDocuments(P,'owner',uid('elfaza'))));
await A.hendra.D.updateDocumentSharing(P,'D-1',{visibleTo:['member','viewer'],fileLink:'https://drive.google.com/file/d/abc/view'});
L=await A.vina.D.listDocuments(P,'viewer',uid('vina'));
t('after the owner adds Viewers, the viewer sees it',L.length===1);
t('a member cannot change who sees an entry they did not register',await denied(A.elfaza.D.updateDocumentSharing(P,'D-1',{visibleTo:[],fileLink:''})));
t('a viewer cannot register documents',await denied(A.vina.D.registerDocument(P,A.vina.u,'Vina',rec('D-V'))));
t('a link that is not https is cleaned away by the app',A.hendra.D.cleanFileLink('javascript:alert(1)')===''&&A.hendra.D.cleanFileLink(' https://x.test/a ')==='https://x.test/a');
t('the rules refuse a non-https link written directly',await denied(env.authenticatedContext(uid('hendra')).firestore()&&setDoc(doc(env.authenticatedContext(uid('hendra')).firestore(),'projects',P,'documents','D-X'),{title:'x',fileName:'x',type:'PDF',size:1,revision:'00',sha256:SHA,fileLink:'javascript:alert(1)',visibleTo:[],ownerUid:uid('hendra'),ownerName:'H',createdAt:serverTimestamp(),updatedAt:serverTimestamp()})));
t('the rules refuse a missing file fingerprint',await denied(setDoc(doc(env.authenticatedContext(uid('hendra')).firestore(),'projects',P,'documents','D-Y'),{title:'x',fileName:'x',type:'PDF',size:1,revision:'00',sha256:'nothex',fileLink:'',visibleTo:[],ownerUid:uid('hendra'),ownerName:'H',createdAt:serverTimestamp(),updatedAt:serverTimestamp()})));

// Only Owner and Admin register documents (owner's decision, ADR-0002 D1)
t('a member can no longer register a document (Owner and Admin only)',await denied(A.budi.D.registerDocument(P,A.budi.u,'Budi',rec('D-B2',{visibleTo:[],sha256:SHA2,title:'Budi private'}))));
// A member's own private entry registered before that rule (written as it was then)
await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'projects',P,'documents','D-B'),{title:'Budi private',fileName:'str.pdf',type:'PDF',size:12345,revision:'00',sha256:SHA2,fileLink:'',visibleTo:[],ownerUid:uid('budi'),ownerName:'Budi',createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
L=await A.budi.D.listDocuments(P,'member',uid('budi'));
t('a member sees their own entry even when it is not shared with Members',L.some(d=>d.id==='D-B')&&L.some(d=>d.id==='D-1'));
L=await A.elfaza.D.listDocuments(P,'member',uid('elfaza'));
t("another member does not see that private entry",!L.some(d=>d.id==='D-B'));
L=await A.hendra.D.listDocuments(P,'owner',uid('hendra'));
t('the owner sees every entry',L.length===2);

// 2. Shared markups and comments
const m={id:'MK-1',kind:'pin',pageIndex:1,geometry:{x:.4,y:.5},comments:[{id:'CM-1',text:'@Elfaza Athika Tolong cek',authorUid:uid('hendra'),authorName:'Hendra',createdAt:'2026-12-23T13:00:00.000Z',mentions:[uid('elfaza')]}],events:[],status:'open',authorUid:uid('hendra'),authorName:'Hendra',createdAt:'2026-12-23T13:00:00.000Z'};
await A.hendra.D.saveMarkup(P,'D-1',A.hendra.u,m);
let R=await A.elfaza.D.loadDocumentReview(P,'D-1');
t('the mentioned member reads the markup on another device',R.list.length===1&&R.list[0].id==='MK-1'&&R.list[0].pageIndex===1&&R.list[0].comments[0].id==='CM-1');
// Two people reply at the same time, each from their own copy
const e1={...m,comments:[...m.comments,{id:'CM-2',text:'Siap, saya cek',authorUid:uid('elfaza'),authorName:'Elfaza',createdAt:'2026-12-23T13:05:00.000Z',mentions:[]}]};
const h1={...m,status:'in_progress',events:[{type:'status',from:'open',to:'in_progress',by:uid('hendra'),at:'2026-12-23T13:05:01.000Z'}],comments:[...m.comments,{id:'CM-3',text:'Lihat juga balok B2',authorUid:uid('hendra'),authorName:'Hendra',createdAt:'2026-12-23T13:05:02.000Z',mentions:[]}]};
await Promise.all([A.elfaza.D.saveMarkup(P,'D-1',A.elfaza.u,e1),A.hendra.D.saveMarkup(P,'D-1',A.hendra.u,h1)]);
R=await A.hendra.D.loadDocumentReview(P,'D-1');
const ids=R.list[0].comments.map(c=>c.id);
t('two replies sent at the same time are both kept',ids.includes('CM-1')&&ids.includes('CM-2')&&ids.includes('CM-3')&&ids.length===3,JSON.stringify(ids));
t('the original author stays on the markup after a reply',R.list[0].authorUid===uid('hendra'));
t('a viewer cannot write markups',await denied(A.vina.D.saveMarkup(P,'D-1',A.vina.u,{...m,id:'MK-V',authorUid:uid('vina')})));
t('a member cannot add a markup to an entry they cannot see',await denied(A.elfaza.D.saveMarkup(P,'D-B',A.elfaza.u,{...m,id:'MK-E',authorUid:uid('elfaza')})));
t("a member cannot delete someone else's markup",await denied(A.elfaza.D.deleteMarkup(P,'D-1','MK-1')));
await A.elfaza.D.saveMarkup(P,'D-1',A.elfaza.u,{...m,id:'MK-2',authorUid:uid('elfaza'),authorName:'Elfaza',comments:[]});
await A.elfaza.D.deleteMarkup(P,'D-1','MK-2');
t('a member deletes their own markup',(await A.hendra.D.loadDocumentReview(P,'D-1')).list.length===1);

// 3. Scales, page order and activity merge
await A.hendra.D.saveReviewState(P,'D-1',A.hendra.u,{scales:{'1':{x:0,y:0,x2:.5,y2:0,length:6,unit:'m'}},pageOrder:[1,0,2],log:[{at:'2026-12-23T13:00:00.000Z',byUid:uid('hendra'),type:'created',markupId:'MK-1'}]});
await A.elfaza.D.saveReviewState(P,'D-1',A.elfaza.u,{scales:{'1':{x:0,y:0,x2:.5,y2:0,length:6,unit:'m'}},pageOrder:[1,0,2],log:[{at:'2026-12-23T13:05:00.000Z',byUid:uid('elfaza'),type:'replied',markupId:'MK-1'}]});
R=await A.vina.D.loadDocumentReview(P,'D-1');
t('a viewer reads the shared scale and page order',R.scales['1']?.length===6&&JSON.stringify(R.pageOrder)==='[1,0,2]');
t('activity from both people is merged, oldest first',R.log.length===2&&R.log[0].byUid===uid('hendra')&&R.log[1].byUid===uid('elfaza'));
t('a viewer cannot change the shared scale',await denied(A.vina.D.saveReviewState(P,'D-1',A.vina.u,{scales:{},pageOrder:null,log:[]})));
// Copies of sheets (owner, 2026-12-25): kept in the review's shared state; the file is not changed
await A.elfaza.D.saveReviewState(P,'D-1',A.elfaza.u,{scales:{},pageOrder:[1,0,3,2],pageCopies:[0],log:[]});
R=await A.vina.D.loadDocumentReview(P,'D-1');
t('copies of sheets are shared with the project',JSON.stringify(R.pageCopies)==='[0]'&&JSON.stringify(R.pageOrder)==='[1,0,3,2]');
t('a list of more than 200 copies is refused',await denied(setDoc(doc(env.authenticatedContext(uid('hendra')).firestore(),'projects',P,'documents','D-1','state','review'),{scales:{},pageOrder:null,pageCopies:Array(201).fill(0),log:[],updatedBy:uid('hendra'),updatedAt:serverTimestamp()})));

// 3a. Document discussion (the revision record): one record per message, live, never edited
{
  const seen=[];const stop=A.elfaza.D.watchDiscussion(P,'D-1',list=>seen.push(list.map(x=>x.id).join()),e=>seen.push('error:'+(e.code||e)));
  await A.hendra.D.postDiscussion(P,'D-1',A.hendra.u,'Hendra','owner',{id:'DC-1',text:'Rev. A: tolong cek elevasi pondasi',pageIndex:0,revision:'A',mentions:[uid('elfaza')],createdAt:'2026-12-24T09:00:00.000Z'});
  await A.elfaza.D.postDiscussion(P,'D-1',A.elfaza.u,'Elfaza','member',{id:'DC-2',text:'Siap, saya cek hari ini',pageIndex:0,revision:'A',createdAt:'2026-12-24T09:01:00.000Z'});
  const until=async f=>{for(let i=0;i<80;i++){if(f())return true;await new Promise(r=>setTimeout(r,50))}return false};
  await A.elfaza.D.postDiscussion(P,'D-1',A.elfaza.u,'Elfaza','member',{id:'DC-3',text:'Elevasi sudah saya cek: -1.50',pageIndex:0,revision:'A',createdAt:'2026-12-24T09:02:00.000Z',replyTo:{id:'DC-1',authorName:'Hendra',text:'Rev. A: tolong cek elevasi pondasi'}});
  t('another member sees new document comments live, oldest first',await until(()=>seen.includes('DC-1,DC-2,DC-3')),JSON.stringify(seen));
  stop();
  let msgs=[];const stop2=A.vina.D.watchDiscussion(P,'D-1',l=>{msgs=l},()=>{});await until(()=>msgs.length===3);stop2();
  t('a viewer reads the discussion with author, role and time',msgs.length===3&&msgs[0].authorName==='Hendra'&&msgs[0].role==='owner'&&/^2026|^20\d\d-/.test(msgs[0].createdAt)&&msgs[0].mentions[0]===uid('elfaza'));
  t('a reply keeps the message it answers (id, author, first words)',msgs[2]&&msgs[2].replyTo&&msgs[2].replyTo.id==='DC-1'&&msgs[2].replyTo.authorName==='Hendra');
  t('a reply quote with extra fields is refused',await denied(setDoc(doc(env.authenticatedContext(uid('elfaza')).firestore(),'projects',P,'documents','D-1','discussion','DC-Q'),{id:'DC-Q',text:'x',uid:uid('elfaza'),name:'Elfaza',role:'member',markupId:'',pageIndex:0,revision:'A',mentions:[],at:'',createdAt:serverTimestamp(),replyTo:{id:'DC-1',authorName:'Hendra',text:'x',uid:'someone'}})));
  t('a viewer cannot write in the discussion',await denied(A.vina.D.postDiscussion(P,'D-1',A.vina.u,'Vina','viewer',{id:'DC-V',text:'x'})));
  t('a member cannot write in the discussion of an entry they cannot see',await denied(A.elfaza.D.postDiscussion(P,'D-B',A.elfaza.u,'Elfaza','member',{id:'DC-E',text:'x'})));
  const fsE=env.authenticatedContext(uid('elfaza')).firestore();
  t('nobody can write a comment as someone else',await denied(setDoc(doc(fsE,'projects',P,'documents','D-1','discussion','DC-F'),{id:'DC-F',text:'x',uid:uid('hendra'),name:'Hendra',role:'owner',markupId:'',pageIndex:0,revision:'A',mentions:[],at:'',createdAt:serverTimestamp()})));
  t('a comment cannot carry a made-up time',await denied(setDoc(doc(fsE,'projects',P,'documents','D-1','discussion','DC-G'),{id:'DC-G',text:'x',uid:uid('elfaza'),name:'Elfaza',role:'member',markupId:'',pageIndex:0,revision:'A',mentions:[],at:'',createdAt:new Date(2020,0,1)})));
  t('a comment cannot be edited afterwards, even by its author',await denied(setDoc(doc(fsE,'projects',P,'documents','D-1','discussion','DC-2'),{id:'DC-2',text:'changed',uid:uid('elfaza'),name:'Elfaza',role:'member',markupId:'',pageIndex:0,revision:'A',mentions:[],at:'',createdAt:serverTimestamp()})));
  const {deleteDoc}=await import('firebase/firestore');
  t('a member cannot delete a comment, even their own (the record stays)',await denied(deleteDoc(doc(fsE,'projects',P,'documents','D-1','discussion','DC-2'))));
}

// 3b. New revision and the project folder link
t('a member cannot register a new revision (Owner and Admin only)',await denied(A.elfaza.D.registerDocument(P,A.elfaza.u,'Elfaza Athika',rec('D-2E',{revision:'01',sha256:'c'.repeat(64),supersedes:'D-1'}))));
await A.hendra.D.registerDocument(P,A.hendra.u,'Hendra Nugroho',rec('D-2',{revision:'01',sha256:'c'.repeat(64),fileLink:'https://drive.google.com/file/d/hendra-rev01/view',supersedes:'D-1'}));
L=await A.hendra.D.listDocuments(P,'owner',uid('hendra'));
t('the owner registers a new revision, naming the revision it replaces',L.some(d=>d.id==='D-2'&&d.supersedes==='D-1'&&d.ownerUid===uid('hendra')&&d.fileLink.includes('hendra-rev01')));
t('the older revision keeps its own link',L.find(d=>d.id==='D-1')?.fileLink==='https://drive.google.com/file/d/abc/view');
t('the rules refuse a malformed revision reference',await denied(setDoc(doc(env.authenticatedContext(uid('hendra')).firestore(),'projects',P,'documents','D-3'),{title:'x',fileName:'x.pdf',type:'PDF',size:1,revision:'02',sha256:SHA,fileLink:'',visibleTo:['member'],ownerUid:uid('hendra'),ownerName:'H',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),supersedes:'../D-1'})));
await A.hendra.D.updateProjectFields(P,{folderLink:'https://drive.google.com/drive/folders/PROJ1'});
let fl='';await env.withSecurityRulesDisabled(async ctx=>{fl=(await getDoc(doc(ctx.firestore(),'projects',P))).data().folderLink});
t('the project owner saves the project folder link',fl==='https://drive.google.com/drive/folders/PROJ1');
t('the folder link must be https',await denied(A.hendra.D.updateProjectFields(P,{folderLink:'javascript:alert(1)'})));
t('a member cannot change the project folder link',await denied(A.elfaza.D.updateProjectFields(P,{folderLink:'https://evil.example/x'})));
await A.hendra.D.removeDocument(P,'D-2');

// 4. Remove
t("a member cannot remove the owner's entry",await denied(A.elfaza.D.removeDocument(P,'D-1')));
await A.hendra.D.removeDocument(P,'D-1');
{ let left=-1;await env.withSecurityRulesDisabled(async ctx=>{const {getDocs,collection}=await import('firebase/firestore');left=(await getDocs(collection(ctx.firestore(),'projects',P,'documents','D-1','discussion'))).size});
  t('removing the document also removes its discussion',left===0,'('+left+' left)'); }
let gone=[];await env.withSecurityRulesDisabled(async ctx=>{const f=ctx.firestore();gone=[(await getDoc(doc(f,'projects',P,'documents','D-1'))).exists(),(await getDoc(doc(f,'projects',P,'documents','D-1','markups','MK-1'))).exists(),(await getDoc(doc(f,'projects',P,'documents','D-1','state','review'))).exists()]});
t('the owner removes the entry with its markups and state',gone.every(x=>x===false),JSON.stringify(gone));
await A.budi.D.removeDocument(P,'D-B');
let still=true;await env.withSecurityRulesDisabled(async ctx=>{still=(await getDoc(doc(ctx.firestore(),'projects',P,'documents','D-B'))).exists()});
t('a member removes their own entry',!still);

// 5. Reference-only document registration (no file size or fingerprint stored)
{
  const refOnly=rec('D-REF',{referenceOnly:true,driveFileId:'abcdefghijk123456',driveParentId:'folderabcdefghijk'});
  delete refOnly.size; delete refOnly.sha256;
  await A.hendra.D.registerDocument(P,A.hendra.u,'Hendra Nugroho',refOnly);
  const fsH=env.authenticatedContext(uid('hendra')).firestore();
  const refSnap=await getDoc(doc(fsH,'projects',P,'documents','D-REF'));
  const refData=refSnap.data();
  t('reference-only registration is accepted by Firestore rules',refSnap.exists()&&refData.referenceOnly===true);
  t('reference-only record stores no size or fingerprint',!('size' in refData)&&!('sha256' in refData));
  t('reference-only record stores the selected Drive reference',refData.driveFileId==='abcdefghijk123456'&&refData.driveParentId==='folderabcdefghijk');
  await A.hendra.D.updateDocumentSharing(P,'D-REF',{visibleTo:['member','viewer'],fileLink:'https://drive.google.com/file/d/abcdefghijk123456/view'});
  t('reference-only record sharing can be updated without size or fingerprint',true);
  const refBadBase={title:'Bad Ref',fileName:'str.pdf',type:'PDF',revision:'00',fileLink:'https://drive.google.com/file/d/abc/view',visibleTo:['member'],ownerUid:uid('hendra'),ownerName:'Hendra',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),referenceOnly:true,driveFileId:'abcdefghijk123456',driveParentId:'folderabcdefghijk'};
  t('reference-only record with size is refused by rules',await denied(setDoc(doc(fsH,'projects',P,'documents','D-REF-SIZE'),{...refBadBase,size:123})));
  t('reference-only record with sha256 is refused by rules',await denied(setDoc(doc(fsH,'projects',P,'documents','D-REF-SHA'),{...refBadBase,sha256:SHA})));
  const refNoDrive={...refBadBase}; delete refNoDrive.driveFileId; delete refNoDrive.driveParentId;
  t('reference-only record without Drive reference is refused by rules',await denied(setDoc(doc(fsH,'projects',P,'documents','D-REF-NODRIVE'),refNoDrive)));
  await A.hendra.D.removeDocument(P,'D-REF');
}

console.log(`${pass} PASS, ${fail} FAIL`);
await env.cleanup();
process.exit(fail?1:0);
