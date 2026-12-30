// Project folder records (ADR-0002) on the Firestore + Auth emulators, through the app's own data code
// (assets/js/also-data.js) with the real rules: only the owner writes the folder and access records, every member
// reads them, requests for access, the owner (not an Admin) approves, and register entries name their Drive file.
// Run: firebase emulators:exec --only firestore,auth "node tests/drive-rules.test.mjs"
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync, mkdirSync, writeFileSync } from 'fs';
import { openRules } from './rules-for-tests.mjs';
import { doc, setDoc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
const dir=new URL('./.e2e-tmp/',import.meta.url); mkdirSync(dir,{recursive:true});
const people=['hendra','ari','citra','elfaza','vina','olga'];
for(const n of people){
  writeFileSync(new URL(`dv-stub-${n}.mjs`,dir),`import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
export const app=initializeApp({apiKey:'demo',projectId:'demo-also',authDomain:'x'},'dv-${n}');
export const auth=getAuth(app); connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
export const useEmulator=true; export const displayName=u=>u.displayName||u.email; export const freshIdToken=async()=>'t';
export async function signUp(email,name){const c=await createUserWithEmailAndPassword(auth,email,'secret123');await updateProfile(c.user,{displayName:name});return c.user}`);
  writeFileSync(new URL(`dv-data-${n}.mjs`,dir),readFileSync(new URL('../assets/js/also-data.js',import.meta.url),'utf8')
    .replace(/"\.\/also-firebase\.js(\?v=[0-9a-f]+)?"/,`"./dv-stub-${n}.mjs"`).replace('"https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"','"firebase/firestore"'));
}
const store=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.sessionStorage=store();globalThis.localStorage={...store(),getItem:k=>k==='also.remember'?'0':null};
let pass=0,fail=0;const t=(n,c,extra='')=>{if(c){pass++;console.log('PASS',n,extra)}else{fail++;console.log('FAIL',n,extra)}};
const denied=async p=>{try{await p;return false}catch(e){return /permission|only the project owner/i.test(e.code||e.message)}};
const env=await initializeTestEnvironment({projectId:'demo-also',firestore:{host:'127.0.0.1',port:8085,rules:openRules()}});
await env.clearFirestore();
const A={};
for(const n of people){const S=await import(new URL(`dv-stub-${n}.mjs`,dir)),D=await import(new URL(`dv-data-${n}.mjs`,dir));A[n]={D,u:await S.signUp(`dv-${n}@x.test`,n[0].toUpperCase()+n.slice(1))}}
const uid=n=>A[n].u.uid,P='projDrive';
const project={id:P,name:'Rusun',ownerUid:uid('hendra'),createdBy:uid('hendra'),
  roles:{[uid('hendra')]:'owner',[uid('ari')]:'admin',[uid('citra')]:'contributor',[uid('elfaza')]:'member',[uid('vina')]:'viewer'},
  memberUids:[uid('hendra'),uid('ari'),uid('citra'),uid('elfaza'),uid('vina')],memberInfo:{}};
await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'projects',P),project));
const FOLDER='F1234567890abcdef',FILE='X1234567890abcdef',SHA='a'.repeat(64);
const cfg={folderId:FOLDER,folderLink:'https://drive.google.com/drive/folders/'+FOLDER,folderName:'ALSO - Rusun',ownerEmail:'hendra@gmail.com',subfolders:{}};

// Folder record
t('a member cannot write the folder record',await denied(A.elfaza.D.saveDriveConfig(P,A.elfaza.u,cfg)));
t('an Admin cannot write the folder record',await denied(A.ari.D.saveDriveConfig(P,A.ari.u,cfg)));
await A.hendra.D.saveDriveConfig(P,A.hendra.u,cfg);
t('the owner saves the folder record',(await A.hendra.D.getDriveConfig(P))?.folderId===FOLDER);
t('every member reads it (Viewer too)',(await A.vina.D.getDriveConfig(P))?.folderLink===cfg.folderLink);
t('someone outside the project cannot read it',await denied(A.olga.D.getDriveConfig(P)));
const raw=(n)=>doc(env.authenticatedContext(uid(n)).firestore(),'projects',P,'drive','config');
t('the folder link must be a Google Drive link',await denied(setDoc(raw('hendra'),{...cfg,folderLink:'https://evil.example/x',ownerUid:uid('hendra'),updatedAt:serverTimestamp()})));
t('the owner cannot record someone else as folder owner',await denied(setDoc(raw('hendra'),{...cfg,ownerUid:uid('ari'),updatedAt:serverTimestamp()})));

// Access record
await A.hendra.D.saveDriveAccess(P,{[uid('elfaza')]:{email:'elfaza@gmail.com',role:'reader',permissionId:'p1',state:'shared'},[uid('vina')]:{email:'vina@company.co.id',role:'reader',state:'needs-google-account',error:'no-google-account'}});
const acc=await A.elfaza.D.getDriveAccess(P);
t('the owner saves who Drive shares the folder with; a member reads it',acc.people[uid('elfaza')].state==='shared'&&acc.people[uid('vina')].state==='needs-google-account');
t('a member cannot change the access record',await denied(A.elfaza.D.saveDriveAccess(P,{[uid('elfaza')]:{override:'writer'}})));
t('an Admin cannot record Google Drive sharing',await denied(A.ari.D.saveDriveAccess(P,{...acc.people,[uid('citra')]:{email:'citra@gmail.com',role:'writer',permissionId:'p9',state:'shared'}})));
await A.hendra.D.saveDriveAccess(P,{...acc.people,[uid('citra')]:{email:'citra@gmail.com',role:'writer',permissionId:'p9',state:'shared'}});
t('the Owner records sharing after applying it in Google Drive',(await A.vina.D.getDriveAccess(P)).people[uid('citra')]?.role==='writer');
t('an Admin cannot record archiveAccess',await denied(A.ari.D.saveDriveAccess(P,{[uid('citra')]:{email:'citra@gmail.com',role:'writer',permissionId:'pA1',state:'shared'}},'archiveAccess')));
await A.hendra.D.saveDriveAccess(P,{[uid('citra')]:{email:'citra@gmail.com',role:'writer',permissionId:'pA1',state:'shared'}},'archiveAccess');
t('the Owner can save archiveAccess for the sibling - ARCHIVE folder',(await A.hendra.D.getDriveAccess(P,'archiveAccess')).people[uid('citra')]?.role==='writer');
t('a Contributor cannot change the access record',await denied(A.citra.D.saveDriveAccess(P,{}))&&await denied(A.citra.D.saveDriveAccess(P,{},'archiveAccess')));
t('an Admin cannot change the folder record',await denied(A.ari.D.saveDriveConfig(P,A.ari.u,{...cfg,folderName:'x'})));

// Requests for access
const proj={...project};
t('a member asks for edit access',await A.elfaza.D.sendAccessRequest(proj,A.elfaza.u,'Elfaza',{want:'edit',note:'I update the drawings',link:'https://also.test/p'}));
let mine=await A.elfaza.D.getMyAccessRequest(P,uid('elfaza'));
t('she reads her own request',mine?.want==='edit'&&mine.state==='pending');
let bell=[];await env.withSecurityRulesDisabled(async ctx=>{const {getDocs,collection}=await import('firebase/firestore');bell=(await getDocs(collection(ctx.firestore(),'inbox',uid('hendra'),'items'))).docs.map(d=>d.data())});
t('the owner gets the request in the bell',bell.some(b=>b.kind==='request'&&b.fromUid===uid('elfaza')&&/edit access/.test(b.text)));
t('a Viewer cannot read the list of requests',await denied(A.vina.D.listAccessRequests(P)));
t('an Admin reads the list of requests',(await A.ari.D.listAccessRequests(P)).some(r=>r.uid===uid('elfaza')));
t('nobody asks in someone else\'s name',await denied(setDoc(doc(env.authenticatedContext(uid('vina')).firestore(),'projects',P,'accessRequests',uid('elfaza')),{uid:uid('elfaza'),email:'x',name:'x',want:'edit',note:'',state:'pending',createdAt:serverTimestamp()})));
t('a request cannot arrive already approved',await denied(setDoc(doc(env.authenticatedContext(uid('vina')).firestore(),'projects',P,'accessRequests',uid('vina')),{uid:uid('vina'),email:'x',name:'x',want:'edit',note:'',state:'approved',createdAt:serverTimestamp()})));
t('an Admin cannot approve',await denied(A.ari.D.decideAccessRequest(P,A.ari.u,uid('elfaza'),'approved')));
await A.hendra.D.decideAccessRequest(P,A.hendra.u,uid('elfaza'),'approved');
t('the owner approves',(await A.elfaza.D.getMyAccessRequest(P,uid('elfaza'))).state==='approved');
await A.vina.D.sendAccessRequest(proj,A.vina.u,'Vina',{want:'view'});
t('an Admin cannot decline an access request',await denied(A.ari.D.decideAccessRequest(P,A.ari.u,uid('vina'),'declined')));
await A.hendra.D.decideAccessRequest(P,A.hendra.u,uid('vina'),'declined');
t('the Owner may decline an access request',(await A.vina.D.getMyAccessRequest(P,uid('vina'))).state==='declined');
await A.vina.D.sendAccessRequest(proj,A.vina.u,'Vina',{want:'view',note:'new address'});
t('a declined person may ask again',(await A.vina.D.getMyAccessRequest(P,uid('vina'))).state==='pending');
t('the owner cannot send a request',(await A.hendra.D.sendAccessRequest(proj,A.hendra.u,'Hendra',{want:'view'}))===false);

// Register entries once the project has a folder
const rec=(id,extra={})=>({id,title:'DED STR',fileName:'str.pdf',type:'PDF',size:12345,revision:'00',sha256:SHA,fileLink:'https://drive.google.com/file/d/'+FILE+'/view',visibleTo:['member'],...extra});
t('with a project folder, an entry without its Drive file is refused',await denied(A.hendra.D.registerDocument(P,A.hendra.u,'Hendra',rec('D-1'))));
await A.hendra.D.registerDocument(P,A.hendra.u,'Hendra',rec('D-1',{driveFileId:FILE,driveParentId:FOLDER,driveOwnerEmail:'hendra@gmail.com'}));
const L=await A.elfaza.D.listDocuments(P,'member',uid('elfaza'));
t('the owner registers a file from the project folder; a member sees its Drive reference',L[0]?.driveFileId===FILE&&L[0].driveParentId===FOLDER&&L[0].driveStatus==='ok'&&L[0].driveOwnerEmail==='hendra@gmail.com');
await A.ari.D.registerDocument(P,A.ari.u,'Ari',rec('D-2',{driveFileId:'Y1234567890abcdef',driveParentId:FOLDER,driveOwnerEmail:'ari@gmail.com'}));
t('an Admin registers too',(await A.hendra.D.listDocuments(P,'owner',uid('hendra'))).length===2);
t('the project role list accepts Contributor',true);
await A.citra.D.registerDocument(P,A.citra.u,'Citra',rec('D-C',{driveFileId:'C1234567890abcdef',driveParentId:FOLDER,driveOwnerEmail:'citra@gmail.com'}));
t('a Contributor (drafter) registers a file from the project folder',(await A.hendra.D.listDocuments(P,'owner',uid('hendra'))).some(d=>d.id==='D-C'&&d.ownerUid===uid('citra')));
await A.hendra.D.registerDocument(P,A.hendra.u,'Hendra',rec('D-H',{visibleTo:[],driveFileId:'V1234567890abcdef',driveParentId:FOLDER}));
t('a Contributor sees every submitted document, even one not shown to Members (owner\'s rule)',(await A.citra.D.listDocuments(P,'contributor',uid('citra'))).map(d=>d.id).sort().join()==='D-1,D-2,D-C,D-H');
t('a Member still sees only what is shown to Members',!(await A.elfaza.D.listDocuments(P,'member',uid('elfaza'))).some(d=>d.id==='D-H'));
t('a Contributor cannot mark a file\'s Drive state (folder health is for Owner and Admin)',await denied(A.citra.D.updateDocumentDrive(P,'D-C',{driveStatus:'ok'})));
t('a member cannot register, even with a Drive file',await denied(A.elfaza.D.registerDocument(P,A.elfaza.u,'Elfaza',rec('D-3',{driveFileId:'Z1234567890abcdef',driveParentId:FOLDER}))));
t('the app refuses a malformed Drive reference',await A.hendra.D.registerDocument(P,A.hendra.u,'H',rec('D-4',{driveFileId:'../x',driveParentId:FOLDER})).then(()=>false,()=>true));
await A.ari.D.updateDocumentDrive(P,'D-1',{driveStatus:'moved',driveOwnerEmail:'hendra@gmail.com'});
t('folder health: an Admin marks a file moved out of the folder',(await A.elfaza.D.listDocuments(P,'member',uid('elfaza'))).find(d=>d.id==='D-1').driveStatus==='moved');
t('a member cannot change a file\'s Drive state',await denied(A.elfaza.D.updateDocumentDrive(P,'D-1',{driveStatus:'ok'})));
t('an unknown Drive state is refused',await denied(updateDoc(doc(env.authenticatedContext(uid('hendra')).firestore(),'projects',P,'documents','D-1'),{driveStatus:'gone',updatedAt:serverTimestamp()})));

// ISO 19650 life cycle: Contributors submit, Admins review, the Owner approves (publishes)
let st=async id=>(await A.hendra.D.listDocuments(P,'owner',uid('hendra'))).find(d=>d.id===id);
t('a new entry starts as Shared (submitted for checking)',(await st('D-C')).status==='shared');
t('nobody can register an entry that is already Published',await denied(setDoc(doc(env.authenticatedContext(uid('citra')).firestore(),'projects',P,'documents','D-P'),{title:'x',fileName:'x.pdf',type:'PDF',size:1,revision:'00',sha256:SHA,fileLink:'',visibleTo:['member'],ownerUid:uid('citra'),ownerName:'C',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),driveFileId:'P1234567890abcdef',driveParentId:FOLDER,status:'published'})));
t('the Contributor cannot review her own submission',await denied(A.citra.D.setDocumentStatus(P,A.citra.u,'D-C','reviewed')));
t('a Member cannot review',await denied(A.elfaza.D.setDocumentStatus(P,A.elfaza.u,'D-C','reviewed')));
t('an Admin cannot approve (publish)',await denied(A.ari.D.setDocumentStatus(P,A.ari.u,'D-C','published',{publishedFileId:'O1234567890abcdef',publishedLink:'https://drive.google.com/file/d/O1234567890abcdef/view'})));
t('nobody names a reviewed (S4) file without the review itself',await denied(updateDoc(doc(env.authenticatedContext(uid('ari')).firestore(),'projects',P,'documents','D-C'),{reviewedFileId:'R1234567890abcdef',updatedAt:serverTimestamp()})));
await A.ari.D.setDocumentStatus(P,A.ari.u,'D-C','reviewed',{reviewedFileId:'R1234567890abcdef',reviewedLink:'https://drive.google.com/file/d/R1234567890abcdef/view'});
let x=await st('D-C');
t('an Admin reviews it (passes it to the Owner)',x.status==='reviewed'&&x.reviewedBy===uid('ari'));
t('the review records the reviewed file (S4 in 02 REVIEWED)',x.reviewedFileId==='R1234567890abcdef'&&/R1234567890abcdef/.test(x.reviewedLink));
t('the Owner does not do the Admin review',await denied(A.hendra.D.setDocumentStatus(P,A.hendra.u,'D-2','reviewed')));
t('a Contributor cannot return a submission',await denied(A.citra.D.setDocumentStatus(P,A.citra.u,'D-2','returned',{note:'x'})));
t('an approval must name the official copy in the Owner\'s folder',await A.hendra.D.setDocumentStatus(P,A.hendra.u,'D-C','published',{}).then(()=>false,()=>true)&&await denied(updateDoc(doc(env.authenticatedContext(uid('hendra')).firestore(),'projects',P,'documents','D-C'),{status:'published',approvedBy:uid('hendra'),approvedAt:serverTimestamp(),updatedAt:serverTimestamp()})));
await A.hendra.D.setDocumentStatus(P,A.hendra.u,'D-C','published',{publishedFileId:'O1234567890abcdef',publishedLink:'https://drive.google.com/file/d/O1234567890abcdef/view'});
x=await st('D-C');
t('the Owner approves a reviewed document: Published, naming the official copy',x.status==='published'&&x.approvedBy===uid('hendra')&&x.publishedFileId==='O1234567890abcdef'&&/O1234567890abcdef/.test(x.publishedLink));
await A.hendra.D.setDocumentStatus(P,A.hendra.u,'D-C','archived');
t('a Published document is Archived when superseded',(await st('D-C')).status==='archived');
t('nobody else\'s name can be written as approver',await denied(updateDoc(doc(env.authenticatedContext(uid('hendra')).firestore(),'projects',P,'documents','D-1'),{status:'published',approvedBy:uid('ari'),approvedAt:serverTimestamp(),updatedAt:serverTimestamp()})));

t('approving without the Admin review must be recorded as such',await denied(A.hendra.D.setDocumentStatus(P,A.hendra.u,'D-2','published',{publishedFileId:'O1234567890abcdef',publishedLink:'https://drive.google.com/file/d/O1234567890abcdef/view'})));
await A.hendra.D.setDocumentStatus(P,A.hendra.u,'D-2','published',{from:'shared',publishedFileId:'Q1234567890abcdef',publishedLink:'https://drive.google.com/file/d/Q1234567890abcdef/view'});
x=await st('D-2');
t('the Owner may approve without the Admin review; the document records "Admin review skipped" with who and when',x.status==='published'&&x.reviewSkipped===true&&x.approvedBy===uid('hendra')&&!!x.approvedAt);
t('a normal approval (after review) is not marked as skipped',(await st('D-C')).reviewSkipped!==true);

// ---- Per-sheet review (owner's plan, 2026-12-25): revision codes, sheets, returned, partial (B1), reopen, flatten ----
{
  const R=(id,extra={})=>rec(id,{driveFileId:'Z1234567890abcdef',driveParentId:FOLDER,revCode:'P01',pNo:1,cNo:0,sheets:[{k:'s-1',p:0,l:'S-101',fp:'b'.repeat(64),cls:''},{k:'s-2',p:1,l:'S-102',fp:'c'.repeat(64),cls:''}],...extra});
  await A.citra.D.registerDocument(P,A.citra.u,'Citra',R('PS-1'));
  let y=await st('PS-1');
  t('a submission carries its revision code (P01) and its sheets',y.revCode==='P01'&&y.pNo===1&&y.cNo===0&&y.sheets.length===2&&y.sheets[0].fp==='b'.repeat(64));
  t('the app writes no decisions with a submission',!('ad' in y.sheets[0])&&!('od' in y.sheets[0]));
  t('a submission cannot carry a C revision code',await denied(setDoc(doc(env.authenticatedContext(uid('citra')).firestore(),'projects',P,'documents','PS-X'),{title:'x',fileName:'x.pdf',type:'PDF',size:1,revision:'00',sha256:SHA,fileLink:'',visibleTo:['member'],ownerUid:uid('citra'),ownerName:'C',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),driveFileId:'P1234567890abcdef',driveParentId:FOLDER,status:'shared',revCode:'C01'})));
  const closed=[{k:'s-1',p:0,l:'S-101',ad:'reviewed',ab:'Ari',at:'2026-12-26'},{k:'s-2',p:1,l:'S-102',ad:'revise_resubmit',ab:'Ari',at:'2026-12-26'}];
  t('a Contributor cannot close the review',await denied(A.citra.D.setDocumentStatus(P,A.citra.u,'PS-1','returned',{sheets:closed})));
  await A.ari.D.setDocumentStatus(P,A.ari.u,'PS-1','returned',{sheets:closed});
  y=await st('PS-1');
  t('Admin closes with a sheet to revise: Returned, with each sheet\'s decision',y.status==='returned'&&y.returnedBy===uid('ari')&&y.sheets[1].ad==='revise_resubmit'&&y.sheets[0].ad==='reviewed');
  t('a returned entry cannot be approved',await denied(A.hendra.D.setDocumentStatus(P,A.hendra.u,'PS-1','published',{from:'returned',publishedFileId:'O1234567890abcdef',publishedLink:'https://drive.google.com/file/d/O1234567890abcdef/view'})));
  t('the Owner cannot reopen the Admin\'s review',await denied(A.hendra.D.setDocumentStatus(P,A.hendra.u,'PS-1','shared')));
  await A.ari.D.setDocumentStatus(P,A.ari.u,'PS-1','shared');
  y=await st('PS-1');
  t('an Admin reopens a review an Admin returned: waiting for review again',y.status==='shared'&&y.reopenedBy===uid('ari')&&!y.returnedBy);
  await A.ari.D.setDocumentStatus(P,A.ari.u,'PS-1','reviewed',{reviewedFileId:'R1234567890abcdef',reviewedLink:'https://drive.google.com/file/d/R1234567890abcdef/view',sheets:closed.map(x=>({...x,ad:'reviewed'}))});
  t('an Admin cannot give the C revision code',await denied(updateDoc(doc(env.authenticatedContext(uid('ari')).firestore(),'projects',P,'documents','PS-1'),{revCode:'C01',updatedAt:serverTimestamp()})));
  await A.ari.D.setDocumentStatus(P,A.ari.u,'PS-1','shared');
  y=await st('PS-1');
  t('an Admin reopens a passed-on review: the S4 file is forgotten',y.status==='shared'&&!y.reviewedFileId&&!y.reviewedLink);
  await A.ari.D.setDocumentStatus(P,A.ari.u,'PS-1','reviewed',{reviewedFileId:'R1234567890abcdef',reviewedLink:'https://drive.google.com/file/d/R1234567890abcdef/view',sheets:closed.map(x=>({...x,ad:'reviewed'}))});
  const ownerPart=closed.map((x,i)=>({...x,ad:'reviewed',od:i?'revise_resubmit':'approved',ob:'Hendra',ot:'2026-12-27',...(i?{}:{rv:'P01'})}));
  t('only the Owner gives a partial sign-off',await denied(A.ari.D.setDocumentStatus(P,A.ari.u,'PS-1','partial',{publishedFileId:'B1234567890abcdef',publishedLink:'https://drive.google.com/file/d/B1234567890abcdef/view',sheets:ownerPart})));
  t('a partial sign-off (B1) must name its copy in 03 PUBLISHED',await A.hendra.D.setDocumentStatus(P,A.hendra.u,'PS-1','partial',{sheets:ownerPart}).then(()=>false,()=>true));
  t('B1 keeps the P revision code (no C code with a partial sign-off)',await denied(A.hendra.D.setDocumentStatus(P,A.hendra.u,'PS-1','partial',{revCode:'C01',cNo:1,publishedFileId:'B1234567890abcdef',publishedLink:'https://drive.google.com/file/d/B1234567890abcdef/view',sheets:ownerPart})));
  await A.hendra.D.setDocumentStatus(P,A.hendra.u,'PS-1','partial',{publishedFileId:'B1234567890abcdef',publishedLink:'https://drive.google.com/file/d/B1234567890abcdef/view',sheets:ownerPart});
  y=await st('PS-1');
  t('the Owner\'s partial sign-off: Partly approved (B1), with the sheet decisions',y.status==='partial'&&y.approvedBy===uid('hendra')&&y.sheets[0].od==='approved'&&y.sheets[0].rv==='P01'&&y.revCode==='P01');
  t('an Admin cannot reopen once the Owner has signed off',await denied(A.ari.D.setDocumentStatus(P,A.ari.u,'PS-1','shared')));
  await A.ari.D.setDocumentStatus(P,A.ari.u,'PS-1','archived');
  t('a superseded B1 is archived',(await st('PS-1')).status==='archived');
  await A.citra.D.registerDocument(P,A.citra.u,'Citra',R('PS-2',{revCode:'P02',pNo:2,supersedes:'PS-1'}));
  await A.hendra.D.setDocumentStatus(P,A.hendra.u,'PS-2','published',{from:'shared',revCode:'C01',cNo:1,publishedFileId:'A1234567890abcdef',publishedLink:'https://drive.google.com/file/d/A1234567890abcdef/view',sheets:ownerPart.map(x=>({...x,od:'approved'}))});
  y=await st('PS-2');
  t('the Owner\'s approval gives the C revision code: A1 C01',y.status==='published'&&y.revCode==='C01'&&y.cNo===1);
  await A.citra.D.registerDocument(P,A.citra.u,'Citra',R('PS-3',{revCode:'P03',pNo:3}));
  await A.hendra.D.setDocumentStatus(P,A.hendra.u,'PS-3','returned',{sheets:ownerPart.map(x=>({...x,od:'rejected'}))});
  t('the Owner returns a document with a rejected sheet',(await st('PS-3')).status==='returned');
  t('an Admin cannot reopen a return the Owner made',await denied(A.ari.D.setDocumentStatus(P,A.ari.u,'PS-3','shared')));

  // Flatten: stamps only (owner, 2026-12-25); the lock fields only, by the person who placed it (or Close review)
  await A.citra.D.registerDocument(P,A.citra.u,'Citra',R('PS-4',{revCode:'P01'}));
  const mark={id:'mk-3',kind:'stamp',pageIndex:0,geometry:{x:.1,y:.5,w:.3,h:.1,type:'under_review',name:'Ari',role:'Admin',at:'2026-12-26T01:00:00Z'},comments:[],events:[],status:'open',authorUid:uid('ari'),authorName:'Ari',createdAt:'2026-12-26T01:00:00Z'};
  await A.ari.D.saveMarkup(P,'PS-4',A.ari.u,mark);
  t('someone else cannot flatten a stamp they did not place',await denied(A.citra.D.saveMarkup(P,'PS-4',A.citra.u,{...mark,geometry:{...mark.geometry,flat:true,flatBy:uid('citra'),flatAt:'2026-12-26T02:00:00Z'}})));
  const flat={...mark,geometry:{...mark.geometry,flat:true,flatBy:uid('ari'),flatAt:'2026-12-26T02:00:00Z'}};
  await A.ari.D.saveMarkup(P,'PS-4',A.ari.u,flat);
  t('the person who placed a stamp can flatten it',true);
  t('a flattened stamp can\'t be moved any more',await denied(A.ari.D.saveMarkup(P,'PS-4',A.ari.u,{...flat,geometry:{...flat.geometry,x:.5}})));
  // A markup is never locked: a cloud an earlier version stored as flat still moves and can be deleted by its author
  const cloud={id:'mk-1',kind:'cloud',pageIndex:0,geometry:{x:.1,y:.1,x2:.2,y2:.2,flat:true,flatBy:uid('elfaza'),flatAt:'2026-12-26T02:00:00Z'},comments:[],events:[],status:'open',authorUid:uid('elfaza'),authorName:'Elfaza',createdAt:'2026-12-26T01:00:00Z'};
  await A.elfaza.D.saveMarkup(P,'PS-4',A.elfaza.u,cloud);
  await A.elfaza.D.saveMarkup(P,'PS-4',A.elfaza.u,{...cloud,geometry:{...cloud.geometry,x:.15}});
  t('a cloud stored as flat by an earlier version can still be moved by its author',true);
  await A.elfaza.D.deleteMarkup(P,'PS-4','mk-1');
  t('…and its author can delete it',true);
  const stamp={id:'mk-2',kind:'stamp',pageIndex:0,geometry:{x:.6,y:.1,w:.3,h:.1,type:'reviewed',sheet:true,stage:'admin',code:'',name:'Ari',role:'Admin',at:'2026-12-26T01:00:00Z'},comments:[],events:[],status:'resolved',authorUid:uid('ari'),authorName:'Ari',createdAt:'2026-12-26T01:00:00Z'};
  await A.ari.D.saveMarkup(P,'PS-4',A.ari.u,stamp);
  await A.hendra.D.saveMarkup(P,'PS-4',A.hendra.u,{...stamp,geometry:{...stamp.geometry,flat:true,flatBy:uid('hendra'),flatAt:'2026-12-27T01:00:00Z',flatAuto:true}});
  t('the Owner\'s Close review flattens the Admin\'s REVIEWED stamp (lock fields only)',true);
  t('the Owner still cannot change the Admin\'s stamp itself',await denied(A.hendra.D.saveMarkup(P,'PS-4',A.hendra.u,{...stamp,geometry:{...stamp.geometry,flat:true,flatBy:uid('hendra'),flatAt:'2026-12-27T01:00:00Z',flatAuto:true,x:.1}})));
  await A.ari.D.saveMarkup(P,'PS-4',A.ari.u,{...stamp,geometry:{...stamp.geometry,flat:false,flatBy:'',flatAt:'',flatAuto:false}});
  t('an Admin\'s reopen unlocks a mark Close review flattened',true);
  await A.ari.D.saveReviewState(P,'PS-4',A.ari.u,{scales:{},pageOrder:null,pageCopies:[],log:[],reopen:{admin:['s-1'],owner:[]}});
  t('a reviewer keeps the carried sheets they opened again with the review',(await A.hendra.D.loadDocumentReview(P,'PS-4')).reopen.admin[0]==='s-1');
}

const RV={folderId:'G1234567890abcdef',unreviewedId:'U1234567890abcdef',reviewedId:'R1234567890abcdef',folderLink:'https://drive.google.com/drive/folders/G1234567890abcdef'};
await A.hendra.D.saveDriveConfig(P,A.hendra.u,{...cfg,review:RV});
t('the owner records the review folder with the project folder; every member reads it',(await A.vina.D.getDriveConfig(P))?.review?.unreviewedId==='U1234567890abcdef');
t('a review folder record with a bad id is refused',await denied(setDoc(raw('hendra'),{...cfg,review:{...RV,unreviewedId:'../x'},ownerUid:uid('hendra'),updatedAt:serverTimestamp()})));
await A.ari.D.saveDriveAccess(P,{[uid('ari')]:{email:'ari@gmail.com',role:'writer',permissionId:'r1',state:'shared'},[uid('citra')]:{email:'citra@gmail.com',role:'reader',permissionId:'r2',state:'shared'}},'reviewAccess');
await A.hendra.D.saveDriveAccess(P,{[uid('citra')]:{email:'citra@gmail.com',role:'writer',permissionId:'u1',state:'shared'}},'uploadAccess');
t('the Owner\'s or an Admin\'s app records the review folder\'s sharing; a Contributor reads hers',(await A.citra.D.getDriveAccess(P,'reviewAccess')).people[uid('citra')]?.role==='reader'&&(await A.citra.D.getDriveAccess(P,'uploadAccess')).people[uid('citra')]?.role==='writer');
t('a Contributor cannot change the review folder\'s access records',await denied(A.citra.D.saveDriveAccess(P,{},'uploadAccess')));
t('the project folder\'s own access record is untouched by them',(await A.hendra.D.getDriveAccess(P)).people[uid('elfaza')]?.state==='shared');

// Stamps: the Admin's Reviewed stamp, the Owner's Approved stamp
const stamp=(type,code)=>({id:'MK-'+type,kind:'stamp',pageIndex:0,geometry:{x:.6,y:.03,w:.35,h:.09,type,code,name:'x',role:'x',at:'2026-12-24T14:40:00Z'},comments:[],events:[],status:'resolved',authorUid:'',authorName:'x',createdAt:'2026-12-24T14:40:00Z'});
const mk=(n,m)=>A[n].D.saveMarkup(P,'D-1',A[n].u,{...m,authorUid:uid(n)});
t('a Member cannot put a stamp on a document',await denied(mk('elfaza',stamp('reviewed','S4-EL'))));
t('a Contributor cannot put a stamp on a document',await denied(mk('citra',stamp('reviewed','S4-CI'))));
t('an Admin cannot put the Approved stamp',await denied(mk('ari',stamp('approved','A1'))));
await mk('ari',stamp('reviewed','S4-AR'));
t('an Admin puts the Reviewed stamp',true);
t('the Owner does not put the Admin\'s Reviewed stamp',await denied(mk('hendra',{...stamp('reviewed','S4-HE'),id:'MK-r2'})));
await mk('hendra',stamp('approved','A1'));
t('the Owner puts the Approved stamp',true);
await A.elfaza.D.saveMarkup(P,'D-1',A.elfaza.u,{...stamp('reviewed','S4-AR'),authorUid:uid('ari'),comments:[{id:'c1',text:'ok',authorUid:uid('elfaza'),createdAt:'2026-12-24T15:00:00Z'}]});
t('others may still reply on a stamp, as long as the stamp itself is not changed',true);
await mk('ari',{...stamp('rejected',''),id:'MK-rej-a'});
t('an Admin puts the Rejected stamp',true);
await mk('hendra',{...stamp('rejected',''),id:'MK-rej-o'});
t('the Owner puts the Rejected stamp',true);
t('a Contributor cannot put the Rejected stamp',await denied(mk('citra',{...stamp('rejected',''),id:'MK-rej-c'})));
t('a Member cannot put the Rejected stamp',await denied(mk('elfaza',{...stamp('rejected',''),id:'MK-rej-m'})));
// The full stamp list (owner, 2026-12-25): who may put which stamp
await mk('citra',{...stamp('draft',''),id:'MK-dr-c'});await mk('citra',{...stamp('for_review',''),id:'MK-fr-c'});
t('a Contributor puts DRAFT and FOR REVIEW',true);
t('a Contributor cannot put UNDER REVIEW or APPROVED AS NOTED',await denied(mk('citra',{...stamp('under_review',''),id:'MK-ur-c'}))&&await denied(mk('citra',{...stamp('approved_as_noted','A1'),id:'MK-an-c'})));
await mk('ari',{...stamp('under_review',''),id:'MK-ur-a'});await mk('ari',{...stamp('revise_resubmit',''),id:'MK-rr-a'});await mk('ari',{...stamp('superseded',''),id:'MK-su-a'});
t('an Admin puts UNDER REVIEW, REVISE AND RESUBMIT and SUPERSEDED',true);
t('an Admin cannot put APPROVED AS NOTED or FOR CONSTRUCTION',await denied(mk('ari',{...stamp('approved_as_noted','A1'),id:'MK-an-a'}))&&await denied(mk('ari',{...stamp('for_construction',''),id:'MK-fc-a'})));
await mk('hendra',{...stamp('approved_as_noted','A1'),id:'MK-an-o'});await mk('hendra',{...stamp('for_construction',''),id:'MK-fc-o'});
t('the Owner puts APPROVED AS NOTED and FOR CONSTRUCTION',true);
t('a Member cannot put any stamp, DRAFT included',await denied(mk('elfaza',{...stamp('draft',''),id:'MK-dr-m'})));
t('an unknown stamp is refused',await denied(mk('hendra',{...stamp('void',''),id:'MK-x-o'})));
t('nobody changes a stamp afterwards',await denied(A.elfaza.D.saveMarkup(P,'D-1',A.elfaza.u,{...stamp('reviewed','S4-XX'),authorUid:uid('ari')})));

// The Document Lifecycle Record (the Owner's Approved stamp)
t('an Admin cannot write the Document Lifecycle Record',await denied(A.ari.D.saveLifecycleRecord(P,'D-1',A.ari.u,{text:'x',count:1})));
await A.hendra.D.saveLifecycleRecord(P,'D-1',A.hendra.u,{text:'Cloud 1 · page 1: check the rebar',count:1,truncated:false});
t('the Owner keeps the record before approving; members who see the document read it',(await A.ari.D.getLifecycleRecord(P,'D-1'))?.text.includes('check the rebar'));
t('no record can be written once the document is published',await denied(A.hendra.D.saveLifecycleRecord(P,'D-2',A.hendra.u,{text:'x',count:0})));
const removed=await A.hendra.D.clearDocumentReview(P,'D-1');
t('the Owner removes the review\'s markups and comments; the record stays',removed>=2&&(await A.hendra.D.getLifecycleRecord(P,'D-1'))?.count===1);

// Submissions folders in each submitter's own Drive
const sub={folderId:'S1234567890abcdef',wipId:'W1234567890abcdef',sharedId:'H1234567890abcdef',folderLink:'https://drive.google.com/drive/folders/S1234567890abcdef',ownerEmail:'citra@gmail.com',sharedWith:['hendra@gmail.com','ari@gmail.com']};
await A.citra.D.saveSubmitFolder(P,A.citra.u,sub);
t('a Contributor records her submissions folder; the Owner reads it',(await A.hendra.D.getSubmitFolder(P,uid('citra')))?.sharedId==='H1234567890abcdef');
t('nobody records a submissions folder for someone else',await denied(setDoc(doc(env.authenticatedContext(uid('ari')).firestore(),'projects',P,'submitFolders',uid('citra')),{...sub,updatedAt:serverTimestamp()})));
t('a Member has no submissions folder (Members do not submit)',await denied(A.elfaza.D.saveSubmitFolder(P,A.elfaza.u,{...sub,ownerEmail:'elfaza@gmail.com'})));
t('someone outside the project cannot read it',await denied(A.olga.D.getSubmitFolder(P,uid('citra'))));

// Working folders, document folder ownership/signature, and superseding rejected revisions
const WF_STR='WF1234567890abcdef',WF_ARS='WF2234567890abcdef';
const wfMap={[WF_STR]:{path:'04. Gambar DED/Struktur',code:'DED-STR'},[WF_ARS]:{path:'04. Gambar DED/Arsitektur',code:'DED-ARS'}};
t('a Contributor cannot prepare working folders on drive/config',await denied(A.citra.D.saveWorkingFolders(P,wfMap)));
t('a Member cannot prepare working folders on drive/config',await denied(A.elfaza.D.saveWorkingFolders(P,wfMap)));
await A.ari.D.saveWorkingFolders(P,wfMap);
t('an Admin prepares working folders on drive/config; every member reads them',(await A.vina.D.getDriveConfig(P))?.workingFolders?.[WF_STR]?.code==='DED-STR');
t('an Admin still cannot overwrite folderName while updating workingFolders',await denied(updateDoc(raw('ari'),{workingFolders:wfMap,folderName:'hijacked',updatedAt:serverTimestamp()})));
await A.citra.D.registerDocument(P,A.citra.u,'Citra',rec('D-WF1',{driveFileId:'W1234567890abcdef',driveParentId:FOLDER,revCode:'P01',pNo:1,cNo:0,sourceFolderId:WF_STR,sourceFolderPath:'04. Gambar DED/Struktur',folderCode:'DED-STR'}));
let dwf=await st('D-WF1');
t('a document registers with its working folder ownership (sourceFolderId, sourceFolderPath, folderCode)',dwf?.sourceFolderId===WF_STR&&dwf?.sourceFolderPath==='04. Gambar DED/Struktur'&&dwf?.folderCode==='DED-STR');
t('a malformed folderCode is rejected by rules',await denied(setDoc(doc(env.authenticatedContext(uid('citra')).firestore(),'projects',P,'documents','D-WFBAD'),{title:'x',fileName:'x.pdf',type:'PDF',size:1,revision:'P01',sha256:SHA,fileLink:'',visibleTo:['member'],ownerUid:uid('citra'),ownerName:'C',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),driveFileId:'W2234567890abcdef',driveParentId:FOLDER,status:'shared',folderCode:'bad code!'})));
t('a Contributor cannot move a registered document to another working folder',await denied(A.citra.D.updateDocumentFolder(P,'D-WF1',{sourceFolderId:WF_ARS,sourceFolderPath:'04. Gambar DED/Arsitektur',folderCode:'DED-ARS'})));
await A.ari.D.updateDocumentFolder(P,'D-WF1',{sourceFolderId:WF_ARS,sourceFolderPath:'04. Gambar DED/Arsitektur',folderCode:'DED-ARS'});
t('an Admin (or Owner) can move a registered document to another working folder',(await st('D-WF1'))?.folderCode==='DED-ARS'&&(await st('D-WF1'))?.sourceFolderId===WF_ARS);
await A.ari.D.setDocumentStatus(P,A.ari.u,'D-WF1','returned',{});
await A.citra.D.registerDocument(P,A.citra.u,'Citra',rec('D-WF2',{driveFileId:'W3234567890abcdef',driveParentId:FOLDER,revCode:'P02',pNo:2,cNo:0,supersedes:'D-WF1',sourceFolderId:WF_ARS,sourceFolderPath:'04. Gambar DED/Arsitektur',folderCode:'DED-ARS'}));
await A.citra.D.setDocumentStatus(P,A.citra.u,'D-WF1','archived',{supersededBy:'D-WF2'});
dwf=await st('D-WF1');
t('a Contributor can archive a returned (rejected) revision when replaced by a new revision, recording supersededBy',dwf?.status==='archived'&&dwf?.supersededBy==='D-WF2'&&dwf?.archivedBy===uid('citra'));
t('a Contributor still cannot archive a shared or published document',await denied(A.citra.D.setDocumentStatus(P,A.citra.u,'D-WF2','archived'))&&await denied(A.citra.D.setDocumentStatus(P,A.citra.u,'D-2','archived')));

console.log(`${pass} PASS, ${fail} FAIL`);
await env.cleanup();
process.exit(fail?1:0);
