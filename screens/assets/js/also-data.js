// SCREENSHOT MOCK ONLY (removed before merge): in-memory data with the same functions as also-data.js.
import { displayName } from "./also-firebase.js";
export const ROLES=["owner","admin","member","viewer"];
export const INVITE_ROLES=["admin","member","viewer"];
export const ROLE_LABEL={owner:"Owner",admin:"Admin",member:"Member",viewer:"Viewer"};
export const ROLE_HELP={owner:"Created the project. Full control.",admin:"Adds, invites and removes people; edits project details.",
  member:"Works in the project.",viewer:"Can open the project and read it."};
export const canManage=role=>role==="owner"||role==="admin";

export const normEmail=e=>String(e||"").trim().toLowerCase();
export const isEmail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail(e));
export const pairId=(a,b)=>a<b?a+"_"+b:b+"_"+a;
const me=u=>({name:displayName(u),email:normEmail(u.email)});
// Plain-language text for a database error.
export function errorText(e){
  const c=e?.code||"";
  if(c==="permission-denied")return "You don't have permission to do that.";
  if(c==="unavailable")return "No connection to the database. Check your internet and try again.";
  if(c==="failed-precondition"||c==="not-found")return "The shared database is not set up yet.";
  return e?.message||"Something went wrong.";
}


const S=JSON.parse(sessionStorage.getItem("mock")||"null")||{
 accounts:{"rizky@example.com":{uid:"rizky",email:"rizky@example.com",name:"Rizky Pratama"},"dewi@example.com":{uid:"dewi",email:"dewi@example.com",name:"Dewi Lestari"},
  "budi@example.com":{uid:"budi",email:"budi@example.com",name:"Budi Santoso"},"sari@example.com":{uid:"sari",email:"sari@example.com",name:"Sari Wulandari"},"agus@example.com":{uid:"agus",email:"agus@example.com",name:"Agus Hidayat"}},
 contacts:[{id:"me_rizky",users:["me","rizky"],status:"accepted",requestedTo:"rizky",info:{rizky:{name:"Rizky Pratama",email:"rizky@example.com"}}},
  {id:"dewi_me",users:["dewi","me"],status:"accepted",requestedTo:"me",info:{dewi:{name:"Dewi Lestari",email:"dewi@example.com"}}},
  {id:"agus_me",users:["agus","me"],status:"accepted",requestedTo:"me",info:{agus:{name:"Agus Hidayat",email:"agus@example.com"}}},
  {id:"budi_me",users:["budi","me"],status:"pending",requestedTo:"me",info:{budi:{name:"Budi Santoso",email:"budi@example.com"}}},
  {id:"me_sari",users:["me","sari"],status:"pending",requestedTo:"sari",info:{sari:{name:"Sari Wulandari",email:"sari@example.com"}}}],
 projects:[{id:"p1",code:"PRJ-418230",name:"Office Building Project",description:"Four-storey office building: structure, BOQ and site supervision.",template:"Construction & Engineering",location:"Jambi",status:"In progress",ownerUid:"me",
  roles:{me:"owner",rizky:"admin",dewi:"member"},memberUids:["me","rizky","dewi"],memberInfo:{me:{name:"Hendra",email:"hendra@example.com"},rizky:{name:"Rizky Pratama",email:"rizky@example.com"},dewi:{name:"Dewi Lestari",email:"dewi@example.com"}}}],
 invites:{p1:[{email:"engineer.site@example.com",role:"viewer",projectId:"p1",projectName:"Office Building Project",invitedByName:"Hendra"}]},
 myInvites:[{email:"hendra@example.com",role:"member",projectId:"p2",projectName:"Bridge Rehabilitation Study",invitedByName:"Budi Santoso"}]};
const subs=new Set();const save=()=>{sessionStorage.setItem("mock",JSON.stringify(S));subs.forEach(f=>f())};
const watch=f=>{subs.add(f);setTimeout(f,50);return ()=>subs.delete(f)};
const meInfo=u=>({name:displayName(u),email:normEmail(u.email)});
export async function ensureProfile(){}
export async function findAccount(email){return S.accounts[normEmail(email)]||null}
export function watchContacts(u,cb){return watch(()=>cb(S.contacts.map(c=>{const o=c.users.find(x=>x!==u.uid);return {id:c.id,other:{uid:o,...c.info[o]},status:c.status,incoming:c.status==="pending"&&c.requestedTo===u.uid}}).sort((a,b)=>a.other.name.localeCompare(b.other.name))))}
export async function requestContact(u,a){const id=pairId(u.uid,a.uid),c=S.contacts.find(x=>x.id===id);if(c){if(c.status==="pending"&&c.requestedTo===u.uid){c.status="accepted";save();return "accepted"}return "already"}
 S.contacts.push({id,users:[u.uid,a.uid],status:"pending",requestedTo:a.uid,info:{[a.uid]:{name:a.name,email:a.email}}});save();return "requested"}
export async function acceptContact(u,id){S.contacts.find(x=>x.id===id).status="accepted";save()}
export async function removeContact(id){S.contacts=S.contacts.filter(x=>x.id!==id);save()}
export function watchMyProjects(u,cb){return watch(()=>cb(S.projects.filter(p=>p.memberUids.includes(u.uid))))}
export function watchProject(id,cb){return watch(()=>cb(S.projects.find(p=>p.id===id)||null))}
export const projectRole=(p,uid)=>p?.roles?.[uid]||"";
export async function createProject(u,fields,{contacts=[],emails=[]}={}){const id="p"+(S.projects.length+10);S.projects.unshift({...fields,id,code:"PRJ-"+String(Date.now()).slice(-6),ownerUid:u.uid,roles:{[u.uid]:"owner"},memberUids:[u.uid],memberInfo:{[u.uid]:meInfo(u)}});
 for(const c of contacts)await addContactToProject(id,c,c.role);for(const x of emails)await inviteByEmail(u,{id,name:fields.name},x.email,x.role);save();return {id,problems:[]}}
export async function updateProjectFields(id,f){Object.assign(S.projects.find(p=>p.id===id),f);save()}
export async function moveLocalProjects(u,l){for(const p of l)await createProject(u,{name:p.name,description:p.description||""});return l.length}
export async function addContactToProject(pid,c,role="member"){const p=S.projects.find(x=>x.id===pid);p.roles[c.uid]=role;if(!p.memberUids.includes(c.uid))p.memberUids.push(c.uid);p.memberInfo[c.uid]={name:c.name,email:c.email};save()}
export async function setMemberRole(pid,uid,role){S.projects.find(x=>x.id===pid).roles[uid]=role;save()}
export async function removeMember(pid,uid){const p=S.projects.find(x=>x.id===pid);delete p.roles[uid];delete p.memberInfo[uid];p.memberUids=p.memberUids.filter(x=>x!==uid);save()}
export const leaveProject=(pid,u)=>removeMember(pid,u.uid);
export async function inviteByEmail(u,project,email,role="member"){email=normEmail(email);(S.invites[project.id]=S.invites[project.id]||[]).push({email,role,projectId:project.id,projectName:project.name,invitedByName:displayName(u)});save()}
export function watchProjectInvites(pid,cb){return watch(()=>cb(S.invites[pid]||[]))}
export async function cancelInvite(pid,email){S.invites[pid]=(S.invites[pid]||[]).filter(x=>x.email!==email);save()}
export function watchMyInvites(u,cb){return watch(()=>cb(S.myInvites))}
export async function acceptInvite(u,inv){S.projects.push({id:inv.projectId,code:"PRJ-207714",name:inv.projectName,description:"Shared with you.",template:"Research & Development",location:"Not specified",status:"Planning",ownerUid:"budi",roles:{budi:"owner",[u.uid]:inv.role},memberUids:["budi",u.uid],memberInfo:{budi:{name:"Budi Santoso",email:"budi@example.com"},[u.uid]:meInfo(u)}});S.myInvites=S.myInvites.filter(x=>x!==inv&&x.projectId!==inv.projectId);save()}
export async function declineInvite(inv){S.myInvites=S.myInvites.filter(x=>x.projectId!==inv.projectId);save()}
export const appLink=()=>"https://also-project-assistance.web.app/";
