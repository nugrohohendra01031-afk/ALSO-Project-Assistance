// SCREENSHOT MOCK ONLY (removed before merge): a fake signed-in user, no Firebase.
export const app={};export const useEmulator=false;
export const displayName=u=>u?.displayName||u?.email?.split("@")[0]||"Member";
const me={uid:"me",email:"hendra@example.com",displayName:"Hendra",emailVerified:true};
export async function requireUser(){return me}
export async function signOutToLogin(){}
export function showSignedInUser(u,{nameEl,avatarEl,afterEl,label="Sign out"}){
  const name=displayName(u);if(nameEl)nameEl.textContent=name;
  if(avatarEl)avatarEl.textContent=name.split(/[\s._-]+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase();
  if(afterEl&&!document.getElementById("signOutButton")){const b=document.createElement("button");b.type="button";b.className="btn";b.id="signOutButton";b.textContent=label;b.style.marginLeft="10px";afterEl.after(b);}
}
