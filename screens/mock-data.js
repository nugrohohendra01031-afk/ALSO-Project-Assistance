// TEMP (screenshots only, removed before merge): the real chat code on sample data kept in this browser tab.
export const ROLES=["owner","admin","member","viewer"],INVITE_ROLES=["admin","member","viewer"];
export const ROLE_LABEL={owner:"Owner",admin:"Admin",member:"Member",viewer:"Viewer"};
export const ROLE_HELP={owner:"Created the project. Full control.",admin:"Adds, invites and removes people; edits project details.",member:"Works in the project.",viewer:"Can open the project and read it."};
export const canManage=r=>r==="owner"||r==="admin";
export const normEmail=e=>String(e||"").trim().toLowerCase(),isEmail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail(e));
export const errorText=e=>e?.message||"Something went wrong.";
export const projectRole=(p,uid)=>p?.roles?.[uid]||"";
export const ensureProfile=async()=>{},findAccount=async()=>null,appLink=()=>location.href;
const project={id:"demo",name:"Gedung KANIM Kerinci",description:"Structural design and site supervision.",template:"Construction & Engineering",location:"Kerinci, Jambi",ownerUid:"u-alice",
  roles:{"u-alice":"owner","u-bob":"member","u-carol":"viewer"},memberUids:["u-alice","u-bob","u-carol"],
  memberInfo:{"u-alice":{name:"Hendra",email:"hendra@example.com"},"u-bob":{name:"Ali",email:"ali@example.com"},"u-carol":{name:"Rina",email:"rina@example.com"}}};
export function watchProject(id,cb){setTimeout(()=>cb({...project}),50);return()=>{}}
export const watchProjectInvites=(pid,cb)=>{cb([]);return()=>{}},watchContacts=(u,cb)=>{cb([]);return()=>{}};
export const CHAT_CHANNELS=["general","announcements","updates","questions","ideas"],CHAT_MAX_LENGTH=4000;
export const canPostInChat=r=>r==="owner"||r==="admin"||r==="member";
const day=864e5,today=new Date();today.setHours(8,0,0,0);const T=today.getTime();
const store={general:[
  {id:"1",uid:"u-alice",name:"Hendra",text:"Morning all. Column K2 rebar check for grid C is done, results are in Documents.",at:T-day+3600e3*2},
  {id:"2",uid:"u-bob",name:"Ali",text:"Thanks. I'll update the pile cap model with the new loads.",at:T-day+3600e3*2.2},
  {id:"3",uid:"u-alice",name:"Hendra",text:"@Ali please check the 3-pile cap PC-3 first, the contractor asked about it.",at:T+3600e3*0.4},
  {id:"4",uid:"u-bob",name:"Ali",text:"On it. PC-3 punching shear ratio is 0.71, OK.\nI'll send the full table before lunch.",at:T+3600e3*0.6},
  {id:"5",uid:"u-bob",name:"Ali",text:"Report link: https://example.com/pc3-check",at:T+3600e3*0.62}],
  announcements:[{id:"6",uid:"u-alice",name:"Hendra",text:"Site meeting moved to Thursday 09:00.",at:T+3600e3*1}],
  updates:[{id:"7",uid:"u-bob",name:"Ali",text:"Pour for footing F-B finished.",at:T+3600e3*1.5},{id:"8",uid:"u-bob",name:"Ali",text:"@Hendra cube samples taken.",at:T+3600e3*1.6}],
  questions:[],ideas:[]};
const subs={};let seq=100;
const emit=ch=>(subs[ch]||[]).forEach(f=>f());
export function watchChannel(pid,ch,count,cb){const f=()=>{const l=store[ch].slice(-count);cb(l.map(m=>({...m})),store[ch].length>=count)};(subs[ch]=subs[ch]||[]).push(f);setTimeout(f,80);return()=>{subs[ch]=subs[ch].filter(x=>x!==f)}}
export async function sendChatMessage(pid,ch,u,name,text){text=String(text||"").trim();if(!text)throw new Error("Write a message first.");
  if(project.roles[u.uid]==="viewer")throw new Error("You don't have permission to do that.");
  const m={id:String(seq++),uid:u.uid,name,text,at:Date.now(),pending:true};store[ch].push(m);emit(ch);await new Promise(r=>setTimeout(r,400));m.pending=false;emit(ch)}
export async function deleteChatMessage(pid,ch,id){store[ch]=store[ch].filter(m=>m.id!==id);emit(ch)}
export const setMemberRole=async()=>{},removeMember=async()=>{},leaveProject=async()=>{},cancelInvite=async()=>{},updateProjectFields=async()=>{},addContactToProject=async()=>{},inviteByEmail=async()=>{};
export const startPresence=()=>{},inviteMessage=()=>({subject:"",text:""}),shareLinks=()=>({});
export const isOnline=p=>!!p&&p.online===true;
export const presenceText=(p,lang="en")=>isOnline(p)?(lang==="id"?"Aktif sekarang":"Active now"):"Last seen 2 h ago";
export function presenceWatcher(onChange){const data={};return {data,watch(uids){uids.forEach(u=>data[u]={online:u!=="u-carol",lastSeen:Date.now()});setTimeout(()=>onChange(data),20)}}}
export function paintPresence(data,lang="en",root=document){
  root.querySelectorAll("[data-presence-uid]").forEach(el=>{const p=data[el.dataset.presenceUid];el.classList.add("pdot");el.classList.toggle("on",isOnline(p))});
  root.querySelectorAll("[data-presence-text]").forEach(el=>{el.textContent=presenceText(data[el.dataset.presenceText],lang)});}
if(!document.getElementById("alsoPresenceStyle")){const st=document.createElement("style");st.id="alsoPresenceStyle";st.textContent=".pdot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#4b5a66;margin-right:6px}.pdot.on{background:#28c993}.presence-line{color:#8aa0b2;font-size:11px}";document.head.appendChild(st)}
