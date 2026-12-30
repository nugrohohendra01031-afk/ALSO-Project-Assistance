// Notifications on the Firestore + Auth emulators with the real rules, through the app's own data code:
// posting in a project puts an item in every other member's inbox (one per channel, one per @mention,
// one per shared document), only the inbox owner reads it or marks it read, and outsiders can't write into it.
// Run: firebase emulators:exec --only firestore,auth "node tests/inbox.test.mjs"
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync, mkdirSync, writeFileSync } from 'fs';
import { openRules } from './rules-for-tests.mjs';
import { doc, setDoc, getDoc, getDocs, collection, serverTimestamp, updateDoc } from 'firebase/firestore';
const dir=new URL('./.e2e-tmp/',import.meta.url); mkdirSync(dir,{recursive:true});
const people=['hendra','elfaza','vina','olga'];
for(const n of people){
  writeFileSync(new URL(`ib-stub-${n}.mjs`,dir),`import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
export const app=initializeApp({apiKey:'demo',projectId:'demo-also',authDomain:'x'},'ib-${n}');
export const auth=getAuth(app); connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
export const useEmulator=true; export const displayName=u=>u.displayName||u.email; export const freshIdToken=async()=>'t';
export async function signUp(email,name){const c=await createUserWithEmailAndPassword(auth,email,'secret123');await updateProfile(c.user,{displayName:name});return c.user}`);
  writeFileSync(new URL(`ib-data-${n}.mjs`,dir),readFileSync(new URL('../assets/js/also-data.js',import.meta.url),'utf8')
    .replace(/"\.\/also-firebase\.js(\?v=[0-9a-f]+)?"/,`"./ib-stub-${n}.mjs"`).replace('"https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"','"firebase/firestore"'));
}
const store=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.sessionStorage=store();globalThis.localStorage={...store(),getItem:k=>k==='also.remember'?'0':null};
let pass=0,fail=0;const t=(n,c,extra='')=>{if(c){pass++;console.log('PASS',n,extra)}else{fail++;console.log('FAIL',n,extra)}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,ms=8000)=>{const s=Date.now();while(Date.now()-s<ms){try{if(f())return true}catch(e){}await sleep(80)}return false};
const denied=async p=>{try{await p;return false}catch(e){return /permission/i.test(e.code||e.message)}};
const env=await initializeTestEnvironment({projectId:'demo-also',firestore:{host:'127.0.0.1',port:8085,rules:openRules()}});
await env.clearFirestore();
const A={},names={hendra:'Hendra Nugroho',elfaza:'Elfaza Athika',vina:'Vina',olga:'Olga'};
for(const n of people){const S=await import(new URL(`ib-stub-${n}.mjs`,dir)),D=await import(new URL(`ib-data-${n}.mjs`,dir));A[n]={D,u:await S.signUp(`${n}@x.test`,names[n])}}
const uid=n=>A[n].u.uid,P='projB';
const project={id:P,name:'Project Beta',ownerUid:uid('hendra'),createdBy:uid('hendra'),
  roles:{[uid('hendra')]:'owner',[uid('elfaza')]:'admin',[uid('vina')]:'viewer'},
  memberUids:[uid('hendra'),uid('elfaza'),uid('vina')],memberInfo:{[uid('hendra')]:{name:'Hendra Nugroho'},[uid('elfaza')]:{name:'Elfaza Athika'},[uid('vina')]:{name:'Vina'}}};
await env.withSecurityRulesDisabled(async ctx=>{const {id,...data}=project;await setDoc(doc(ctx.firestore(),'projects',P),data)});
const inboxOf=async n=>{let out=[];await env.withSecurityRulesDisabled(async ctx=>{out=(await getDocs(collection(ctx.firestore(),'inbox',uid(n),'items'))).docs.map(d=>({id:d.id,...d.data()}))});return out};

// Elfaza's bell listens to her own inbox only
let live=[];const stop=A.elfaza.D.watchInbox(A.elfaza.u,items=>{live=items},e=>console.log('watch error',e.code));
// Closed-app notifications: after each inbox write the app hands the written items to inboxWriteHooks (assets/js/also-push.js).
const hooked={hendra:[],vina:[]};for(const n of ['hendra','vina'])A[n].D.inboxWriteHooks.push((u,refs)=>{hooked[n].push(...refs.map(r=>({...r,by:u.uid})))});

// 1. A plain chat message
await A.hendra.D.sendChatMessage(P,'general',A.hendra.u,'Hendra Nugroho','Rapat koordinasi jam 9 besok');
let r=await A.hendra.D.notifyProjectPost(project,A.hendra.u,'Hendra Nugroho',{channel:'general',text:'Rapat koordinasi jam 9 besok'});
t('posting notifies every other member, not the sender',r.sent===2);
t("Elfaza's bell receives it live, unread",await until(()=>live.length===1&&live[0].read===false&&live[0].kind==='chat'&&live[0].projectName==='Project Beta'&&live[0].fromName==='Hendra Nugroho'),JSON.stringify(live[0]||{}).slice(0,160));
t('the viewer gets it too (viewers read the chat)',(await inboxOf('vina')).length===1);
t("the sender's own inbox stays empty",(await inboxOf('hendra')).length===0);
// 2. A second message in the same channel replaces the item (the inbox never grows per message)
await A.elfaza.D.markInboxRead(A.elfaza.u,[live[0].id]);
await until(()=>live[0]&&live[0].read===true);
await A.hendra.D.notifyProjectPost(project,A.hendra.u,'Hendra Nugroho',{channel:'general',text:'Lokasi: ruang rapat lantai 2'});
t('a newer message in the same channel updates the same item and makes it unread again',await until(()=>live.length===1&&live[0].read===false&&/lantai 2/.test(live[0].text)));
// 3. A mention gets its own item, with the document link
const link='https://also-project-assistance.web.app/project-workspace-prototype.html?project='+P+'&review=D-1&markup=MK-1';
await A.hendra.D.notifyProjectPost(project,A.hendra.u,'Hendra Nugroho',{channel:'general',text:'@Elfaza Athika Tolong cek td laporan struktur',link});
t('an @mention arrives as its own item with the link to the markup',await until(()=>live.some(x=>x.kind==='mention'&&x.link===link)));
t('the person not mentioned gets only the channel item',(await inboxOf('vina')).every(x=>x.kind==='chat'));
// 4. A document update goes only to those whose role can see the document
await A.hendra.D.notifyDocumentUpdate(project,A.hendra.u,'Hendra Nugroho',{docId:'D-1',visibleTo:['member'],ownerUid:uid('hendra'),text:'Registered DRAFT DED STR',link:link.replace(/&markup=.*/,'')});
t('a document update reaches the admin',await until(()=>live.some(x=>x.kind==='update'&&x.id===P+'_doc_D-1')));
t('a viewer who cannot see that document gets no update for it',!(await inboxOf('vina')).some(x=>x.kind==='update'));

// 5. Rules
const f=n=>env.authenticatedContext(uid(n)).firestore();
const item=(extra={})=>({kind:'chat',projectId:P,projectName:'Project Beta',channel:'general',fromUid:uid('hendra'),fromName:'Hendra',text:'x',link:'',read:false,at:serverTimestamp(),...extra});
t("a member cannot read someone else's inbox",await denied(getDoc(doc(f('hendra'),'inbox',uid('elfaza'),'items',P+'_general'))));
t('someone outside the project cannot write into a member\'s inbox',await denied(setDoc(doc(f('olga'),'inbox',uid('elfaza'),'items',P+'_general'),item({fromUid:uid('olga')}))));
t('a viewer cannot send notifications (viewers cannot post)',await denied(setDoc(doc(f('vina'),'inbox',uid('elfaza'),'items',P+'_general'),item({fromUid:uid('vina')}))));
t('nobody can write an item in someone else\'s name',await denied(setDoc(doc(f('hendra'),'inbox',uid('elfaza'),'items',P+'_general'),item({fromUid:uid('vina')}))));
t('a channel item must use its channel id',await denied(setDoc(doc(f('hendra'),'inbox',uid('elfaza'),'items','random-id'),item())));
t('an item cannot point to a non-https link',await denied(setDoc(doc(f('hendra'),'inbox',uid('elfaza'),'items',P+'_general'),item({link:'javascript:alert(1)'}))));
t('an item cannot arrive already marked read',await denied(setDoc(doc(f('hendra'),'inbox',uid('elfaza'),'items',P+'_general'),item({read:true}))));
t('the inbox owner may only change the read mark',await denied(updateDoc(doc(f('elfaza'),'inbox',uid('elfaza'),'items',P+'_general'),{text:'changed'})));
t('a sender cannot mark someone else\'s item read',await denied(updateDoc(doc(f('hendra'),'inbox',uid('elfaza'),'items',P+'_general'),{read:true})));
// 6. Access requests for the owner's Drive folder or a file go only to the project owner
r=await A.vina.D.requestDriveAccess(project,A.vina.u,'Vina',{text:'Vina (Viewer) asks for view access (Viewer) to the project folder. Grant it in Google Drive.',link:'https://also-project-assistance.web.app/project-workspace-prototype.html?project='+P});
t('a viewer can ask the project owner for Drive access',r===true&&(await inboxOf('hendra')).some(x=>x.kind==='request'&&x.fromName==='Vina'&&/view access \(Viewer\)/.test(x.text)));
t('an access request cannot be sent to anyone but the project owner',await denied(setDoc(doc(f('vina'),'inbox',uid('elfaza'),'items','req-1'),item({kind:'request',channel:'documents',fromUid:uid('vina')}))));
t('an access request must be about documents',await denied(setDoc(doc(f('vina'),'inbox',uid('hendra'),'items','req-2'),item({kind:'request',channel:'general',fromUid:uid('vina')}))));
t('an Admin can notify the Owner that a new member Drive permission is pending',await (async()=>{try{await setDoc(doc(f('elfaza'),'inbox',uid('hendra'),'items',P+'_drive_access_'+uid('vina')),item({kind:'request',channel:'members',fromUid:uid('elfaza'),fromName:'Elfaza',text:'Vina joined. Drive access pending.'}));return true}catch(e){return false}})());
t('someone outside the project cannot send an access request',await denied(setDoc(doc(f('olga'),'inbox',uid('hendra'),'items','req-3'),item({kind:'request',channel:'documents',fromUid:uid('olga')}))));
t('the owner asking himself sends nothing',(await A.hendra.D.requestDriveAccess(project,A.hendra.u,'Hendra',{text:'x'}))===false);

// 7. Every item written was handed to the notification sender, with ids of the real items
const itemOf=async r=>{let x=null;await env.withSecurityRulesDisabled(async ctx=>{const d=await getDoc(doc(ctx.firestore(),'inbox',r.uid,'items',r.itemId));x=d.exists()?d.data():null});return x};
t('chat, @mention and document posts handed all 7 written items to the hook',hooked.hendra.length===7,`(${hooked.hendra.length})`);
const got=await Promise.all(hooked.hendra.map(itemOf));
t('each handed id points to a real item written by the sender',got.every(x=>x&&x.fromUid===uid('hendra'))&&hooked.hendra.every(r=>r.by===uid('hendra')&&r.uid!==uid('hendra')));
t('the @mention is handed with its own item id',got.some((x,i)=>x.kind==='mention'&&hooked.hendra[i].uid===uid('elfaza')&&hooked.hendra[i].itemId!==P+'_general'));
t('an access request is handed to the hook for the owner only',hooked.vina.length===1&&hooked.vina[0].uid===uid('hendra')&&(await itemOf(hooked.vina[0]))?.kind==='request');
await A.elfaza.D.markInboxRead(A.elfaza.u,live.filter(x=>!x.read).map(x=>x.id));
t('Mark all as read clears her bell',await until(()=>live.length>0&&live.every(x=>x.read===true)));

// 8. High-priority document status fields (docId, docStage, actionRequired, guidance, priority), Clear & auto-clear
await A.hendra.D.notifyDocumentUpdate(project,A.hendra.u,'Hendra Nugroho',{
  docId:'D-2',ownerUid:uid('elfaza'),link:link.replace(/&markup=.*/,''),
  perRecipient:(toUid,role)=>role==='admin'
    ?{docStage:'returned',actionRequired:true,priority:'high',text:'Returned for revision: Plan A (P01).',guidance:'Open the document, inspect markups, then click New revision.'}
    :null
});
t('structured high-priority doc status writes docStage, actionRequired, guidance, priority',await until(()=>live.some(x=>x.id===P+'_doc_D-2'&&x.docStage==='returned'&&x.actionRequired===true&&x.priority==='high'&&/New revision/.test(x.guidance||''))));
t('rules reject invalid docStage on update',await denied(setDoc(doc(f('hendra'),'inbox',uid('elfaza'),'items',P+'_doc_D-bad1'),item({kind:'update',channel:'documents',docStage:'made_up'}))));
t('rules reject docStage on a chat item',await denied(setDoc(doc(f('hendra'),'inbox',uid('elfaza'),'items',P+'_general'),item({kind:'chat',docStage:'submitted'}))));
t('rules reject oversized guidance (>300 chars)',await denied(setDoc(doc(f('hendra'),'inbox',uid('elfaza'),'items',P+'_doc_D-bad2'),item({kind:'update',channel:'documents',guidance:'x'.repeat(301)}))));
await A.elfaza.D.deleteInboxItems(A.elfaza.u,[P+'_general']);
t('inbox owner can clear (delete) their own ordinary notification',await until(()=>!live.some(x=>x.id===P+'_general')));
await A.elfaza.D.clearOwnDocInbox(A.elfaza.u,P,'D-2');
t('clearOwnDocInbox deletes own sticky document item once passed on',await until(()=>!live.some(x=>x.id===P+'_doc_D-2')));
stop();

console.log(`${pass} PASS, ${fail} FAIL`);
await env.cleanup();
process.exit(fail?1:0);
