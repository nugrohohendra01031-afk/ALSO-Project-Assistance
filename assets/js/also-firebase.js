// ALSO Project Assistant: shared Firebase Authentication setup for every page.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence,
  browserPopupRedirectResolver, setPersistence, signOut, connectAuthEmulator, updateProfile } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { MAINTENANCE, teamAccess, forgetTeamAccess } from "./also-maintenance.js";

// Google and Microsoft sign-in return to "<authDomain>/__/auth/handler" in the SAME tab.
// Google Cloud > Credentials > the web OAuth client must list
// https://also-project-assistance.web.app/__/auth/handler as an Authorized redirect URI.
const onFirebaseHosting=/\.(web\.app|firebaseapp\.com)$/.test(location.hostname);

// Firebase web config of project "also-project-assistance" (public by design).
export const firebaseConfig={
  apiKey:"AIzaSyDJ3VzEQR8zQ4GMg6NB3tHq-N5E-jpkV90",
  authDomain:onFirebaseHosting?location.hostname:"also-project-assistance.firebaseapp.com",
  projectId:"also-project-assistance",
  storageBucket:"also-project-assistance.firebasestorage.app",
  messagingSenderId:"553775068834"
};

const REMEMBER_KEY="also.remember";
const persistenceFor=remember=>remember?[indexedDBLocalPersistence,browserLocalPersistence]:[browserSessionPersistence];

export const app=initializeApp(firebaseConfig);
export const auth=initializeAuth(app,{persistence:persistenceFor(rememberChoice()),popupRedirectResolver:browserPopupRedirectResolver});

// A sign-in token is kept for up to an hour. If the email address was confirmed after it was
// issued, it still says "not confirmed", so ask Firebase for a new one in that case.
export async function freshIdToken(user){
  const r=await user.getIdTokenResult();
  if(user.emailVerified&&r.claims.email_verified!==true)return await user.getIdToken(true);
  return r.token;
}

// Local testing only: on localhost, "?emulator" uses the Firebase emulators instead of the real project.
export const useEmulator=(()=>{try{
  if(!/^(localhost|127\.0\.0\.1)$/.test(location.hostname))return false;
  if(new URLSearchParams(location.search).has("emulator"))sessionStorage.setItem("also.emulator","1");
  return sessionStorage.getItem("also.emulator")==="1";}catch(e){return false}})();
if(useEmulator)connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});

export function rememberChoice(){try{return localStorage.getItem(REMEMBER_KEY)!=="0"}catch(e){return true}}
export async function setRememberChoice(remember){
  try{localStorage.setItem(REMEMBER_KEY,remember?"1":"0")}catch(e){}
  await setPersistence(auth,remember?indexedDBLocalPersistence:browserSessionPersistence);
}

export const isAcceptedUser=u=>!!u&&!(u.providerData.length>0&&u.providerData.every(p=>p.providerId==="password")&&!u.emailVerified);
export const displayName=u=>u?.displayName||u?.email?.split("@")[0]||"Member";
export async function updateAuthDisplayName(u,name){
  if(!u||!name)return;
  try{await updateProfile(u,{displayName:String(name).trim().slice(0,120)})}catch(e){console.warn("ALSO auth displayName:",e?.code||e)}
}

export async function requireUser(){
  await auth.authStateReady();
  const u=auth.currentUser;
  if(!isAcceptedUser(u)){location.replace("index.html");return null;}
  // Maintenance pause: only team accounts get past this point; the sign-in page shows the notice.
  if(MAINTENANCE.on&&!useEmulator&&!(await teamAccess(u))){location.replace("index.html");return null;}
  return u;
}
// Other modules add clean-up steps here (also-data.js deletes this device's copy of the database).
export const signOutHooks=[];
// Steps that still need the signed-in account (also-push.js removes this device's notification address).
export const beforeSignOutHooks=[];
export async function signOutToLogin(){
  for(const f of beforeSignOutHooks){try{await f()}catch(e){}}
  await signOut(auth);
  forgetTeamAccess();
  for(const f of signOutHooks){try{await f()}catch(e){}}
  location.replace("index.html");
}

export function showSignedInUser(u,{nameEl,avatarEl,afterEl,label="Sign out"}){
  const name=displayName(u);
  if(nameEl)nameEl.textContent=name;
  if(avatarEl)avatarEl.textContent=name.split(/[\s._-]+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase()||"U";
  if(afterEl&&!document.getElementById("signOutButton")){
    const b=document.createElement("button");b.type="button";b.className="btn";b.id="signOutButton";b.textContent=label;
    b.style.marginLeft="10px";b.addEventListener("click",signOutToLogin);afterEl.after(b);
  }
}
