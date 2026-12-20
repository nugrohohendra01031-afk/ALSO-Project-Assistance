// ALSO Project Assistant: shared Firebase Authentication setup for every page.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-functions.js";
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence,
  browserPopupRedirectResolver, setPersistence, signOut, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

// Google and Microsoft sign-in return to "<authDomain>/__/auth/handler" in the SAME tab.
// On Firebase Hosting that handler exists on the site's own address, so the sign-in stays
// on one domain (browsers block the cross-domain storage a firebaseapp.com handler needs).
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

// "Remember me": ticked = stay signed in after the browser closes; unticked = only until it closes.
// The choice is kept in this browser so it also applies after the Google/Microsoft redirect.
const REMEMBER_KEY="also.remember";
export function rememberChoice(){try{return localStorage.getItem(REMEMBER_KEY)!=="0"}catch(e){return true}}
const persistenceFor=remember=>remember?[indexedDBLocalPersistence,browserLocalPersistence]:[browserSessionPersistence];

export const app=initializeApp(firebaseConfig);
export const functions=getFunctions(app,"asia-southeast2");
export const sendProjectInvitation=httpsCallable(functions,"sendProjectInvitation");
export const auth=initializeAuth(app,{persistence:persistenceFor(rememberChoice()),popupRedirectResolver:browserPopupRedirectResolver});

// Local testing only: on localhost, "?emulator" uses the Firebase emulators instead of the real project.
export const useEmulator=(()=>{try{
  if(!/^(localhost|127\.0\.0\.1)$/.test(location.hostname))return false;
  if(new URLSearchParams(location.search).has("emulator"))sessionStorage.setItem("also.emulator","1");
  return sessionStorage.getItem("also.emulator")==="1";}catch(e){return false}})();
if(useEmulator)connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});

export async function setRememberChoice(remember){
  try{localStorage.setItem(REMEMBER_KEY,remember?"1":"0")}catch(e){}
  await setPersistence(auth,remember?indexedDBLocalPersistence:browserSessionPersistence);
}

// A signed-in user the app accepts: any Google/Microsoft account, or an email account whose address is confirmed.
export const isAcceptedUser=u=>!!u&&!(u.providerData.length>0&&u.providerData.every(p=>p.providerId==="password")&&!u.emailVerified);
export const displayName=u=>u?.displayName||u?.email?.split("@")[0]||"Member";

// For pages behind the login: returns the user, or sends the browser to the login page.
export async function requireUser(){
  await auth.authStateReady();
  const u=auth.currentUser;
  if(!isAcceptedUser(u)){location.replace("index.html");return null;}
  return u;
}
export async function signOutToLogin(){await signOut(auth);location.replace("index.html");}

// Small header block for the pages behind the login: the user's name and a Sign out button.
export function showSignedInUser(u,{nameEl,avatarEl,afterEl,label="Sign out"}){
  const name=displayName(u);
  if(nameEl)nameEl.textContent=name;
  if(avatarEl)avatarEl.textContent=name.split(/[\s._-]+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase()||"U";
  if(afterEl&&!document.getElementById("signOutButton")){
    const b=document.createElement("button");b.type="button";b.className="btn";b.id="signOutButton";b.textContent=label;
    b.style.marginLeft="10px";b.addEventListener("click",signOutToLogin);afterEl.after(b);
  }
}
