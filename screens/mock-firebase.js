// TEMP (screenshots only, removed before merge): a pretend signed-in person. ?as=alice|bob|carol
const people={alice:{uid:"u-alice",email:"hendra@example.com",displayName:"Hendra"},bob:{uid:"u-bob",email:"ali@example.com",displayName:"Ali"},carol:{uid:"u-carol",email:"rina@example.com",displayName:"Rina"}};
export async function requireUser(){return people[new URLSearchParams(location.search).get("as")||"alice"]}
export function showSignedInUser(u,{nameEl}={}){if(nameEl)nameEl.textContent=u.displayName}
