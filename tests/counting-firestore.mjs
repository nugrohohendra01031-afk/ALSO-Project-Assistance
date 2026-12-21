// Wraps the Firestore SDK and counts billed operations the way Firestore bills them:
// a listener pays one read per document it receives from the server (first answer and every later
// change), with a minimum of one read for an empty first answer; getDoc 1; getDocs max(1, docs).
import * as R from 'firebase/firestore';
export * from 'firebase/firestore';
export const usage={reads:0,writes:0,deletes:0,log:[]};
export function resetUsage(){usage.reads=0;usage.writes=0;usage.deletes=0;usage.log=[]}
const add=(k,n,what)=>{usage[k]+=n;usage.log.push([k,n,what])};
const label=r=>r?.path||r?._query?.path?.segments?.join('/')||r?._path?.segments?.join('/')||'query';
export function onSnapshot(ref,...args){
  let first=true;const what=label(ref);
  const wrap=cb=>snap=>{
    if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites){
      if(typeof snap.docChanges==='function'){
        const n=snap.docChanges().filter(c=>c.type!=='removed').length;
        add('reads',first&&n===0?1:n,what);
      }else add('reads',1,what);
      first=false;
    }
    return cb(snap);
  };
  if(typeof args[0]==='function')args[0]=wrap(args[0]);
  return R.onSnapshot(ref,...args);
}
export async function getDoc(ref){const s=await R.getDoc(ref);add('reads',1,label(ref));return s}
export async function getDocs(q){const s=await R.getDocs(q);add('reads',Math.max(1,s.size),label(q));return s}
export async function setDoc(...a){const r=await R.setDoc(...a);add('writes',1,label(a[0]));return r}
export async function updateDoc(...a){const r=await R.updateDoc(...a);add('writes',1,label(a[0]));return r}
export async function addDoc(...a){const r=await R.addDoc(...a);add('writes',1,label(a[0]));return r}
export async function deleteDoc(...a){const r=await R.deleteDoc(...a);add('deletes',1,label(a[0]));return r}
export function writeBatch(db){const b=R.writeBatch(db);let w=0,d=0;
  return {set:(...a)=>{w++;b.set(...a);return this},update:(...a)=>{w++;b.update(...a);return this},delete:(...a)=>{d++;b.delete(...a);return this},
    commit:async()=>{const r=await b.commit();add('writes',w,'batch');add('deletes',d,'batch');return r}};}
