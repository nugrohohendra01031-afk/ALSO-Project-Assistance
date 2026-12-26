// The real workspace page (project-workspace-prototype.html) in jsdom, with the app's data code
// (assets/js/also-data.js) on the Auth + Firestore emulators. Checks the chat, unread counters,
// "Show older", lazy reports, and that each step stays within its database-read budget
// (counted by tests/counting-firestore.mjs the way Firestore bills reads).
import { JSDOM, VirtualConsole } from 'jsdom';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync, mkdirSync, writeFileSync } from 'fs';
import { openRules } from './rules-for-tests.mjs';
import { doc, setDoc, getDoc, Timestamp, collection, serverTimestamp } from 'firebase/firestore';
const dir=new URL('./.e2e-tmp/',import.meta.url); mkdirSync(dir,{recursive:true});
writeFileSync(new URL('wstub.mjs',dir),`import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
export const app=initializeApp({apiKey:'demo',projectId:'demo-also',authDomain:'x'},'hendra');
export const auth=getAuth(app); connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
export const useEmulator=true; export const displayName=u=>u.displayName||u.email; export const freshIdToken=async()=>'t';
export async function signUp(email,name){const c=await createUserWithEmailAndPassword(auth,email,'secret123');await updateProfile(c.user,{displayName:name});return c.user}`);
writeFileSync(new URL('wdata.mjs',dir),readFileSync(new URL('../assets/js/also-data.js',import.meta.url),'utf8')
  .replace(/"\.\/also-firebase\.js(\?v=[0-9a-f]+)?"/,'"./wstub.mjs"').replace('"https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"','"../counting-firestore.mjs"'));
const store=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.sessionStorage=store();globalThis.localStorage=store();
globalThis.document={visibilityState:'visible',addEventListener(){},getElementById:()=>null,createElement:()=>({}),head:{appendChild(){}}};
globalThis.addEventListener=()=>{};
const S=await import(new URL('wstub.mjs',dir)), D=await import(new URL('wdata.mjs',dir)), C=await import('./counting-firestore.mjs');
let pass=0,fail=0;const t=(n,c,extra='')=>{if(c){pass++;console.log('PASS',n,extra)}else{fail++;console.log('FAIL',n,extra)}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,ms=8000)=>{const s=Date.now();while(Date.now()-s<ms){try{if(f())return true}catch(e){}await sleep(100)}return false};
const env=await initializeTestEnvironment({projectId:'demo-also',firestore:{host:'127.0.0.1',port:8085,rules:openRules()}});
const u=await S.signUp('hendra@x.com','Hendra'),H=u.uid,team=['uA','uB'],names={uA:'Andi',uB:'Budi'};
const now=Date.now(),T0=now-5*60000,CH=['general','announcements','updates','questions','ideas'];
const admin=fn=>env.withSecurityRulesDisabled(async ctx=>fn(ctx.firestore()));
await admin(async db=>{
  const roles={[H]:'owner',uA:'member',uB:'member'},info={[H]:{name:'Hendra'},uA:{name:'Andi'},uB:{name:'Budi'}};
  await setDoc(doc(db,'projects/P1'),{name:'Rusun',description:'d',ownerUid:H,createdBy:H,roles,memberUids:[H,...team],memberInfo:info,createdAt:Timestamp.fromMillis(now-9e8)});
  for(const ch of ['general','questions'])for(let i=0;i<70;i++)await setDoc(doc(collection(db,`projects/P1/channels/${ch}/messages`)),{text:`${ch} ${i}`,uid:team[i%2],name:names[team[i%2]],createdAt:Timestamp.fromMillis(T0-(70-i)*60000)});
  for(let i=0;i<12;i++)await setDoc(doc(collection(db,'projects/P1/reports')),{type:'Daily',title:'Daily '+i,reportDate:'2026-12-01',authorUid:H,authorName:'Hendra',activities:'x',createdAt:Timestamp.fromMillis(now-i*864e5)});
});
const html=readFileSync(new URL('../project-workspace-prototype.html',import.meta.url),'utf8');
const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))console.log('PAGE ERROR',e.message)});vc.on('error',(...a)=>console.log('page console.error',...a.map(String)));
const dom=new JSDOM(html,{url:'https://also.test/project-workspace-prototype.html?project=P1#connect',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};globalThis.document=w.document;
w.localStorage.setItem(`also.chatRead.${H}.P1`,JSON.stringify(Object.fromEntries(CH.map(c=>[c,T0]))));
w.__F={requireUser:async()=>u,showSignedInUser:()=>{}};w.__D=D;w.__I=await import('../assets/js/also-inbox.js');w.__G=await import('../assets/js/also-drive.js');w.__P=await import('../assets/js/also-drive-project.js');w.__B=await import('../assets/js/also-badge.js');w.__L=await import('../assets/js/also-lifecycle-pdf.js');w.__S=await import('../assets/js/also-sheet-status.js');w.__FT=await import('../assets/js/also-folder-templates.js');
// Closed-app notifications (also-push.js) are not set up in this test: the page must work as before.
w.__Push={pushSupported:()=>false,pushPanelState:()=>'',pushOnHere:()=>false,refreshPush:async()=>false,enablePush:async()=>'unsupported',disablePush:async()=>{},testPush:async()=>({ok:false}),testResultText:()=>''};
w.__UP={avatarSpanHTML:p=>`<span class="avatar">${String((p&&p.name)||'?').slice(0,2).toUpperCase()}</span>`,mountUserProfileMenu:()=>({setProfile(){},setRoleLabel(){},openSettings(){},openMemberCard(){}})};
w.__OV={createProjectOverview:()=>({render:()=>'<div></div>',stop(){}})};
const mod=[...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('also-data.js'));
const code='(async()=>{'+mod.replace(/import \{ requireUser, showSignedInUser \} from "[^"]+";/,'const {requireUser,showSignedInUser}=window.__F;').replace(/import \* as D from "[^"]+";/,'const D=window.__D;').replace(/import \* as I from "[^"]+";/,'const I=window.__I;').replace(/import \* as B from "[^"]+";/,'const B=window.__B;').replace(/import \* as P from "[^"]+";/,'const P=window.__Push;').replace(/import \* as G from "[^"]+";/,'const G=window.__G;').replace(/import \{ createProjectDrive, projectDriveErrorText, initialsOf \} from "[^"]+";/,'const {createProjectDrive,projectDriveErrorText,initialsOf}=window.__P;').replace(/import \* as LifecyclePdf from "[^"]+";/,'const LifecyclePdf=window.__L;').replace(/import \* as SheetStatus from "[^"]+";/,'const SheetStatus=window.__S;').replace(/import \* as FolderTemplates from "[^"]+";/,'const FolderTemplates=window.__FT;').replace(/import \* as UP from "[^"]+";/,'const UP=window.__UP;').replace(/import \* as OV from "[^"]+";/,'const OV=window.__OV;')+'\n})().catch(e=>console.log("MODULE ERROR",e&&e.stack||e));';
C.resetUsage();
w.eval(code);
const $=s=>w.document.querySelector(s),msgs=()=>[...w.document.querySelectorAll('#messages .bubble')].map(b=>b.textContent);
t('chat opens on #general with the newest 30 messages', await until(()=>msgs().length===30&&msgs()[29]==='general 69'), `(${msgs().length})`);
await sleep(1500);
t('opening the project reads under 50 documents', C.usage.reads<50, `(reads ${C.usage.reads})`);
const pill=c=>$(`.channels [data-channel="${c}"] .pill`);
t('#questions (not opened) shows no unread', pill('questions')?.hidden===true);
C.resetUsage();
// Budi's app writes the messages and, as the app does after posting, one item in Hendra's inbox for #questions.
await admin(async db=>{for(let i=0;i<2;i++){await setDoc(doc(collection(db,'projects/P1/channels/questions/messages')),{text:'new q '+i,uid:'uB',name:'Budi',createdAt:serverTimestamp()});
  await setDoc(doc(db,'inbox',H,'items','P1_questions'),{kind:'chat',projectId:'P1',projectName:'Rusun',channel:'questions',fromUid:'uB',fromName:'Budi',text:'new q '+i,link:'',read:false,at:serverTimestamp()})}});
t('2 new messages in #questions: its counter shows 2', await until(()=>pill('questions')&&!pill('questions').hidden&&pill('questions').textContent==='2'));
t('the bell shows the #questions update from the inbox (one item per channel)', await until(()=>$('#notificationBellCount')?.textContent==='1'));
await sleep(800);
t('those 2 messages and their inbox item cost about 4 reads', C.usage.reads<=5, `(reads ${C.usage.reads})`);
C.resetUsage();
w.setChatChannel('questions');
t('#questions opens with its newest 30, including the new ones', await until(()=>msgs().length===30&&msgs()[29]==='new q 1'));
t('#questions counter clears once opened', await until(()=>pill('questions')?.hidden===true));
const inboxItem=async(who,id)=>{let v=null;await admin(async db=>{const x=await getDoc(doc(db,'inbox',who,'items',id));v=x.exists()?x.data():null});return v};
t('opening #questions marks its bell item read', await until(()=>$('#notificationBellCount')?.textContent==='0'||$('#notificationBellCount')?.style.display==='none')&&(await inboxItem(H,'P1_questions'))?.read===true);
await sleep(800);const openCost=C.usage.reads;
C.resetUsage();w.setChatChannel('general');
t('back on #general, same 30 messages', await until(()=>msgs().length===30&&msgs()[29]==='general 69'));
await sleep(800);
t('going back to an opened channel reads nothing new', C.usage.reads===0, `(opening #questions ${openCost}, back ${C.usage.reads})`);
C.resetUsage();
const olderBtn=()=>$('.chat-older button');
t('"Show older messages" offered', !!olderBtn());
w.alsoChat.older();
t('Show older adds the previous 30 (60 shown)', await until(()=>msgs().length===60&&msgs()[0]==='general 10'&&msgs()[59]==='general 69'), `(${msgs().length} first ${msgs()[0]})`);
await sleep(500);
t('Show older reads only 30', C.usage.reads===30, `(reads ${C.usage.reads})`);
t('no message shown twice', new Set(msgs()).size===msgs().length);
w.alsoChat.older();
t('second Show older reaches the first message, button goes away', await until(()=>msgs().length===70&&msgs()[0]==='general 0'&&!olderBtn()), `(${msgs().length})`);
await admin(async db=>setDoc(doc(collection(db,'projects/P1/channels/general/messages')),{text:'live after older',uid:'uA',name:'Andi',createdAt:serverTimestamp()}));
t('a new message after loading older: 71 shown, no gap', await until(()=>msgs().length===71&&msgs()[70]==='live after older'&&msgs()[0]==='general 0'&&new Set(msgs()).size===71), `(${msgs().length})`);
{const ci=$('#chatInput');ci.value='my own message';await w.alsoChat.send()}   // the page's own Send
t('your own message appears live', await until(()=>msgs()[msgs().length-1]==='my own message'));
const replyTarget=[...w.document.querySelectorAll('#messages [data-chat-message]')].find(el=>el.textContent.includes('general 69'));
const replyTargetId=replyTarget?.getAttribute('data-chat-message');
w.alsoChat.startReply(replyTargetId);
const replyPreview=$('#chatReplySlot')?.textContent||'';
t('Reply action opens a quoted preview above the composer', !!replyTargetId&&replyPreview.includes('general 69'), `(${replyPreview})`);
$('#chatInput').value='Replying to Andi about the drawing.';
await w.alsoChat.send();
t('a reply is stored and displayed with its original message quote', await until(()=>{const last=[...w.document.querySelectorAll('#messages .msg')].pop();return !!last?.querySelector('.chat-reply-quote')&&last.querySelector('.chat-reply-quote').textContent.includes('general 69')&&last.textContent.includes('Replying to Andi about the drawing.')}));
const quote=[...w.document.querySelectorAll('#messages .chat-reply-quote')].pop();
if(quote)await w.alsoChat.jumpToMessage(replyTargetId);
t('tapping a reply quote locates and highlights the original message', !!w.document.querySelector('[data-chat-message="'+replyTargetId+'"].chat-msg-highlight'));
const mentionOptions=w.alsoChat.mentionOptions();
t('@all is offered alongside actual project-member mentions',mentionOptions.some(x=>x.value==='all'&&x.label.includes('all project members'))&&mentionOptions.some(x=>x.value==='Andi')&&mentionOptions.some(x=>x.value==='Budi'));
$('#chatInput').value='@all Please review the revised structural drawing.';
await w.alsoChat.send();
t('@all message is posted to the project chat', await until(()=>msgs().some(x=>x.includes('@all Please review the revised structural drawing.'))));
await sleep(1200);
const allInbox=async uid=>{let rows=[];await admin(async db=>{const {getDocs}=await import('firebase/firestore');rows=(await getDocs(collection(db,'inbox',uid,'items'))).docs.map(d=>d.data())});return rows};
const allA=await allInbox('uA'),allB=await allInbox('uB');
t('@all creates a mention notification for every other project member',allA.some(x=>x.kind==='mention'&&x.text.includes('@all'))&&allB.some(x=>x.kind==='mention'&&x.text.includes('@all')));

let aItem=null;await sleep(1500);aItem=await inboxItem('uA','P1_general');
t("posting puts an unread item in the other members' inboxes through the real rules", !!aItem&&aItem.read===false&&aItem.fromUid===H&&aItem.text==='Replying to Andi about the drawing.'&&aItem.kind==='chat', JSON.stringify(aItem||{}).slice(0,120));
w.confirm=()=>true;
// delete the oldest message (it came from "Show older")
const firstDel=w.document.querySelector('#messages .msg .chat-del');
await w.alsoChat.remove(firstDel.getAttribute('onclick').match(/remove\('([^']+)'\)/)[1]);
t('deleting a message from the older part removes it', await until(()=>!msgs().includes('general 0')));
// Three top-level menus: Chat, Workspace and Overview. Documents is a Workspace feature.
const pagesOf=sel=>[...w.document.querySelectorAll(sel+' button[data-page]')].map(b=>b.dataset.page).join(',');
const activeTab=()=>[...w.document.querySelectorAll('#tabs button.active')].map(b=>b.dataset.page).join(',');
t('side panel shows Chat, Workspace and Overview', pagesOf('#nav')==='connect,workspace,overview', `(${pagesOf('#nav')})`);
t('tab row shows Chat, Workspace and Overview', pagesOf('#tabs')==='connect,workspace,overview', `(${pagesOf('#tabs')})`);
C.resetUsage();
w.go('workspace');
t('Workspace opens its default Folders page', w.current==='folders'&&!!w.document.querySelector('#view .ws-switch')&&!!w.document.querySelector('#view .ws-feature[data-page="folders"].active'));
const docsNav=()=>w.document.querySelector('#view .ws-feature[data-page="documents"]');
docsNav()?.click();
t('Documents opens from the Workspace feature switch', w.current==='documents'&&!!w.document.querySelector('#view .ws-switch'));
t('Documents feature is highlighted inside Workspace', !!w.document.querySelector('#view .ws-feature.active[data-page="documents"]')&&activeTab()==='workspace');
w.go('overview');w.go('workspace');docsNav()?.click();
t('Documents can be reopened through Workspace', w.current==='documents'&&!!w.document.querySelector('#view .ws-feature.active[data-page="documents"]'));
w.go('members');
t('Members opens from Chat, with a way back', activeTab()==='connect'&&!!w.document.querySelector('#view .ws-back button[data-page="connect"]'));
w.go('connect');
t('back to chat still works', await until(()=>msgs().includes('my own message')));
// A document markup comment that @mentions a member is posted to #general by the review workspace.
const reviewPost='@Andi you were mentioned in a document markup.\nDocument: S-101 (S-101.pdf)\nRevision: A · Page 1 · Pin 1 · Open\nRegistered by: Hendra\nComment by Hendra:\n"Check lap length @Andi"\nOpen the markup: https://also.test/project-workspace-prototype.html?project=P1&review=D-1&markup=MK-1';
await w.alsoChat.postReviewMention(reviewPost);
t('a markup @mention is posted to #general through the real chat rules', await until(()=>msgs()[msgs().length-1]===reviewPost));
t('…with @Andi highlighted as a mention and the link clickable', await until(()=>{const b=[...w.document.querySelectorAll('#messages .bubble')].pop();return !!b&&!!b.querySelector('.mention')&&/@Andi/.test(b.querySelector('.mention').textContent)&&!!b.querySelector('a[href*="review=D-1"]')}));
let mention=null;await sleep(1200);await admin(async db=>{const {getDocs}=await import('firebase/firestore');mention=(await getDocs(collection(db,'inbox','uA','items'))).docs.map(d=>d.data()).find(x=>x.kind==='mention'&&/review=D-1/.test(x.link||''))||null});
t('the mentioned member gets an @mention item that links to the markup', !!mention&&/review=D-1/.test(mention.link)&&mention.fromUid===H, JSON.stringify(mention||{}).slice(0,160));

// ---- Manage Channels modal (no browser prompt) & Channel Purpose in Chat Header ----
const mgrBtn=w.document.querySelector('[data-manage-channels]');
t('Chat sidebar shows a single Manage channels button and displays default channel purpose in header',
  !!mgrBtn && w.document.querySelectorAll('[data-manage-channels]').length===1 && /Main project team chat/.test(w.document.querySelector('.chatbar')?.textContent||''));
mgrBtn.click();
t('Manage channels opens an in-app modal (never window.prompt)', !!w.document.getElementById('alsoChannelMgrBody') && !!w.document.getElementById('chNewName'));
w.document.getElementById('chNewName').value='structural';
w.document.getElementById('chNewDesc').value='Foundation drawings and pile cap coordination';
await w.alsoChat.createChannel();
t('Creating a custom channel displays it in the modal and shows its purpose in the chat header',
  await until(()=>!!w.document.querySelector('[data-ch-row="structural"]') && /Foundation drawings and pile cap coordination/.test(w.document.querySelector('.chatbar')?.textContent||'')));
w.alsoChat.startEditChannel('structural');
w.document.getElementById('chEditName').value='structural-ded';
w.document.getElementById('chEditDesc').value='Structural DED & rebar checks';
await w.alsoChat.saveEditChannel('structural');
t('Editing a custom channel updates its name and purpose live',
  await until(()=>/Structural DED & rebar checks/.test(w.document.querySelector('.chatbar')?.textContent||'')));
await w.alsoChat.archiveChannel('structural');
t('Archiving a custom channel moves it into Archived channels inside the modal while keeping history',
  await until(()=>!!w.document.querySelector('[data-ch-archived="structural"]') && !w.document.querySelector('.channels [data-channel="structural"]')));
await w.alsoChat.restoreChannel('structural');
t('Restoring an archived channel brings it right back into the active channel list',
  await until(()=>!!w.document.querySelector('[data-ch-row="structural"]') && !!w.document.querySelector('.channels [data-channel="structural"]')));
w.closeModal();

console.log(`\n${pass}/${pass+fail} passed`);
await env.cleanup();process.exit(fail?1:0);
