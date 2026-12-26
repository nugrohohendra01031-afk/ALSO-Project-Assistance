// ALSO Project Assistant: shared database (Cloud Firestore) for projects, contacts and members.
// Access rules live in firestore.rules; this file only reads and writes what those rules allow.
//
//   userEmails/{email}                    lets people find an ALSO account by its exact email
//   contacts/{uidA_uidB}                  contact link, "pending" until the other person accepts
//   projects/{id}                         project; roles {uid: owner|admin|member|viewer}
//   projects/{id}/invites/{email}         email invitation for someone who is not a contact yet
//   projects/{id}/channels/{ch}/messages/{msgId}   project chat message {text, uid, name, createdAt}
//   projects/{id}/documents/{docId}       shared document register entry (metadata only, ~1 KB; the file stays on devices)
//   projects/{id}/documents/{docId}/markups/{markupId}   one shared markup with its comments
//   projects/{id}/documents/{docId}/state/review         page scales, page order, recent activity
//   projects/{id}/documents/{docId}/discussion/{msgId}   document discussion: one message per document (kept; never edited)
//   inbox/{uid}/items/{itemId}            that person's notifications, written by the sender's app when posting
//   pushDevices/{uid}/devices/{deviceId}  that person's devices for notifications when ALSO is closed (assets/js/also-push.js)
//   projects/{id}/drive/config, .../drive/access   the project folder in the owner's Google Drive and who it is shared with (ADR-0002)
//   projects/{id}/accessRequests/{uid}    a person's request for view or edit access to the project folder
import * as F from "./also-firebase.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, terminate, clearIndexedDbPersistence,
  connectFirestoreEmulator, doc, collection, collectionGroup, query, where, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  onSnapshot, writeBatch, arrayUnion, arrayRemove, deleteField, serverTimestamp, addDoc, orderBy, limit,
  Timestamp, runTransaction } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
const { app, displayName, useEmulator, freshIdToken }=F;

// Free-plan friendly: with "Remember me" on, each device keeps a copy of what it has already read.
// Opening a page again within 30 minutes then costs reads only for what changed, not for everything.
// With "Remember me" off (a shared computer), nothing is kept, and signing out deletes the copy.
const keepLocalCopy=(()=>{try{return typeof indexedDB!=="undefined"&&localStorage.getItem("also.remember")!=="0"}catch(e){return false}})();
export const db=initializeFirestore(app,keepLocalCopy?{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})}:{});
if(useEmulator)connectFirestoreEmulator(db,"127.0.0.1",8085);
export async function clearLocalCopy(){try{await terminate(db);await clearIndexedDbPersistence(db)}catch(e){console.warn("ALSO: local copy not cleared",e?.code||e)}}
if(Array.isArray(F.signOutHooks))F.signOutHooks.push(clearLocalCopy);

export const ROLES=["owner","admin","contributor","member","viewer"];
export const INVITE_ROLES=["admin","contributor","member","viewer"];
export const ROLE_LABEL={owner:"Owner",admin:"Admin",contributor:"Contributor",member:"Member",viewer:"Viewer"};
export const ROLE_HELP={owner:"Created the project. Full control.",admin:"Adds, invites and removes people; edits project details.",
  contributor:"Prepares, uploads and registers documents (engineers, drafters).",member:"Works in the project.",viewer:"Can open the project and read it."};
export const canManage=role=>role==="owner"||role==="admin";

export const normEmail=e=>String(e||"").trim().toLowerCase();
export const isEmail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail(e));
export const pairId=(a,b)=>a<b?a+"_"+b:b+"_"+a;
const myProfileCache=new Map();
export function cleanProfilePhoto(p){
  const s=String(p||"").trim();
  if(!s||s.length>65000)return "";
  if(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s))return s;
  if(/^https:\/\/[^\s]+$/.test(s))return s;
  return "";
}
export function cleanUserProfile(raw={},u=null){
  const name=String(raw?.name??(u?displayName(u):"")).trim().slice(0,120);
  const title=String(raw?.title||"").trim().slice(0,80);
  const company=String(raw?.company||"").trim().slice(0,100);
  const about=String(raw?.about||"").trim().slice(0,400);
  const hasPhoto=Object.prototype.hasOwnProperty.call(raw||{}, "photo");
  const photo=cleanProfilePhoto(hasPhoto?raw.photo:(u?.photoURL||""));
  return {name,title,company,about,photo};
}
const me=u=>{
  const cached=u?.uid?myProfileCache.get(u.uid):null;
  const base={name:(cached?.name)||displayName(u),email:normEmail(u.email)};
  if(cached?.title)base.title=cached.title;
  if(cached?.company)base.company=cached.company;
  if(cached?.about)base.about=cached.about;
  if(cached?.photo)base.photo=cached.photo;
  else if(cleanProfilePhoto(u?.photoURL))base.photo=cleanProfilePhoto(u.photoURL);
  return base;
};
// Plain-language text for a database error.
export function errorText(e){
  const c=e?.code||"";
  if(c==="permission-denied")return "You don't have permission to do that.";
  if(c==="unavailable")return "No connection to the database. Check your internet and try again.";
  if(c==="failed-precondition"||c==="not-found")return "The shared database is not set up yet.";
  return e?.message||"Something went wrong.";
}

// ---------- your account card & profile (so others can find you by email and see your avatar/bio) ----------
export async function getUserProfile(uid){
  if(!uid)return null;
  const s=await getDoc(doc(db,"userProfiles",uid));
  return s.exists()?{uid:s.id,...s.data()}:null;
}
export function watchUserProfile(u,cb,onError){
  if(!u?.uid){cb(null);return ()=>{};}
  return onSnapshot(doc(db,"userProfiles",u.uid),s=>{
    const prof=s.exists()?cleanUserProfile(s.data(),u):cleanUserProfile({},u);
    if(!prof.name)prof.name=displayName(u);
    myProfileCache.set(u.uid,prof);
    cb({...prof,uid:u.uid,email:normEmail(u.email),exists:s.exists()});
  },onError);
}
export async function saveUserProfile(u,fields,{projects=null}={}){
  if(!u?.uid)throw new Error("Sign in to update your profile.");
  const clean=cleanUserProfile(fields,u);
  if(!clean.name)throw new Error("Enter your display name.");
  await setDoc(doc(db,"userProfiles",u.uid),{...clean,updatedAt:serverTimestamp()});
  myProfileCache.set(u.uid,clean);
  if(typeof F.updateAuthDisplayName==="function")await F.updateAuthDisplayName(u,clean.name);
  if(u.email&&u.emailVerified){
    try{
      await freshIdToken(u);
      const email=normEmail(u.email);
      await setDoc(doc(db,"userEmails",email),{
        uid:u.uid,email,name:clean.name,title:clean.title,company:clean.company,photo:clean.photo,updatedAt:serverTimestamp()
      });
    }catch(e){console.warn("ALSO userEmails sync:",e?.code||e)}
  }
  // Sync Display Name, Title, Company, About & Avatar across all active projects so teammates see updates right away.
  let syncedProjects=0;
  try{
    let list=Array.isArray(projects)?projects:null;
    if(!list){
      const snap=await getDocs(query(collection(db,"projects"),where("memberUids","array-contains",u.uid)));
      list=snap.docs.map(d=>({id:d.id,...d.data()}));
    }
    const active=list.filter(p=>p&&p.id&&p.archived!==true);
    const info={name:clean.name,email:normEmail(u.email),title:clean.title,company:clean.company,about:clean.about,photo:clean.photo};
    const res=await Promise.allSettled(active.map(p=>updateDoc(doc(db,"projects",p.id),{[`memberInfo.${u.uid}`]:info,updatedAt:serverTimestamp()})));
    syncedProjects=res.filter(r=>r.status==="fulfilled").length;
  }catch(e){console.warn("ALSO project memberInfo sync:",e?.code||e)}
  return {profile:{...clean,uid:u.uid,email:normEmail(u.email)},syncedProjects};
}
// Runs once per browser session (not on every page), which saves a write and a read per page opened.
export async function ensureProfile(u){
  if(!u?.email||!u.emailVerified)return;
  const doneKey="also.profileSynced."+u.uid;
  try{if(typeof sessionStorage!=="undefined"&&sessionStorage.getItem(doneKey))return}catch(e){}
  await freshIdToken(u);
  const email=normEmail(u.email);
  let saved=null;
  try{saved=await getUserProfile(u.uid)}catch(e){}
  const prof=saved?cleanUserProfile(saved,u):cleanUserProfile({},u);
  if(!prof.name)prof.name=displayName(u);
  myProfileCache.set(u.uid,prof);
  await setDoc(doc(db,"userEmails",email),{uid:u.uid,email,name:prof.name,title:prof.title,company:prof.company,photo:prof.photo,updatedAt:serverTimestamp()});
  const inviteRef=doc(db,"appInvites",email);
  const inviteSnap=await getDoc(inviteRef);
  if(inviteSnap.exists()){
    const invite=inviteSnap.data(), inviterUid=invite.invitedBy;
    if(inviterUid && inviterUid!==u.uid){
      const id=pairId(inviterUid,u.uid), contactRef=doc(db,"contacts",id);
      // Reading a contact link that doesn't exist yet is refused by the rules, so treat a refusal as "none".
      let exists=false;try{exists=(await getDoc(contactRef)).exists()}catch(e){}
      if(!exists){
        await setDoc(contactRef,{users:[inviterUid,u.uid].sort(),requestedBy:inviterUid,requestedTo:u.uid,status:"pending",
          info:{[inviterUid]:{name:invite.inviterName||"ALSO member",email:invite.inviterEmail||""},[u.uid]:me(u)},createdAt:serverTimestamp()});
      }
      await deleteDoc(inviteRef);
    }
  }
  try{if(typeof sessionStorage!=="undefined")sessionStorage.setItem(doneKey,"1")}catch(e){}
}
export async function sendContactInvitation(u,email){
  email=normEmail(email);
  if(!isEmail(email))throw new Error("That email address doesn't look right.");
  if(email===normEmail(u.email))throw new Error("That's your own email.");
  // Someone who already has an ALSO account gets the request straight in the app; no email needed.
  const account=await findAccount(email);
  if(account&&account.uid!==u.uid){const r=await requestContact(u,account);return {mode:"request",result:r,name:account.name||email};}
  // No account yet: keep an invitation in the database. When they sign up with this address,
  // the app creates your contact request for them automatically. (No email is sent: share the link.)
  await freshIdToken(u);
  await setDoc(doc(db,"appInvites",email),{email,invitedBy:u.uid,inviterName:displayName(u),inviterEmail:normEmail(u.email),createdAt:serverTimestamp()});
  return {mode:"invite",name:email};
}
export async function findAccount(email){
  const s=await getDoc(doc(db,"userEmails",normEmail(email)));
  return s.exists()?s.data():null;
}

// ---------- contacts ----------
// Calls back with [{id, other:{uid,name,email}, status, incoming}] for every link that includes you.
export function watchContacts(u,cb,onError){
  return onSnapshot(query(collection(db,"contacts"),where("users","array-contains",u.uid)),snap=>{
    cb(snap.docs.map(d=>{const c=d.data(),o=c.users.find(x=>x!==u.uid)||"";
      return {id:d.id,other:{uid:o,...(c.info?.[o]||{})},status:c.status,incoming:c.status==="pending"&&c.requestedTo===u.uid};})
      .sort((a,b)=>String(a.other.name||"").localeCompare(String(b.other.name||""))));
  },onError);
}
// Returns "requested", "already", or "accepted" (the other person had already asked you).
export async function requestContact(u,account){
  const id=pairId(u.uid,account.uid),ref=doc(db,"contacts",id);
  let existing=null;try{const s=await getDoc(ref);existing=s.exists()?s.data():null}catch(e){}
  if(existing){
    if(existing.status==="pending"&&existing.requestedTo===u.uid){await acceptContact(u,id);return "accepted";}
    return "already";
  }
  const users=[u.uid,account.uid].sort();
  await setDoc(ref,{users,requestedBy:u.uid,requestedTo:account.uid,status:"pending",
    info:{[u.uid]:me(u),[account.uid]:{name:account.name||account.email,email:normEmail(account.email)}},createdAt:serverTimestamp()});
  return "requested";
}
export const acceptContact=(u,id)=>updateDoc(doc(db,"contacts",id),{status:"accepted",[`info.${u.uid}`]:me(u),acceptedAt:serverTimestamp()});
export const removeContact=id=>deleteDoc(doc(db,"contacts",id));

// ---------- projects ----------
export function watchMyProjects(u,cb,onError){
  return onSnapshot(query(collection(db,"projects"),where("memberUids","array-contains",u.uid)),snap=>{
    cb(snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||9e9)-(a.createdAt?.seconds||9e9)));
  },onError);
}
export function watchProject(id,cb,onError){
  return onSnapshot(doc(db,"projects",id),s=>cb(s.exists()?{id:s.id,...s.data()}:null),onError);
}
export const projectRole=(p,uid)=>p?.roles?.[uid]||"";

// ---------- personal project portfolio preferences ----------
// Stored separately from shared project documents. Each account can only access its own settings.
const DEFAULT_PORTFOLIO_PREFERENCES={mode:"board",categories:[{id:"uncategorized",name:"Uncategorized"}],assignments:{}};
export function watchPortfolioPreferences(u,cb,onError){
  if(!u?.uid){cb({...DEFAULT_PORTFOLIO_PREFERENCES});return ()=>{};}
  return onSnapshot(doc(db,"portfolioPreferences",u.uid),snap=>{
    const raw=snap.exists()?snap.data():{};
    const categories=Array.isArray(raw.categories)?raw.categories.filter(x=>x&&typeof x.id==="string"&&typeof x.name==="string").slice(0,40):[];
    const safeCategories=categories.length?categories:DEFAULT_PORTFOLIO_PREFERENCES.categories;
    cb({
      mode:raw.mode==="list"?"list":"board",
      categories:safeCategories,
      assignments:raw.assignments&&typeof raw.assignments==="object"?raw.assignments:{}
    });
  },onError);
}
export function savePortfolioPreferences(u,prefs){
  if(!u?.uid) return Promise.reject(new Error("Sign in to save portfolio preferences."));
  const categories=(Array.isArray(prefs.categories)?prefs.categories:DEFAULT_PORTFOLIO_PREFERENCES.categories)
    .slice(0,40).map(x=>({id:String(x.id).slice(0,40),name:String(x.name).trim().slice(0,50)}));
  const assignments={};
  for(const [id,category] of Object.entries(prefs.assignments||{})){
    if(id.length<=128&&typeof category==="string"&&categories.some(x=>x.id===category))assignments[id]=category;
  }
  return setDoc(doc(db,"portfolioPreferences",u.uid),{
    mode:prefs.mode==="list"?"list":"board",categories,assignments,updatedAt:serverTimestamp()
  });
}


// Creates the project with you as Owner, then adds the contacts you picked and sends the email invites.
// Returns {id, problems:[text]} — a problem with one person does not undo the project.
export async function createProject(u,fields,{contacts=[],emails=[]}={}){
  const ref=doc(collection(db,"projects"));
  await setDoc(ref,{...fields,code:"PRJ-"+String(Date.now()).slice(-6),ownerUid:u.uid,createdBy:u.uid,
    roles:{[u.uid]:"owner"},memberUids:[u.uid],memberInfo:{[u.uid]:me(u)},createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  const problems=[],project={id:ref.id,name:fields.name};
  for(const c of contacts){try{await addContactToProject(ref.id,c,c.role||"member")}catch(e){problems.push(`${c.name||c.email}: ${errorText(e)}`)}}
  for(const x of emails){try{await inviteByEmail(u,project,x.email,x.role||"member")}catch(e){problems.push(`${x.email}: ${errorText(e)}`)}}
  return {id:ref.id,problems};
}
export const updateProjectFields=(id,fields)=>updateDoc(doc(db,"projects",id),{...fields,updatedAt:serverTimestamp()});

// ---------- Owner-only project archiving (informed by ISO 19650 project closeout & handover) ----------
export const ARCHIVE_REASONS=[
  {id:"completed",label:"Completed / Handover",labelId:"Selesai / Serah Terima",desc:"All project deliverables are completed and handed over.",descId:"Seluruh keluaran proyek telah selesai dan diserahterimakan."},
  {id:"pending",label:"On Hold / Pending",labelId:"Ditunda / Pending",desc:"Project is paused temporarily until further instruction.",descId:"Proyek ditunda sementara hingga ada instruksi lanjutan."},
  {id:"cancelled",label:"Cancelled",labelId:"Dibatalkan",desc:"Project has been terminated prior to completion.",descId:"Proyek dihentikan sebelum selesai."},
  {id:"superseded",label:"Superseded / Replaced",labelId:"Digantikan",desc:"Superseded by a new project or next contract phase.",descId:"Digantikan oleh proyek baru atau tahap kontrak berikutnya."},
  {id:"other",label:"Other reason",labelId:"Alasan lainnya",desc:"Specify an optional closeout note below.",descId:"Tuliskan keterangan penutupan opsional di bawah."}
];
export function archiveReasonMessage({projectName="",ownerName="",reason="completed",note="",lang="en"}={}){
  const p=String(projectName||"Project").slice(0,80),o=String(ownerName||"Project Owner").slice(0,60),n=String(note||"").replace(/\s+/g," ").trim().slice(0,120),id=lang==="id";
  const tail=n?(id?` Catatan: ${n}.`:` Note: ${n}.`):"";
  const map={
    completed:id?`Proyek "${p}" telah diarsipkan (Selesai / Serah Terima) oleh ${o}. Terima kasih atas kontribusi Anda. Akses proyek kini ditutup.${tail}`:`Project "${p}" has been archived as Completed / Handover by ${o}. Thank you for your contribution. Project access is now closed.${tail}`,
    pending:id?`Proyek "${p}" ditunda (On Hold / Pending) dan diarsipkan oleh ${o}. Akses proyek dijeda hingga Owner membuka arsip kembali.${tail}`:`Project "${p}" has been placed On Hold / Pending and archived by ${o}. Project access is paused until the Owner unarchives it.${tail}`,
    cancelled:id?`Proyek "${p}" dibatalkan (Cancelled) dan diarsipkan oleh ${o}. Akses proyek kini ditutup.${tail}`:`Project "${p}" has been Cancelled and archived by ${o}. Project access is now closed.${tail}`,
    superseded:id?`Proyek "${p}" diarsipkan karena digantikan (Superseded) oleh ${o}. Akses proyek kini ditutup.${tail}`:`Project "${p}" has been archived as Superseded by ${o}. Project access is now closed.${tail}`,
    other:id?`Proyek "${p}" telah diarsipkan oleh ${o}. Akses proyek kini ditutup.${tail}`:`Project "${p}" has been archived by ${o}. Project access is now closed.${tail}`
  };
  return (map[reason]||map.other).slice(0,300);
}
async function cancelAllProjectInvites(pid){
  try{
    const snap=await getDocs(collection(db,"projects",pid,"invites"));
    if(snap.empty)return 0;
    for(let i=0;i<snap.docs.length;i+=200){
      const b=writeBatch(db);
      snap.docs.slice(i,i+200).forEach(d=>b.delete(d.ref));
      await b.commit();
    }
    return snap.docs.length;
  }catch(e){console.warn("ALSO cancel invites:",e?.code||e);return 0}
}
export async function archiveProject(project,u,{reason="completed",note="",message="",lang="en"}={}){
  if(!project||!project.id||!u||!u.uid)throw new Error("Project details are missing.");
  if(project.ownerUid!==u.uid)throw new Error("Only the Project Owner can archive this project.");
  const r=ARCHIVE_REASONS.some(x=>x.id===reason)?reason:"other";
  const cleanNote=String(note||"").trim().slice(0,300);
  const customMessage=String(message||"").replace(/\s+/g," ").trim().slice(0,300);
  const ownerName=(project.memberInfo&&project.memberInfo[u.uid]&&project.memberInfo[u.uid].name)||displayName(u)||u.email||"Owner";
  const others=(project.memberUids||[]).filter(uid=>uid&&uid!==u.uid);
  // 1. Send reason-specific archive notification to every current member BEFORE removing access (best-effort so it never blocks member removal)
  let notified=0;
  if(others.length){
    const text=customMessage||archiveReasonMessage({projectName:project.name,ownerName,reason:r,note:cleanNote,lang});
    const base={kind:"archive",projectId:project.id,projectName:String(project.name||"").slice(0,120),channel:"archive",fromUid:u.uid,fromName:String(ownerName).slice(0,120),text,link:"",read:false,at:serverTimestamp()};
    for(let i=0;i<others.length;i+=200){
      const chunk=others.slice(i,i+200);
      try{
        const b=writeBatch(db),refs=[];
        chunk.forEach(uid=>{
          const id=(project.id+"_archive").slice(0,200);
          b.set(doc(inboxOf(uid),id),base);refs.push({uid,itemId:id});
        });
        await b.commit();notified+=chunk.length;afterInboxWrite(u,refs);
      }catch(e){console.warn("ALSO archive notice:",e?.code||e)}
    }
  }
  // 2. Cancel any pending email invitations so nobody can join an archived project via a stale invite
  await cancelAllProjectInvites(project.id);
  // 2b. Revoke any assigned External Client so the archived project vanishes from their Client Portal too
  await revokeClientOnArchiveOrDelete(project.id,u);
  // 3. Snapshot removed members & kick all non-owner members out of the project
  const snapRoles={},snapInfo={};
  others.forEach(uid=>{
    const rl=project.roles&&project.roles[uid];
    if(rl&&rl!=="owner")snapRoles[uid]=rl;
    if(project.memberInfo&&project.memberInfo[uid])snapInfo[uid]=project.memberInfo[uid];
  });
  const ownerInfo=(project.memberInfo&&project.memberInfo[u.uid])||me(u);
  await updateDoc(doc(db,"projects",project.id),{
    archived:true,archiveReason:r,archiveNote:cleanNote,archivedBy:u.uid,archivedAt:serverTimestamp(),
    archivedMembers:{roles:snapRoles,memberInfo:snapInfo},
    roles:{[u.uid]:"owner"},memberUids:[u.uid],memberInfo:{[u.uid]:ownerInfo},
    updatedAt:serverTimestamp()
  });
  return {notified,removed:others.length,archivedMembers:{roles:snapRoles,memberInfo:snapInfo}};
}
export async function unarchiveProject(project,u,{restoreMembers=false}={}){
  if(!project||!project.id||!u||!u.uid)throw new Error("Project details are missing.");
  if(project.ownerUid!==u.uid)throw new Error("Only the Project Owner can unarchive this project.");
  const ownerInfo=(project.memberInfo&&project.memberInfo[u.uid])||me(u);
  const nextRoles={[u.uid]:"owner"},nextInfo={[u.uid]:ownerInfo},nextUids=[u.uid];
  if(restoreMembers&&project.archivedMembers&&project.archivedMembers.roles){
    Object.entries(project.archivedMembers.roles).forEach(([uid,rl])=>{
      if(uid&&uid!==u.uid&&ROLES.includes(rl)&&rl!=="owner"){
        nextRoles[uid]=rl;nextUids.push(uid);
        if(project.archivedMembers.memberInfo&&project.archivedMembers.memberInfo[uid])nextInfo[uid]=project.archivedMembers.memberInfo[uid];
      }
    });
  }
  await updateDoc(doc(db,"projects",project.id),{
    archived:false,archiveReason:deleteField(),archiveNote:deleteField(),archivedBy:deleteField(),archivedAt:deleteField(),
    roles:nextRoles,memberUids:nextUids,memberInfo:nextInfo,updatedAt:serverTimestamp()
  });
  return {restored:nextUids.length-1};
}
export async function deleteArchivedProject(project,u){
  if(!project||!project.id||!u||!u.uid)throw new Error("Project details are missing.");
  if(project.ownerUid!==u.uid)throw new Error("Only the Project Owner can remove this project.");
  await cancelAllProjectInvites(project.id);
  await revokeClientOnArchiveOrDelete(project.id,u);
  return deleteDoc(doc(db,"projects",project.id));
}

// Moves projects that were saved only in this browser into your account.
export async function moveLocalProjects(u,list){
  let moved=0;
  for(const p of list){
    const fields={name:p.name||"Untitled project",description:p.description||"",template:p.template||"Custom Project",
      location:p.location||"Not specified",status:p.status||"New"};
    await createProject(u,fields);moved++;
  }
  return moved;
}

// ---------- members ----------
// A contact goes straight in, like adding a contact to a WhatsApp group.
export const addContactToProject=(pid,c,role="member")=>updateDoc(doc(db,"projects",pid),{
  [`roles.${c.uid}`]:role,memberUids:arrayUnion(c.uid),[`memberInfo.${c.uid}`]:{name:c.name||c.email||"Member",email:normEmail(c.email)},
  lastAddedUid:c.uid,updatedAt:serverTimestamp()});
export const setMemberRole=(pid,uid,role)=>updateDoc(doc(db,"projects",pid),{[`roles.${uid}`]:role,updatedAt:serverTimestamp()});
export const removeMember=(pid,uid)=>updateDoc(doc(db,"projects",pid),{
  [`roles.${uid}`]:deleteField(),memberUids:arrayRemove(uid),[`memberInfo.${uid}`]:deleteField(),updatedAt:serverTimestamp()});
// Direct self-leave: any non-owner member can leave immediately without Owner approval (all project files stay in the Owner's Drive).
export async function leaveProject(project,u,{lang="en"}={}){
  if(!project||!project.id||!u||!u.uid)throw new Error("Project details are missing.");
  if(project.ownerUid===u.uid)throw new Error("The Project Owner cannot leave their own project. Archive or move it to Trash instead.");
  const myName=(project.memberInfo&&project.memberInfo[u.uid]&&project.memberInfo[u.uid].name)||displayName(u)||u.email||"Member";
  const projName=String(project.name||"Project").slice(0,120);
  // Best-effort notification to the Project Owner right BEFORE removing self from the project.
  if(project.ownerUid){
    try{
      const id=(project.id+"_leave_"+u.uid).slice(0,200);
      const text=(lang==="id"?`${myName} keluar dari proyek "${projName}". Semua dokumen tetap aman di Google Drive Owner.`:`${myName} left project "${projName}". All project documents remain safely in the Owner's Google Drive.`).slice(0,300);
      await setDoc(doc(inboxOf(project.ownerUid),id),{
        kind:"leave",projectId:project.id,projectName:projName,channel:"members",
        fromUid:u.uid,fromName:String(myName).slice(0,120),text,link:"",read:false,at:serverTimestamp()
      });
      afterInboxWrite(u,[{uid:project.ownerUid,itemId:id}]);
    }catch(e){console.warn("ALSO leave notice:",e?.code||e)}
  }
  await updateDoc(doc(db,"projects",project.id),{
    [`roles.${u.uid}`]:deleteField(),memberUids:arrayRemove(u.uid),[`memberInfo.${u.uid}`]:deleteField(),updatedAt:serverTimestamp()
  });
  return {left:true};
}
 // Voluntary exit starts with a request; membership remains manager-controlled.
export async function requestProjectExit(pid,u,{receiverUid,reason='',handoverSummary='',handoverLinks=''}={}){
  if(!receiverUid||receiverUid===u.uid)throw new Error('Choose another current project member to receive the handover.');
  return addDoc(collection(db,'projects',pid,'exitRequests'),{
    requesterUid:u.uid,requesterName:displayName(u)||u.email||'Member',requesterEmail:normEmail(u.email),receiverUid,
    reason:String(reason||'').trim().slice(0,1000),handoverSummary:String(handoverSummary||'').trim().slice(0,1000),
    handoverLinks:String(handoverLinks||'').trim().slice(0,2000),status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()
  });
}
export function watchProjectExitRequests(pid,u,role,cb,onError){
  const base=collection(db,'projects',pid,'exitRequests');
  if(canManage(role))return onSnapshot(base,s=>cb(s.docs.map(d=>({id:d.id,...d.data()}))),onError);
  const rows={requester:[],receiver:[]},emit=()=>cb([...new Map([...rows.requester,...rows.receiver].map(x=>[x.id,x])).values()]);
  const a=onSnapshot(query(base,where('requesterUid','==',u.uid)),s=>{rows.requester=s.docs.map(d=>({id:d.id,...d.data()}));emit();},onError);
  const b=onSnapshot(query(base,where('receiverUid','==',u.uid)),s=>{rows.receiver=s.docs.map(d=>({id:d.id,...d.data()}));emit();},onError);
  return ()=>{a();b();};
}
export const acknowledgeProjectHandover=(pid,id)=>updateDoc(doc(db,'projects',pid,'exitRequests',id),{receiverAcknowledged:true,receiverAcknowledgedAt:serverTimestamp(),updatedAt:serverTimestamp()});
export async function reviewProjectExit(pid,request,decision,note='',reviewerUid=''){
  if(!['approved','rejected'].includes(decision))throw new Error('Invalid exit request decision.');
  if(!reviewerUid)throw new Error('Reviewer identity is required.');
  const batch=writeBatch(db),projectRef=doc(db,'projects',pid),requestRef=doc(db,'projects',pid,'exitRequests',request.id);
  if(decision==='approved')batch.update(projectRef,{[`roles.${request.requesterUid}`]:deleteField(),memberUids:arrayRemove(request.requesterUid),[`memberInfo.${request.requesterUid}`]:deleteField(),updatedAt:serverTimestamp()});
  batch.update(requestRef,{status:decision,reviewNote:String(note||'').trim().slice(0,1000),reviewedBy:reviewerUid,reviewedAt:serverTimestamp(),updatedAt:serverTimestamp()});
  return batch.commit();
}

// ---------- email invitations ----------
export async function inviteByEmail(u,project,email,role="member"){
  email=normEmail(email);
  if(!isEmail(email))throw new Error("That email address doesn't look right.");
  if(email===normEmail(u.email))throw new Error("That's your own email.");
  // Saved in the database: the person sees it in the app when they sign in with this address.
  await setDoc(doc(db,"projects",project.id,"invites",email),{email,role,projectId:project.id,projectName:project.name||"",
    invitedBy:u.uid,invitedByName:displayName(u),createdAt:serverTimestamp()});
  return {ok:true};
}
export function watchProjectInvites(pid,cb,onError){
  return onSnapshot(collection(db,"projects",pid,"invites"),s=>cb(s.docs.map(d=>d.data())),onError);
}
export const cancelInvite=(pid,email)=>deleteDoc(doc(db,"projects",pid,"invites",normEmail(email)));
// Invitations sent to your email, from any project.
export function watchMyInvites(u,cb,onError){
  if(!u?.email||!u.emailVerified){cb([]);return ()=>{};}
  return onSnapshot(query(collectionGroup(db,"invites"),where("email","==",normEmail(u.email))),s=>cb(s.docs.map(d=>d.data())),onError);
}
export async function acceptInvite(u,inv){
  const b=writeBatch(db);
  b.update(doc(db,"projects",inv.projectId),{[`roles.${u.uid}`]:inv.role,memberUids:arrayUnion(u.uid),
    [`memberInfo.${u.uid}`]:me(u),updatedAt:serverTimestamp()});
  b.delete(doc(db,"projects",inv.projectId,"invites",inv.email));
  await b.commit();
}
export const declineInvite=inv=>deleteDoc(doc(db,"projects",inv.projectId,"invites",inv.email));

// Link people can open to sign up or sign in.
export const appLink=()=>location.origin+location.pathname.replace(/[^/]*$/,"");

// ---------- sharing an invitation yourself (WhatsApp, Gmail) ----------
// Invitations wait inside ALSO; these build a ready-written message the inviter sends from their own app.
export function inviteMessage({lang="en",inviterName="",inviteeName="",email="",projectName=""}={}){
  const link=appLink(),id=lang==="id",sender=inviterName||(id?"Tim ALSO":"The ALSO team");
  if(id){
    const subject=projectName?`Undangan bergabung dalam proyek ${projectName} di ALSO | Project Assistant`:"Undangan terhubung di ALSO | Project Assistant";
    const ask=projectName
      ?`Dengan hormat, saya mengundang Bapak/Ibu untuk bergabung dalam proyek ${projectName} di ALSO | Project Assistant, platform yang kami gunakan untuk koordinasi pekerjaan proyek.`
      :"Dengan hormat, saya mengundang Bapak/Ibu untuk terhubung dengan saya di ALSO | Project Assistant, platform yang kami gunakan untuk koordinasi pekerjaan proyek.";
    return {subject,text:`Yth. Bapak/Ibu${inviteeName?" "+inviteeName:""},\n\n${ask}\n\nSilakan masuk atau mendaftar menggunakan alamat email ini (${email}) melalui tautan berikut. Undangan sudah tersedia di akun Bapak/Ibu.\n${link}\n\nAtas perhatian dan kerja samanya, saya ucapkan terima kasih.\n\nHormat saya,\n${sender}`};
  }
  const subject=projectName?`Invitation to join ${projectName} on ALSO | Project Assistant`:"Invitation to connect on ALSO | Project Assistant";
  const ask=projectName
    ?`I would like to invite you to join the project ${projectName} on ALSO | Project Assistant, the platform we use to coordinate our project work.`
    :"I would like to invite you to connect with me on ALSO | Project Assistant, the platform we use to coordinate our project work.";
  return {subject,text:`${inviteeName?"Dear "+inviteeName:"Dear Sir or Madam"},\n\nI hope this message finds you well. ${ask}\n\nPlease sign in or register with this email address (${email}) through the link below. The invitation will be waiting in your account.\n${link}\n\nThank you, and I look forward to working with you.\n\nBest regards,\n${sender}`};
}
export function shareLinks(email,{subject,text}){
  return {
    whatsapp:"https://wa.me/?text="+encodeURIComponent(text),
    gmail:"https://mail.google.com/mail/?view=cm&fs=1&to="+encodeURIComponent(email)+"&su="+encodeURIComponent(subject)+"&body="+encodeURIComponent(text)
  };
}

// ---------- online status ----------
// Each open ALSO tab writes presence/{uid} = {online, lastSeen} every few minutes while it is visible,
// and online:false when it is hidden. Someone counts as online if their last beat is recent.
// Free-plan friendly: one small write every BEAT_MS per open tab, and pages only watch the few
// people they show (contacts, project members). Every beat is also one read for each person watching,
// so beats are 5 minutes apart; closing or hiding the tab still shows "offline" at once.
export const BEAT_MS=5*60*1000, ONLINE_MS=8*60*1000;
let beatTimer=null;
export function startPresence(u){
  if(!u||beatTimer)return;
  const ref=doc(db,"presence",u.uid);
  const beat=online=>setDoc(ref,{online,lastSeen:serverTimestamp()}).catch(e=>console.warn("ALSO presence:",e?.code||e));
  const tick=()=>{if(document.visibilityState==="visible")beat(true)};
  tick();beatTimer=setInterval(tick,BEAT_MS);
  document.addEventListener("visibilitychange",()=>beat(document.visibilityState==="visible"));
  addEventListener("pagehide",()=>beat(false));
}
export const isOnline=p=>!!p&&p.online===true&&p.lastSeen>0&&Date.now()-p.lastSeen<ONLINE_MS;
// "Active now", "Last seen 12 min ago", "Last seen 3 h ago", "Last seen yesterday", "Last seen 4 Dec".
export function presenceText(p,lang="en"){
  const id=lang==="id";
  if(isOnline(p))return id?"Aktif sekarang":"Active now";
  if(!p||!p.lastSeen)return id?"Belum pernah terlihat":"Not seen yet";
  const m=Math.max(1,Math.round((Date.now()-p.lastSeen)/60000)),pre=id?"Terakhir aktif ":"Last seen ";
  if(m<60)return pre+(id?`${m} menit lalu`:`${m} min ago`);
  const h=Math.round(m/60);if(h<24)return pre+(id?`${h} jam lalu`:`${h} h ago`);
  if(h<48)return pre+(id?"kemarin":"yesterday");
  return pre+new Date(p.lastSeen).toLocaleDateString(id?"id-ID":"en-GB",{day:"numeric",month:"short"});
}
// Watches the presence of a changing set of people. onChange(map uid -> {online,lastSeen(ms)}).
export function presenceWatcher(onChange){
  const subs=new Map(),data={};
  return {data,watch(uids){
    const want=new Set(uids.filter(Boolean));
    for(const [uid,un] of subs)if(!want.has(uid)){un();subs.delete(uid);delete data[uid]}
    for(const uid of want)if(!subs.has(uid))subs.set(uid,onSnapshot(doc(db,"presence",uid),s=>{
      const x=s.exists()?s.data({serverTimestamps:"estimate"}):null;
      data[uid]=x?{online:x.online===true,lastSeen:x.lastSeen?.toMillis?x.lastSeen.toMillis():0}:null;onChange(data);
    },()=>{}));
  }};
}
// Paints every element marked data-presence-uid (a dot) or data-presence-text (a label).
export function paintPresence(data,lang="en",root=document){
  root.querySelectorAll("[data-presence-uid]").forEach(el=>{const p=data[el.dataset.presenceUid];el.classList.add("pdot");el.classList.toggle("on",isOnline(p));el.title=presenceText(p,lang)});
  root.querySelectorAll("[data-presence-text]").forEach(el=>{el.textContent=presenceText(data[el.dataset.presenceText],lang)});
}
if(typeof document!=="undefined"&&!document.getElementById("alsoPresenceStyle")){
  const st=document.createElement("style");st.id="alsoPresenceStyle";
  st.textContent=".pdot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#4b5a66;flex:none;vertical-align:middle;margin-right:6px}.pdot.on{background:#28c993;box-shadow:0 0 0 3px #28c99326}.presence-line{color:var(--m,#8aa0b2);font-size:var(--fs-meta,12px)}";
  document.head.appendChild(st);
}

// ---------- project chat ----------
// Channels are fixed for now; each channel is its own message list, newest last.
export const CHAT_CHANNELS=["general","announcements","updates","questions","ideas"];
export const CHAT_MAX_LENGTH=4000;
export const canPostInChat=role=>role==="owner"||role==="admin"||role==="contributor"||role==="member";
const messageOf=d=>{const x=d.data({serverTimestamps:"estimate"});
  return {id:d.id,text:String(x.text||""),uid:x.uid||"",name:x.name||"",kind:x.kind||"message",reportId:x.reportId||"",reportType:x.reportType||"",reportTitle:x.reportTitle||"",reportDate:x.reportDate||"",reportSummary:x.reportSummary||"",...(x.replyTo&&x.replyTo.id?{replyTo:{id:String(x.replyTo.id),authorName:String(x.replyTo.authorName||""),text:String(x.replyTo.text||"")}}:{}),at:x.createdAt?.toMillis?x.createdAt.toMillis():Date.now(),pending:d.metadata.hasPendingWrites}};
const messagesOf=(pid,ch)=>collection(db,"projects",pid,"channels",ch,"messages");
// Live list of the newest `count` messages of one channel. cb(messages, maybeMore).
export function watchChannel(pid,ch,count,cb,onError){
  const q=query(messagesOf(pid,ch),orderBy("createdAt","desc"),limit(count));
  return onSnapshot(q,snap=>cb(snap.docs.map(messageOf).reverse(),snap.size>=count),onError);
}
// Live list of only the messages newer than `sinceMs` (at most `max`), oldest first. Used for the
// channels you are not looking at: they need just the unread messages for their counters, so they
// read almost nothing until someone writes there.
export function watchChannelSince(pid,ch,sinceMs,cb,onError,max=100){
  const q=query(messagesOf(pid,ch),where("createdAt",">",Timestamp.fromMillis(Math.max(0,sinceMs||0))),orderBy("createdAt"),limit(max));
  return onSnapshot(q,snap=>cb(snap.docs.map(messageOf)),onError);
}
// One-time read of the `count` messages just before `beforeMs` ("Show older messages").
// Returns {list (oldest first), more}. The live list keeps watching only the newest messages.
export async function loadOlderMessages(pid,ch,beforeMs,count){
  const s=await getDocs(query(messagesOf(pid,ch),where("createdAt","<",Timestamp.fromMillis(beforeMs)),orderBy("createdAt","desc"),limit(count)));
  return {list:s.docs.map(messageOf).reverse(),more:s.size>=count};
}
export function sendChatMessage(pid,ch,u,name,text,replyTo=null){
  text=String(text||"").trim();
  if(!text)return Promise.reject(new Error("Write a message first."));
  if(text.length>CHAT_MAX_LENGTH)return Promise.reject(new Error(`A message can have at most ${CHAT_MAX_LENGTH} characters.`));
  const data={text,uid:u.uid,name:String(name||"").slice(0,120),createdAt:serverTimestamp()};
  if(replyTo&&replyTo.id)data.replyTo={id:String(replyTo.id).slice(0,80),authorName:String(replyTo.authorName||"").slice(0,120),text:String(replyTo.text||"").slice(0,200)};
  return addDoc(collection(db,"projects",pid,"channels",ch,"messages"),data);
}
export async function getChatMessage(pid,ch,id){const s=await getDoc(doc(db,"projects",pid,"channels",ch,"messages",id));return s.exists()?messageOf(s):null}
export const deleteChatMessage=(pid,ch,id)=>deleteDoc(doc(db,"projects",pid,"channels",ch,"messages",id));

export async function saveProjectReport(pid,u,authorName,report){
  const reportRef=doc(collection(db,"projects",pid,"reports")),eventRef=doc(collection(db,"projects",pid,"channels","updates","messages"));
  const clean={type:String(report.type||"Daily").slice(0,30),title:String(report.title||"").trim().slice(0,160),reportDate:String(report.reportDate||""),
    periodFrom:String(report.periodFrom||""),periodTo:String(report.periodTo||""),participants:String(report.participants||"").slice(0,1000),
    resources:String(report.resources||"").slice(0,2000),activities:String(report.activities||"").slice(0,5000),progress:String(report.progress||"").slice(0,5000),
    issues:String(report.issues||"").slice(0,5000),authorUid:u.uid,authorName:String(authorName||displayName(u)||"").slice(0,120),createdAt:serverTimestamp()};
  if(!clean.title)throw new Error("Enter a report title.");
  if(!clean.activities&&!clean.progress)throw new Error("Enter the report activities or progress.");
  const b=writeBatch(db);b.set(reportRef,clean);
  b.set(eventRef,{text:clean.type+" report submitted: "+clean.title,uid:u.uid,name:clean.authorName,createdAt:serverTimestamp(),kind:"report",
    reportId:reportRef.id,reportType:clean.type,reportTitle:clean.title,reportDate:clean.reportDate,reportSummary:(clean.activities||clean.progress).slice(0,240)});
  await b.commit();return {id:reportRef.id,...clean};
}
export function watchProjectReports(pid,cb,onError,count=50){
  return onSnapshot(query(collection(db,"projects",pid,"reports"),orderBy("createdAt","desc"),limit(count)),s=>cb(s.docs.map(d=>({id:d.id,...d.data({serverTimestamps:"estimate"})}))),onError);
}
export async function getProjectReport(pid,id){
  const s=await getDoc(doc(db,"projects",pid,"reports",id));if(!s.exists())throw new Error("This report is no longer available.");
  return {id:s.id,...s.data({serverTimestamps:"estimate"})};
}

// ---------- Project Overview milestones (Phase 1 — configurable, Client-safe schema) ----------
export const MILESTONE_STATUSES=["not_started","in_progress","completed","on_hold"];
const milestonesOf=pid=>collection(db,"projects",pid,"milestones");
const cleanDateStr=v=>{const s=String(v||"").trim().slice(0,20);return /^\d{4}-\d{2}-\d{2}$/.test(s)?s:""};
export function watchProjectMilestones(pid,cb,onError){
  return onSnapshot(milestonesOf(pid),snap=>{
    const rows=snap.docs.map(d=>{const x=d.data({serverTimestamps:"estimate"});return {id:d.id,...x,
      displayOrder:Number.isInteger(x.displayOrder)?x.displayOrder:0,
      status:MILESTONE_STATUSES.includes(x.status)?x.status:"not_started",
      isPublished:x.isPublished===true,
      createdMs:x.createdAt?.toMillis?x.createdAt.toMillis():0,
      updatedMs:x.updatedAt?.toMillis?x.updatedAt.toMillis():0};})
      .sort((a,b)=>(a.displayOrder-b.displayOrder)||(a.createdMs-b.createdMs));
    cb(rows);
  },onError);
}
export async function createProjectMilestone(pid,u,m={}){
  const title=String(m.title||"").trim().slice(0,140);
  if(!title)throw new Error("Enter a milestone title.");
  const status=MILESTONE_STATUSES.includes(m.status)?m.status:"not_started";
  const isPublished=m.isPublished===true;
  const rec={
    title,displayOrder:Math.max(0,Math.min(1000,Math.floor(Number(m.displayOrder)||0))),status,
    plannedDate:cleanDateStr(m.plannedDate),completedAt:status==="completed"?cleanDateStr(m.completedAt):"",
    summary:String(m.summary||"").trim().slice(0,500),isPublished,
    createdBy:u.uid,createdAt:serverTimestamp(),updatedBy:u.uid,updatedAt:serverTimestamp()
  };
  if(isPublished){rec.publishedBy=u.uid;rec.publishedAt=serverTimestamp();}
  const ref=await addDoc(milestonesOf(pid),rec);
  return {id:ref.id,...rec};
}
export async function updateProjectMilestone(pid,u,id,m={},prev={}){
  const title=String(m.title??prev.title??"").trim().slice(0,140);
  if(!title)throw new Error("Enter a milestone title.");
  const status=MILESTONE_STATUSES.includes(m.status)?m.status:(MILESTONE_STATUSES.includes(prev.status)?prev.status:"not_started");
  const isPublished=typeof m.isPublished==="boolean"?m.isPublished:(prev.isPublished===true);
  const patch={
    title,
    displayOrder:Math.max(0,Math.min(1000,Math.floor(Number(m.displayOrder??prev.displayOrder)||0))),
    status,
    plannedDate:cleanDateStr(m.plannedDate??prev.plannedDate),
    completedAt:status==="completed"?cleanDateStr(m.completedAt??prev.completedAt):"",
    summary:String(m.summary??prev.summary??"").trim().slice(0,500),
    isPublished,updatedBy:u.uid,updatedAt:serverTimestamp()
  };
  if(isPublished&&prev.isPublished!==true){patch.publishedBy=u.uid;patch.publishedAt=serverTimestamp();}
  else if(!isPublished&&prev.isPublished===true){patch.publishedBy=deleteField();patch.publishedAt=deleteField();}
  await updateDoc(doc(milestonesOf(pid),id),patch);
}
export async function reorderProjectMilestones(pid,u,orderedIds){
  const list=(Array.isArray(orderedIds)?orderedIds:[]).filter(Boolean);
  if(!list.length)return;
  const b=writeBatch(db);
  list.forEach((id,idx)=>b.update(doc(milestonesOf(pid),id),{displayOrder:idx,updatedBy:u.uid,updatedAt:serverTimestamp()}));
  await b.commit();
}
export const deleteProjectMilestone=(pid,id)=>deleteDoc(doc(milestonesOf(pid),id));

// ---------- External Client Portal (Phase 2 — 1 Client per project, strictly isolated) ----------
const clientPortalDoc=(pid,docId)=>doc(db,"projects",pid,"clientPortal",docId);
const clientIndexDoc=(uid,pid)=>doc(db,"users",uid,"clientProjects",pid);

function buildSanitizedClientSummary(project,u){
  const ownerUid=project.ownerUid||(u&&u.uid)||"";
  const ownerInfo=(project.memberInfo&&project.memberInfo[ownerUid])||{};
  const ownerName=String(ownerInfo.name||(u?displayName(u):"")||"Project Owner").slice(0,120);
  const ownerPhoto=cleanProfilePhoto(ownerInfo.photo||(u&&u.photoURL)||"");
  return {
    projectId:project.id,
    projectName:String(project.name||"Project").trim().slice(0,140),
    code:String(project.code||"").slice(0,40),
    description:String(project.description||"").slice(0,500),
    location:String(project.location||"").slice(0,140),
    template:String(project.template||"Custom Project").slice(0,100),
    contractPeriod:String(project.contractPeriod||"").slice(0,100),
    clientName:String(project.clientName||"").slice(0,140),
    status:String(project.status||"In Progress").slice(0,40),
    ownerUid,ownerName,ownerPhoto,updatedAt:serverTimestamp()
  };
}
function buildClientIndexEntry(project,u,accessStatus="active",assignedAt=null){
  const s=buildSanitizedClientSummary(project,u);
  return {
    projectId:s.projectId,projectName:s.projectName,code:s.code,description:s.description,
    location:s.location,template:s.template,contractPeriod:s.contractPeriod,status:s.status,
    ownerUid:s.ownerUid,ownerName:s.ownerName,accessStatus,
    assignedAt:assignedAt||serverTimestamp(),updatedAt:serverTimestamp()
  };
}

export async function getClientPortalAccess(pid){
  const s=await getDoc(clientPortalDoc(pid,"access"));
  return s.exists()?{id:s.id,...s.data()}:null;
}
export function watchClientPortalAccess(pid,cb,onError){
  return onSnapshot(clientPortalDoc(pid,"access"),s=>cb(s.exists()?{id:s.id,...s.data()}:null),onError);
}
export function watchClientPortalSummary(pid,cb,onError){
  return onSnapshot(clientPortalDoc(pid,"summary"),s=>cb(s.exists()?{id:s.id,...s.data()}:null),onError);
}
export function watchClientPublishedMilestones(pid,cb,onError){
  const q=query(milestonesOf(pid),where("isPublished","==",true));
  return onSnapshot(q,snap=>{
    const rows=snap.docs.map(d=>{const x=d.data({serverTimestamps:"estimate"});return {id:d.id,...x,
      displayOrder:Number.isInteger(x.displayOrder)?x.displayOrder:0,
      status:MILESTONE_STATUSES.includes(x.status)?x.status:"not_started",
      isPublished:true,
      createdMs:x.createdAt?.toMillis?x.createdAt.toMillis():0,
      updatedMs:x.updatedAt?.toMillis?x.updatedAt.toMillis():0};})
      .sort((a,b)=>(a.displayOrder-b.displayOrder)||(a.createdMs-b.createdMs));
    cb(rows);
  },onError);
}
export function watchMyClientProjects(u,cb,onError){
  if(!u?.uid){cb([]);return ()=>{};}
  return onSnapshot(collection(db,"users",u.uid,"clientProjects"),snap=>{
    const rows=snap.docs.map(d=>({id:d.id,...d.data()}))
      .filter(x=>x.accessStatus==="active")
      .sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0));
    cb(rows);
  },onError);
}
export async function syncClientPortalSummary(project,u,currentAccess=null){
  if(!project||!project.id||!u||project.ownerUid!==u.uid)return false;
  const acc=currentAccess!==undefined&&currentAccess!==null?currentAccess:(await getClientPortalAccess(project.id).catch(()=>null));
  const b=writeBatch(db);
  b.set(clientPortalDoc(project.id,"summary"),buildSanitizedClientSummary(project,u));
  if(acc&&acc.status==="active"&&acc.clientUid){
    b.set(clientIndexDoc(acc.clientUid,project.id),buildClientIndexEntry(project,u,"active",acc.assignedAt||null));
  }
  await b.commit();
  return true;
}
export async function assignProjectClient(project,u,clientAccount,existingAccess=null){
  if(!project||!project.id||!u||project.ownerUid!==u.uid)throw new Error("Only the Project Owner can assign the project Client.");
  const cid=String(clientAccount?.uid||"").trim();
  const cemail=normEmail(clientAccount?.email);
  const cname=String(clientAccount?.name||cemail||"Client").trim().slice(0,120);
  if(!cid||!cemail)throw new Error("Select a valid registered ALSO account for the Client.");
  if(cid===u.uid)throw new Error("You cannot assign yourself as the external Client.");
  if((project.memberUids||[]).includes(cid))throw new Error("This person is already an internal project member. Remove them from internal Members first to keep Client access isolated.");
  const prev=existingAccess||(await getClientPortalAccess(project.id).catch(()=>null));
  if(prev&&prev.status==="active"&&prev.clientUid&&prev.clientUid!==cid){
    throw new Error("This project already has an active Client account (limit: 1 Client per project). Revoke the current Client first.");
  }
  const b=writeBatch(db);
  b.set(clientPortalDoc(project.id,"access"),{
    clientUid:cid,clientEmail:cemail,clientName:cname,status:"active",
    assignedBy:u.uid,assignedAt:serverTimestamp(),updatedAt:serverTimestamp()
  });
  b.set(clientPortalDoc(project.id,"summary"),buildSanitizedClientSummary(project,u));
  b.set(clientIndexDoc(cid,project.id),buildClientIndexEntry(project,u,"active"));
  await b.commit();
  return {clientUid:cid,clientEmail:cemail,clientName:cname,status:"active"};
}
export async function revokeProjectClient(project,u,existingAccess=null){
  if(!project||!project.id||!u||project.ownerUid!==u.uid)throw new Error("Only the Project Owner can revoke Client access.");
  const prev=existingAccess||(await getClientPortalAccess(project.id).catch(()=>null));
  if(!prev||!prev.clientUid)return {revoked:false};
  const b=writeBatch(db);
  b.set(clientPortalDoc(project.id,"access"),{
    clientUid:prev.clientUid,clientEmail:prev.clientEmail||"",clientName:prev.clientName||"",
    status:"revoked",assignedBy:u.uid,assignedAt:prev.assignedAt||serverTimestamp(),
    revokedAt:serverTimestamp(),updatedAt:serverTimestamp()
  });
  b.delete(clientIndexDoc(prev.clientUid,project.id));
  await b.commit();
  return {revoked:true,clientUid:prev.clientUid};
}
async function revokeClientOnArchiveOrDelete(pid,u){
  try{
    const prev=await getClientPortalAccess(pid);
    if(!prev||!prev.clientUid)return;
    const b=writeBatch(db);
    b.set(clientPortalDoc(pid,"access"),{
      clientUid:prev.clientUid,clientEmail:prev.clientEmail||"",clientName:prev.clientName||"",
      status:"revoked",assignedBy:u.uid,assignedAt:prev.assignedAt||serverTimestamp(),
      revokedAt:serverTimestamp(),updatedAt:serverTimestamp()
    });
    b.delete(clientIndexDoc(prev.clientUid,pid));
    await b.commit();
  }catch(e){console.warn("ALSO client portal archive cleanup:",e?.code||e)}
}
export function watchCustomChannels(pid,cb,onError,opts={}){
  return onSnapshot(collection(db,"projects",pid,"channels"),s=>{
    const all=s.docs.map(d=>({id:d.id,...d.data()}));
    cb(opts&&opts.includeArchived?all:all.filter(x=>x.archived!==true));
  },onError);
}
export async function createProjectChannel(pid,u,name,description=""){
  const label=String(name||"").trim().replace(/^#+/,"").toLowerCase(),id=label.replace(/[^a-z0-9-]/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"").slice(0,32);
  if(!id||id.length<2)throw new Error("Use at least 2 letters or numbers for the channel name.");
  if(CHAT_CHANNELS.includes(id))throw new Error("That is a reserved default channel.");
  await setDoc(doc(db,"projects",pid,"channels",id),{name:label.slice(0,40),description:String(description||"").trim().slice(0,160),archived:false,
    createdBy:u.uid,createdAt:serverTimestamp(),updatedBy:u.uid,updatedAt:serverTimestamp()});return id;
}
export async function updateProjectChannel(pid,u,id,name,description=""){
  const label=String(name||"").trim().replace(/^#+/,"").toLowerCase();if(!label||label.length<2)throw new Error("Use at least 2 letters or numbers for the channel name.");
  await updateDoc(doc(db,"projects",pid,"channels",id),{name:label.slice(0,40),description:String(description||"").trim().slice(0,160),updatedBy:u.uid,updatedAt:serverTimestamp()});
}
export async function archiveProjectChannel(pid,u,id){
  await updateDoc(doc(db,"projects",pid,"channels",id),{archived:true,updatedBy:u.uid,updatedAt:serverTimestamp()});
}
export async function restoreProjectChannel(pid,u,id){
  await updateDoc(doc(db,"projects",pid,"channels",id),{archived:false,updatedBy:u.uid,updatedAt:serverTimestamp()});
}


// ---------- shared document register (metadata only; the original file never leaves a device) ----------
// Owner and Admin see every entry. An entry is also visible to Members and/or Viewers when its
// visibleTo list says so. The register is read once per visit (no live listener), markups once per open.
export const DOC_ROLES=["member","viewer"];
export const DOC_LOG_KEEP=400;
const docsOf=pid=>collection(db,"projects",pid,"documents");
const markupsOf=(pid,id)=>collection(db,"projects",pid,"documents",id,"markups");
const reviewStateOf=(pid,id)=>doc(db,"projects",pid,"documents",id,"state","review");
const discussionOf=(pid,id)=>collection(db,"projects",pid,"documents",id,"discussion");
const iso=v=>v&&typeof v.toMillis==="function"?new Date(v.toMillis()).toISOString():(typeof v==="string"?v:null);
const plain=v=>JSON.parse(JSON.stringify(v??null));
export const cleanFileLink=v=>{v=String(v||"").trim();return /^https:\/\/[^\s]{4,990}$/.test(v)?v:""};
export const cleanVisibleTo=v=>DOC_ROLES.filter(r=>Array.isArray(v)&&v.includes(r));
// Owner's rule (2026-12-24): the Owner, the Admins and the Contributors all see every submitted document.
export const seesAllDocuments=role=>canManage(role)||role==="contributor";
export const canSeeDocument=(role,d)=>seesAllDocuments(role)||((role==="member"||role==="viewer")&&Array.isArray(d?.visibleTo)&&d.visibleTo.includes(role));
// Owner, Admin and Contributor register and upload documents (Contributor: engineers, drafters, document preparers).
export const canRegisterDocuments=role=>role==="owner"||role==="admin"||role==="contributor";
export async function listDocuments(pid,role,uid){
  if(!pid||!ROLES.includes(role))return [];
  const qs=seesAllDocuments(role)?[docsOf(pid)]:[query(docsOf(pid),where("visibleTo","array-contains",role)),...(role==="member"?[query(docsOf(pid),where("ownerUid","==",uid||""))]:[])];
  const snaps=await Promise.all(qs.map(q=>getDocs(q))),seen=new Map();
  snaps.forEach(s=>s.docs.forEach(d=>seen.set(d.id,d)));
  return [...seen.values()].map(d=>{const x=d.data({serverTimestamps:"estimate"});return {...x,id:d.id,projectId:pid,createdAt:iso(x.createdAt),updatedAt:iso(x.updatedAt),
    reviewedAt:iso(x.reviewedAt),approvedAt:iso(x.approvedAt),archivedAt:iso(x.archivedAt),returnedAt:iso(x.returnedAt),reopenedAt:iso(x.reopenedAt),driveCheckedAt:iso(x.driveCheckedAt),shared:true}})
    .sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
}
const DRIVE_ID=/^[A-Za-z0-9_-]{10,200}$/;
const REV_CODE_RE=/^[PC][0-9]{2,3}$/;
const SHEET_DECISIONS=["reviewed","approved","approved_as_noted","revise_resubmit","rejected"];
// A sheet list kept on the register entry (at most 1000 sheets, small text only, no files: fits the free Spark plan).
// withDecisions: false for a new submission (the rules refuse decisions written by a submitter).
export function cleanSheets(list,withDecisions=true){
  const str=(v,n)=>String(v==null?"":v).slice(0,n),box=b=>b&&typeof b==="object"&&["x","y","w","h"].every(k=>typeof b[k]==="number")?{x:+b.x.toFixed(4),y:+b.y.toFixed(4),w:+b.w.toFixed(4),h:+b.h.toFixed(4)}:null;
  return (Array.isArray(list)?list:[]).slice(0,1000).map(x=>{const s={k:str(x.k,16),p:Math.max(0,Math.floor(Number(x.p)||0)),l:str(x.l,80),fp:/^[0-9a-f]{64}$/.test(String(x.fp||""))?String(x.fp):"",cls:["unchanged","changed","new"].includes(x.cls)?x.cls:""};
    if(x.of)s.of=str(x.of,16);const c=box(x.chg);if(c)s.chg=c;if(x.nc)s.nc=true;
    if(withDecisions){if(SHEET_DECISIONS.includes(x.ad)){s.ad=x.ad;s.ab=str(x.ab,60);s.at=str(x.at,40)}if(SHEET_DECISIONS.includes(x.od)){s.od=x.od;s.ob=str(x.ob,60);s.ot=str(x.ot,40)}
      if(REV_CODE_RE.test(String(x.from||"")))s.from=x.from;if(REV_CODE_RE.test(String(x.rv||"")))s.rv=x.rv}
    return s});
}
export function registerDocument(pid,u,ownerName,r){
  const rec={title:String(r.title||"").trim().slice(0,200),fileName:String(r.fileName||"").slice(0,255),type:String(r.type||"").slice(0,8),
    size:Math.max(0,Math.floor(Number(r.size)||0)),revision:String(r.revision||"00").slice(0,12),sha256:String(r.sha256||"").toLowerCase(),
    fileLink:cleanFileLink(r.fileLink),visibleTo:cleanVisibleTo(r.visibleTo),ownerUid:u.uid,ownerName:String(ownerName||"").slice(0,120),
    createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
  if(!rec.title)return Promise.reject(new Error("Enter a document title."));
  if(!/^[0-9a-f]{64}$/.test(rec.sha256))return Promise.reject(new Error("The file fingerprint is missing."));
  if(r.supersedes&&/^[A-Za-z0-9_-]{1,140}$/.test(String(r.supersedes)))rec.supersedes=String(r.supersedes);
  // Home working folder binding (immutable Drive folder ID, readable path, and folder signature code).
  if(r.sourceFolderId&&DRIVE_ID.test(String(r.sourceFolderId)))rec.sourceFolderId=String(r.sourceFolderId);
  if(r.sourceFolderPath)rec.sourceFolderPath=String(r.sourceFolderPath).trim().slice(0,200);
  if(r.folderCode&&/^[A-Z0-9][A-Z0-9-]{1,15}$/.test(String(r.folderCode).toUpperCase()))rec.folderCode=String(r.folderCode).toUpperCase();
  // Per-sheet review (owner's plan, 2026-12-25): the revision code ALSO gives the submission (P01, P02 …; the C count is
  // carried from the revision it replaces) and its sheets (key, page, label, page fingerprint, class against the previous
  // revision, matched old sheet, changed area). No decisions: those are written by the reviewers when they close.
  if(REV_CODE_RE.test(String(r.revCode||""))){rec.revCode=String(r.revCode);rec.pNo=Math.max(1,Math.floor(Number(r.pNo)||1));rec.cNo=Math.max(0,Math.floor(Number(r.cNo)||0))}
  if(Array.isArray(r.sheets)&&r.sheets.length)rec.sheets=cleanSheets(r.sheets,false);
  if(Array.isArray(r.removed)&&r.removed.length)rec.removed=r.removed.slice(0,200).map(x=>({k:String(x.k||"").slice(0,16),l:String(x.l||"").slice(0,80),p:Math.max(0,Math.floor(Number(x.p)||0))}));
  // ISO 19650 life cycle: a newly registered document is Shared, waiting for checking and the Owner's approval.
  rec.status="shared";
  // A file picked from the project's Google Drive folder (ADR-0002): its Drive id, folder and owner.
  if(r.driveFileId){
    if(!DRIVE_ID.test(String(r.driveFileId))||!DRIVE_ID.test(String(r.driveParentId||"")))return Promise.reject(new Error("The Google Drive file reference is not valid."));
    rec.driveFileId=String(r.driveFileId);rec.driveParentId=String(r.driveParentId);rec.driveStatus="ok";rec.driveCheckedAt=serverTimestamp();
    rec.driveOwnerEmail=normEmail(r.driveOwnerEmail).slice(0,200);
  }
  return setDoc(doc(docsOf(pid),r.id),rec);
}
export const updateDocumentSharing=(pid,id,{visibleTo,fileLink})=>updateDoc(doc(docsOf(pid),id),{visibleTo:cleanVisibleTo(visibleTo),fileLink:cleanFileLink(fileLink),updatedAt:serverTimestamp()});
// Folder health (Owner/Admin): the state of a registered file in Google Drive.
export const DRIVE_STATUS=["ok","trashed","deleted","moved","unknown"];
export const updateDocumentDrive=(pid,id,{driveStatus,driveOwnerEmail=""})=>DRIVE_STATUS.includes(driveStatus)
  ?updateDoc(doc(docsOf(pid),id),{driveStatus,driveOwnerEmail:normEmail(driveOwnerEmail).slice(0,200),driveCheckedAt:serverTimestamp(),updatedAt:serverTimestamp()})
  :Promise.reject(new Error("Unknown Drive status."));
// ISO 19650 document life cycle (ADR-0002 §12): shared (a Contributor submits) → reviewed (an Admin reviews and passes it on;
// every submission, no exceptions) → published (the Owner approves); archived (superseded). 'returned' waits for the owner's
// answer and the rules refuse it for now. The rules check who may move it where.
// Per-sheet review (owner's plan, 2026-12-25): "returned" when a review closes with a sheet to revise or rejected (Admin
// or Owner), "partial" for the Owner's partial sign-off (ISO 19650 B1, published in 03 PUBLISHED), and "shared" again
// when an Admin reopens the review they closed. o.sheets: the sheets with the decisions the review closed with;
// o.revCode / o.cNo: the revision code (C01 at the first approval).
export const DOC_STATUS=["shared","reviewed","returned","partial","published","archived"];
// o.from: the document's current status. The Owner approving straight from "shared" is recorded as reviewSkipped
// ("approved by Owner, Admin review skipped", with the Owner's name and the time), and the rules insist on it.
// Publishing names the official copy in the Owner's project folder (o.publishedFileId, o.publishedLink).
export function setDocumentStatus(pid,u,id,status,o={}){
  const note=o.note||"",from=o.from||"";
  if(!DOC_STATUS.includes(status))return Promise.reject(new Error("Unknown document status."));
  const f={status,updatedAt:serverTimestamp()};
  if(Array.isArray(o.sheets))f.sheets=cleanSheets(o.sheets,true);
  if(REV_CODE_RE.test(String(o.revCode||""))){f.revCode=String(o.revCode);if(Number.isInteger(o.cNo)&&o.cNo>=0)f.cNo=o.cNo}
  // An Admin reopens the review they closed: the S4 file went back, so the entry forgets it (and a return).
  if(status==="shared"){for(const k of ["reviewedBy","reviewedAt","reviewedFileId","reviewedLink","returnedBy","returnedAt","returnNote"])f[k]=deleteField();f.reopenedBy=u.uid;f.reopenedAt=serverTimestamp()}
  if(status==="reviewed"){f.reviewedBy=u.uid;f.reviewedAt=serverTimestamp();
    // The Admin's reviewed file (S4-<initials>_<name>) in the Owner's 02 REVIEWED.
    if(DRIVE_ID.test(String(o.reviewedFileId||""))){f.reviewedFileId=String(o.reviewedFileId);f.reviewedLink=/^https:\/\/drive\.google\.com\/\S{1,900}$/.test(String(o.reviewedLink||""))?String(o.reviewedLink):"https://drive.google.com/file/d/"+f.reviewedFileId+"/view"}}
  if(status==="published"||status==="partial"){f.approvedBy=u.uid;f.approvedAt=serverTimestamp();if(from==="shared")f.reviewSkipped=true;
    if(!DRIVE_ID.test(String(o.publishedFileId||"")))return Promise.reject(new Error("The published copy in Google Drive is missing."));
    f.publishedFileId=String(o.publishedFileId);f.publishedLink=/^https:\/\/drive\.google\.com\/\S{1,900}$/.test(String(o.publishedLink||""))?String(o.publishedLink):"https://drive.google.com/file/d/"+f.publishedFileId+"/view"}
  if(status==="returned"){f.returnedBy=u.uid;f.returnedAt=serverTimestamp();f.returnNote=String(note||"").slice(0,500)}
  if(status==="archived"){f.archivedBy=u.uid;f.archivedAt=serverTimestamp();if(o.supersededBy&&/^[A-Za-z0-9_-]{1,140}$/.test(String(o.supersededBy)))f.supersededBy=String(o.supersededBy)}
  return updateDoc(doc(docsOf(pid),id),f);
}
export function updateDocumentFolder(pid,id,{sourceFolderId,sourceFolderPath="",folderCode=""}){
  const f={updatedAt:serverTimestamp()};
  if(DRIVE_ID.test(String(sourceFolderId||"")))f.sourceFolderId=String(sourceFolderId);
  if(sourceFolderPath)f.sourceFolderPath=String(sourceFolderPath).trim().slice(0,200);
  if(/^[A-Z0-9][A-Z0-9-]{1,15}$/.test(String(folderCode||"").toUpperCase()))f.folderCode=String(folderCode).toUpperCase();
  return updateDoc(doc(docsOf(pid),id),f);
}
export async function removeDocument(pid,id){
  const [s,dis]=await Promise.all([getDocs(markupsOf(pid,id)),getDocs(discussionOf(pid,id)).catch(()=>({docs:[]}))]);
  // Batches hold at most 500 writes: the discussion goes first in its own batches, then markups and the entry together.
  const refs=dis.docs.map(d=>d.ref);for(let i=0;i<refs.length;i+=450){const b=writeBatch(db);refs.slice(i,i+450).forEach(r=>b.delete(r));await b.commit()}
  const b=writeBatch(db);
  s.docs.forEach(d=>b.delete(d.ref));b.delete(reviewStateOf(pid,id));b.delete(lifecycleOf(pid,id));b.delete(doc(docsOf(pid),id));
  await b.commit();
}
// The Owner's Approved stamp is the final step (owner's decision, 2026-12-24 22:06 Jakarta): every markup and comment
// leaves the review and is kept as the Document Lifecycle Record (state/lifecycle, written first by the caller), which
// is also appended to the approved PDF. Owner only (the rules check it).
export async function clearDocumentReview(pid,id){
  const [m,dis]=await Promise.all([getDocs(markupsOf(pid,id)),getDocs(discussionOf(pid,id)).catch(()=>({docs:[]}))]);
  const refs=dis.docs.map(d=>d.ref).concat(m.docs.map(d=>d.ref));
  for(let i=0;i<refs.length;i+=450){const b=writeBatch(db);refs.slice(i,i+450).forEach(r=>b.delete(r));await b.commit()}
  return refs.length;
}
const lifecycleOf=(pid,id)=>doc(db,"projects",pid,"documents",id,"state","lifecycle");
export const LIFECYCLE_MAX=200000;
export function saveLifecycleRecord(pid,id,u,{text,count=0,truncated=false}){
  return setDoc(lifecycleOf(pid,id),{text:String(text||"").slice(0,LIFECYCLE_MAX),count:Math.max(0,Math.floor(Number(count)||0)),truncated:!!truncated,createdBy:u.uid,createdAt:serverTimestamp()});
}
export const getLifecycleRecord=(pid,id)=>getDoc(lifecycleOf(pid,id)).then(s=>s.exists()?{...s.data(),createdAt:iso(s.data().createdAt)}:null);
// Live markups of an open document (comments others write appear without reopening). cb(list) on every change.
export function watchMarkups(pid,id,cb,onError){
  // fromCache: the list came from this device's copy, not yet from the project (removals are only trusted when false).
  return onSnapshot(markupsOf(pid,id),{includeMetadataChanges:false},snap=>cb(snap.docs.map(d=>{const v=d.data({serverTimestamps:"estimate"});delete v.updatedAt;delete v.updatedBy;return v}),!!(snap.metadata&&snap.metadata.fromCache)),onError);
}
// Document discussion: messages about the whole document, oldest first, live. Each message is its own record, so two
// people writing at the same time never overwrite each other, and nothing is edited afterwards (the revision record).
export const DISCUSSION_MAX_LENGTH=4000;
const isoOf=v=>v&&typeof v.toDate==="function"?v.toDate().toISOString():(typeof v==="string"?v:"");
export function watchDiscussion(pid,id,cb,onError){
  return onSnapshot(query(discussionOf(pid,id),orderBy("createdAt"),limit(2000)),snap=>cb(snap.docs.map(d=>{const v=d.data({serverTimestamps:"estimate"});
    return {id:d.id,text:String(v.text||""),authorUid:v.uid||"",authorName:v.name||"",role:v.role||"",markupId:v.markupId||"",pageIndex:Number.isInteger(v.pageIndex)?v.pageIndex:-1,revision:v.revision||"",mentions:Array.isArray(v.mentions)?v.mentions:[],createdAt:isoOf(v.createdAt)||v.at||"",synced:true,...(v.replyTo&&v.replyTo.id?{replyTo:{id:String(v.replyTo.id),authorName:String(v.replyTo.authorName||""),text:String(v.replyTo.text||"")}}:{})}})),onError);
}
export function postDiscussion(pid,id,u,name,role,m){
  const text=String(m.text||"").trim().slice(0,DISCUSSION_MAX_LENGTH);
  if(!text)return Promise.reject(new Error("Write a comment first."));
  return setDoc(doc(discussionOf(pid,id),m.id),{id:m.id,text,uid:u.uid,name:String(name||"").slice(0,120),role:String(role||"").slice(0,20),
    markupId:String(m.markupId||"").slice(0,80),pageIndex:Number.isInteger(m.pageIndex)?m.pageIndex:-1,revision:String(m.revision||"").slice(0,20),
    mentions:(Array.isArray(m.mentions)?m.mentions:[]).slice(0,30).map(String),at:String(m.createdAt||"").slice(0,40),createdAt:serverTimestamp(),
    // A reply quotes the message it answers (as in WhatsApp): its id, author and the first words.
    ...(m.replyTo&&m.replyTo.id?{replyTo:{id:String(m.replyTo.id).slice(0,80),authorName:String(m.replyTo.authorName||"").slice(0,120),text:String(m.replyTo.text||"").slice(0,200)}}:{})});
}
export async function loadDocumentReview(pid,id){
  const [m,st]=await Promise.all([getDocs(markupsOf(pid,id)),getDoc(reviewStateOf(pid,id))]);
  const x=st.exists()?st.data():{};
  return {list:m.docs.map(d=>{const v=d.data();delete v.updatedAt;delete v.updatedBy;return v}),
    scales:x.scales&&typeof x.scales==="object"?x.scales:{},pageOrder:Array.isArray(x.pageOrder)?x.pageOrder:null,pageCopies:Array.isArray(x.pageCopies)?x.pageCopies:[],log:Array.isArray(x.log)?x.log:[],
    reopen:x.reopen&&typeof x.reopen==="object"?{admin:Array.isArray(x.reopen.admin)?x.reopen.admin:[],owner:Array.isArray(x.reopen.owner)?x.reopen.owner:[]}:{admin:[],owner:[]}};
}
// Two people may comment on the same markup at the same time: comments and status events are merged by id.
const unionBy=(a,b,key)=>{const seen=new Set(),out=[];for(const x of [...(a||[]),...(b||[])]){const k=key(x);if(seen.has(k))continue;seen.add(k);out.push(x)}return out};
const eventKey=e=>[e.type,e.at,e.by,e.to].join("|");
export function saveMarkup(pid,id,u,m){
  const ref=doc(markupsOf(pid,id),m.id),local=plain(m);
  return runTransaction(db,async tx=>{
    const cur=await tx.get(ref),remote=cur.exists()?cur.data():null;
    const out={...local,comments:unionBy(local.comments,remote?.comments,c=>c.id).sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt))).slice(-300),
      events:unionBy(local.events,remote?.events,eventKey).slice(-300),updatedBy:u.uid,updatedAt:serverTimestamp()};
    if(remote&&remote.authorUid)out.authorUid=remote.authorUid;
    tx.set(ref,out);
  });
}
export const deleteMarkup=(pid,id,markupId)=>deleteDoc(doc(markupsOf(pid,id),markupId));
const logKey=e=>[e.at,e.byUid,e.type,e.markupId||""].join("|");
// pageCopies: copies of sheets made in the review (file page index of each copy; the file itself is never changed).
// reopen: carried sheets a reviewer opened again ({admin: [sheet keys], owner: [sheet keys]}; per-sheet review).
export function saveReviewState(pid,id,u,{scales,pageOrder,pageCopies,log,reopen}){
  const ref=reviewStateOf(pid,id);
  return runTransaction(db,async tx=>{
    const cur=await tx.get(ref),remote=cur.exists()?cur.data():{};
    const merged=unionBy(remote.log,plain(log),logKey).sort((a,b)=>String(a.at).localeCompare(String(b.at))).slice(-DOC_LOG_KEEP);
    tx.set(ref,{scales:plain(scales||{}),pageOrder:Array.isArray(pageOrder)?pageOrder:null,pageCopies:(Array.isArray(pageCopies)?pageCopies:[]).filter(v=>Number.isInteger(v)&&v>=0).slice(0,200),
      reopen:{admin:((reopen&&reopen.admin)||[]).map(v=>String(v).slice(0,16)).slice(0,1000),owner:((reopen&&reopen.owner)||[]).map(v=>String(v).slice(0,16)).slice(0,1000)},log:merged,updatedBy:u.uid,updatedAt:serverTimestamp()});
  });
}

// ---------- notifications (per-person inbox; no server needed) ----------
// When someone posts in a project chat, their own app writes one small item into each other member's inbox:
// one item per project channel (overwritten by the newest message, so it never grows) and one item per @mention.
// Each person's bell watches only their own newest INBOX_KEEP items.
export const INBOX_KEEP=30;
const inboxOf=uid=>collection(db,"inbox",uid,"items");
// After items are written, each hook gets (user, [{uid,itemId}]) — also-push.js tells the notification sender
// (closed-app notifications). Hooks never block or fail the post.
export const inboxWriteHooks=[];
function afterInboxWrite(u,refs){if(!refs.length)return;for(const f of inboxWriteHooks){try{Promise.resolve(f(u,refs)).catch(()=>{})}catch(e){}}}
const msOf=v=>v&&typeof v.toMillis==="function"?v.toMillis():(typeof v==="number"?v:0);
export function watchInbox(u,cb,onError){
  return onSnapshot(query(inboxOf(u.uid),orderBy("at","desc"),limit(INBOX_KEEP)),
    s=>cb(s.docs.map(d=>{const x=d.data({serverTimestamps:"estimate"});return {...x,id:d.id,at:msOf(x.at)}})),onError);
}
// Members named as "@Name" in the text (names from the project's member list).
export function mentionedIn(project,text,exceptUid){
  const info=project?.memberInfo||{},raw=String(text||""),low=raw.toLowerCase(),all=/(^|[^\w])@all\b/i.test(raw);
  return (project?.memberUids||[]).filter(uid=>{if(uid===exceptUid)return false;if(all)return true;const n=String(info[uid]?.name||"").trim().toLowerCase();return n.length>1&&low.includes("@"+n)});
}
export async function notifyProjectPost(project,u,name,{channel,text,link=""}){
  const pid=project?.id,others=(project?.memberUids||[]).filter(x=>x&&x!==u.uid);
  if(!pid||!others.length||!channel)return {sent:0,mentioned:[]};
  const mentioned=mentionedIn(project,text,u.uid);
  const base={projectId:pid,projectName:String(project.name||"").slice(0,120),channel:String(channel).slice(0,40),fromUid:u.uid,
    fromName:String(name||"").slice(0,120),text:String(text||"").replace(/\s+/g," ").trim().slice(0,240),link:cleanFileLink(link),read:false,at:serverTimestamp()};
  for(let i=0;i<others.length;i+=200){
    const b=writeBatch(db),refs=[];
    others.slice(i,i+200).forEach(uid=>{
      const ref=mentioned.includes(uid)?doc(inboxOf(uid)):doc(inboxOf(uid),pid+"_"+base.channel);
      b.set(ref,{...base,kind:mentioned.includes(uid)?"mention":"chat"});refs.push({uid,itemId:ref.id});
    });
    await b.commit();afterInboxWrite(u,refs);
  }
  return {sent:others.length,mentioned};
}
// An access request for the project's Drive folder or a document's file, sent to the project owner's bell.
// The app never grants Drive access; the owner does that in Drive.
export function requestDriveAccess(project,u,name,{text,link=""}){
  if(!project||!project.ownerUid||project.ownerUid===u.uid)return Promise.resolve(false);
  const clean=String(link||""),ref=doc(collection(db,"inbox",project.ownerUid,"items"));
  return setDoc(ref,{kind:"request",projectId:project.id,projectName:String(project.name||"").slice(0,120),channel:"documents",
    fromUid:u.uid,fromName:String(name||"").slice(0,120),text:String(text||"").slice(0,300),link:/^https:\/\/\S+$/.test(clean)?clean.slice(0,1000):"",read:false,at:serverTimestamp()}).then(()=>{afterInboxWrite(u,[{uid:project.ownerUid,itemId:ref.id}]);return true});
}
export function markInboxRead(u,ids){
  ids=[...new Set(ids||[])].filter(Boolean);if(!ids.length)return Promise.resolve();
  const b=writeBatch(db);ids.slice(0,400).forEach(id=>b.update(doc(inboxOf(u.uid),id),{read:true}));return b.commit();
}
// A document change (newly shared document, a markup comment) for the members whose role can see it:
// one item per document, overwritten by the newest change.
export async function notifyDocumentUpdate(project,u,name,{docId,visibleTo=[],ownerUid="",text,link="",except=[]}){
  const pid=project?.id,roles=project?.roles||{};
  if(!pid||!docId)return {sent:0};
  const to=(project?.memberUids||[]).filter(uid=>uid&&uid!==u.uid&&!except.includes(uid)&&(canManage(roles[uid])||(Array.isArray(visibleTo)&&visibleTo.includes(roles[uid]))||uid===ownerUid));
  if(!to.length)return {sent:0};
  const item={kind:"update",projectId:pid,projectName:String(project.name||"").slice(0,120),channel:"documents",fromUid:u.uid,fromName:String(name||"").slice(0,120),
    text:String(text||"").replace(/\s+/g," ").trim().slice(0,240),link:cleanFileLink(link),read:false,at:serverTimestamp()};
  const id=(pid+"_doc_"+docId).slice(0,200),b=writeBatch(db);
  to.slice(0,400).forEach(uid=>b.set(doc(inboxOf(uid),id),item));
  await b.commit();afterInboxWrite(u,to.slice(0,400).map(uid=>({uid,itemId:id})));return {sent:to.length};
}

// ---------- the project folder in the owner's Google Drive (ADR-0002) ----------
// Only the project owner writes these; every project member reads them. Google itself is called from
// assets/js/also-drive.js; these records say which folder belongs to the project and who Drive shares it with.
const driveDocOf=(pid,id)=>doc(db,"projects",pid,"drive",id);
const accessReqOf=pid=>collection(db,"projects",pid,"accessRequests");
export const getDriveConfig=pid=>getDoc(driveDocOf(pid,"config")).then(s=>s.exists()?s.data():null);
function cleanWorkingFoldersMap(wf){
  const out={};
  Object.entries(wf||{}).slice(0,100).forEach(([k,v])=>{
    if(!DRIVE_ID.test(k)||!v||typeof v!=="object")return;
    const path=String(v.path||"").trim().slice(0,200);
    const code=String(v.code||"").toUpperCase().replace(/[^A-Z0-9-]+/g,"").slice(0,16);
    if(path)out[k]={path,code:/^[A-Z0-9][A-Z0-9-]{1,15}$/.test(code)?code:"DOC"};
  });
  return out;
}
export function saveDriveConfig(pid,u,c){
  const subs={};Object.entries(c.subfolders||{}).slice(0,50).forEach(([k,v])=>{if(DRIVE_ID.test(k))subs[k]=String(v||"").slice(0,200)});
  const rec={folderId:String(c.folderId||""),folderLink:String(c.folderLink||""),folderName:String(c.folderName||"").slice(0,200),
    ownerUid:u.uid,ownerEmail:normEmail(c.ownerEmail).slice(0,200),subfolders:subs,updatedAt:serverTimestamp()};
  if(c.workingFolders&&Object.keys(c.workingFolders).length)rec.workingFolders=cleanWorkingFoldersMap(c.workingFolders);
  // ISO 19650 life-cycle folders inside the project folder (wip, shared, published, archive).
  if(c.stages){const st={};["wip","shared","published","archive"].forEach(k=>{if(DRIVE_ID.test(String(c.stages[k]||"")))st[k]=String(c.stages[k])});rec.stages=st}
  // The Owner's review folder next to the project folder: "ALSO - <project> - REVIEW" / 01 UNREVIEWED, 02 REVIEWED.
  if(c.review&&["folderId","unreviewedId","reviewedId"].every(k=>DRIVE_ID.test(String(c.review[k]||"")))){
    rec.review={folderId:String(c.review.folderId),unreviewedId:String(c.review.unreviewedId),reviewedId:String(c.review.reviewedId),
      folderLink:/^https:\/\/drive\.google\.com\/\S{1,900}$/.test(String(c.review.folderLink||""))?String(c.review.folderLink):"https://drive.google.com/drive/folders/"+String(c.review.folderId)}}
  if(!DRIVE_ID.test(rec.folderId))return Promise.reject(new Error("The Google Drive folder id is not valid."));
  if(!/^https:\/\/drive\.google\.com\/\S{1,900}$/.test(rec.folderLink))rec.folderLink="https://drive.google.com/drive/folders/"+rec.folderId;
  return setDoc(driveDocOf(pid,"config"),rec);
}
export const saveWorkingFolders=(pid,wf)=>updateDoc(driveDocOf(pid,"config"),{workingFolders:cleanWorkingFoldersMap(wf),updatedAt:serverTimestamp()});
// Access records, one per folder ALSO shares: the project folder ("access"), the review folder ("reviewAccess") and its
// 01 UNREVIEWED ("uploadAccess"). Same shape; written by the Owner's or an Admin's app.
export const DRIVE_ACCESS_DOCS=["access","reviewAccess","uploadAccess"];
const accessDoc=k=>DRIVE_ACCESS_DOCS.includes(k)?k:"access";
export const getDriveAccess=(pid,k="access")=>getDoc(driveDocOf(pid,accessDoc(k))).then(s=>s.exists()?{people:s.data().people||{}}:{people:{}});
export function saveDriveAccess(pid,people,k="access"){
  const clean={};
  Object.entries(people||{}).slice(0,500).forEach(([uid,p])=>{if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid)||!p)return;const x={};
    if(p.email)x.email=normEmail(p.email).slice(0,200);
    if(["reader","writer"].includes(p.role))x.role=p.role;
    if(p.permissionId)x.permissionId=String(p.permissionId).slice(0,200);
    if(["shared","needs-google-account","failed"].includes(p.state))x.state=p.state;
    if(p.override==="writer")x.override="writer";
    if(p.error)x.error=String(p.error).slice(0,60);
    if(p.updatedAt)x.updatedAt=String(p.updatedAt).slice(0,40);
    clean[uid]=x});
  return setDoc(driveDocOf(pid,accessDoc(k)),{people:clean,updatedAt:serverTimestamp()});
}
const reqRow=d=>{const x=d.data({serverTimestamps:"estimate"});return {...x,uid:d.id,createdAt:iso(x.createdAt),decidedAt:iso(x.decidedAt)}};
export const listAccessRequests=pid=>getDocs(accessReqOf(pid)).then(s=>s.docs.map(reqRow).sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||""))));
export const getMyAccessRequest=(pid,uid)=>getDoc(doc(accessReqOf(pid),uid)).then(s=>s.exists()?reqRow(s):null);
// A request for view or edit access to the project folder; the owner also gets a notice in their bell.
export async function sendAccessRequest(project,u,name,{want="view",note="",link=""}){
  if(!project||!project.id||project.ownerUid===u.uid)return false;
  await setDoc(doc(accessReqOf(project.id),u.uid),{uid:u.uid,email:normEmail(u.email).slice(0,200),name:String(name||"").slice(0,120),
    want:want==="edit"?"edit":"view",note:String(note||"").slice(0,300),state:"pending",createdAt:serverTimestamp()});
  const text=`${String(name||"Someone").slice(0,80)} asks for ${want==="edit"?"edit":"view"} access to the project folder.${note?" "+String(note).slice(0,150):""}`;
  try{await requestDriveAccess(project,u,name,{text,link})}catch(e){console.warn("ALSO access request bell:",e?.code||e)}
  return true;
}
export const decideAccessRequest=(pid,u,uid,state)=>["approved","declined"].includes(state)
  ?updateDoc(doc(accessReqOf(pid),uid),{state,decidedBy:u.uid,decidedAt:serverTimestamp()})
  :Promise.reject(new Error("Unknown decision."));

// This person's submissions folder in their own Drive (ADR-0002): only they write it; project members read it.
const submitOf=(pid,uid)=>doc(db,"projects",pid,"submitFolders",uid);
export const getSubmitFolder=(pid,uid)=>getDoc(submitOf(pid,uid)).then(s=>s.exists()?s.data():null);
export function saveSubmitFolder(pid,u,r){
  const rec={folderId:String(r.folderId||""),wipId:String(r.wipId||""),sharedId:String(r.sharedId||""),folderLink:String(r.folderLink||""),
    ownerEmail:normEmail(r.ownerEmail).slice(0,200),sharedWith:[...new Set((r.sharedWith||[]).map(normEmail))].filter(Boolean).slice(0,100),updatedAt:serverTimestamp()};
  if(![rec.folderId,rec.wipId,rec.sharedId].every(x=>DRIVE_ID.test(x)))return Promise.reject(new Error("The submissions folder is not valid."));
  if(!/^https:\/\/drive\.google\.com\/\S{1,900}$/.test(rec.folderLink))rec.folderLink="https://drive.google.com/drive/folders/"+rec.folderId;
  return setDoc(submitOf(pid,u.uid),rec);
}
