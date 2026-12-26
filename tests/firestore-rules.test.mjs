import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { openRules } from './rules-for-tests.mjs';
import { doc, setDoc, getDoc, updateDoc, deleteDoc, collection, query, where, getDocs, collectionGroup, writeBatch, arrayUnion, arrayRemove, deleteField, serverTimestamp } from 'firebase/firestore';
const env = await initializeTestEnvironment({ projectId: 'demo-also', firestore: { host: '127.0.0.1', port: 8085, rules: openRules() } });
const tok = (email, v=true) => ({ email, email_verified: v });
const A = env.authenticatedContext('alice', tok('alice@x.com')).firestore();
const B = env.authenticatedContext('bob', tok('bob@x.com')).firestore();
const C = env.authenticatedContext('carol', tok('carol@x.com')).firestore();
const Cu = env.authenticatedContext('carol2', tok('carol@x.com', false)).firestore();
const D = env.authenticatedContext('dave', tok('Dave@X.com')).firestore();
let pass=0, fail=0;
async function t(name, p){ try{ await p; pass++; console.log('PASS', name);}catch(e){ fail++; console.log('FAIL', name, e.message?.slice(0,200)); } }
const ok = p => assertSucceeds(p), no = p => assertFails(p);
// userEmails
await t('own email card', ok(setDoc(doc(A,'userEmails/alice@x.com'),{uid:'alice',email:'alice@x.com',name:'Alice'})));
await t('cannot claim other email', no(setDoc(doc(A,'userEmails/bob@x.com'),{uid:'alice',email:'bob@x.com',name:'x'})));
await t('unverified cannot write card', no(setDoc(doc(Cu,'userEmails/carol@x.com'),{uid:'carol2',email:'carol@x.com',name:'x'})));
await ok(setDoc(doc(B,'userEmails/bob@x.com'),{uid:'bob',email:'bob@x.com',name:'Bob'}));
await t('get by email', ok(getDoc(doc(B,'userEmails/alice@x.com'))));
await t('cannot list emails', no(getDocs(collection(B,'userEmails'))));
// online status
await t('own online status', ok(setDoc(doc(A,'presence/alice'),{online:true,lastSeen:serverTimestamp()})));
await t('unconfirmed account can write its own status', ok(setDoc(doc(Cu,'presence/carol2'),{online:false,lastSeen:serverTimestamp()})));
await t('cannot write someone else\'s status', no(setDoc(doc(B,'presence/alice'),{online:false,lastSeen:serverTimestamp()})));
await t('status with a made-up time is refused', no(setDoc(doc(A,'presence/alice'),{online:true,lastSeen:new Date(2030,0,1)})));
await t('status with extra fields is refused', no(setDoc(doc(A,'presence/alice'),{online:true,lastSeen:serverTimestamp(),email:'a@x.com'})));
await t('signed-in user reads one status', ok(getDoc(doc(B,'presence/alice'))));
await t('nobody can list everyone\'s status', no(getDocs(collection(B,'presence'))));
await t('signed-out visitor cannot read a status', no(getDoc(doc(env.unauthenticatedContext().firestore(),'presence/alice'))));
// contacts
const pair='alice_bob';
await t('bob cannot request as alice', no(setDoc(doc(B,'contacts/'+pair),{users:['alice','bob'],requestedBy:'alice',requestedTo:'bob',status:'pending',info:{}})));
await t('cannot create accepted', no(setDoc(doc(A,'contacts/'+pair),{users:['alice','bob'],requestedBy:'alice',requestedTo:'bob',status:'accepted',info:{}})));
await t('wrong pair id', no(setDoc(doc(A,'contacts/bob_alice'),{users:['bob','alice'],requestedBy:'alice',requestedTo:'bob',status:'pending',info:{}})));
await t('alice requests bob', ok(setDoc(doc(A,'contacts/'+pair),{users:['alice','bob'],requestedBy:'alice',requestedTo:'bob',status:'pending',info:{alice:{name:'Alice',email:'alice@x.com'},bob:{name:'Bob',email:'bob@x.com'}}})));
await t('carol cannot read', no(getDoc(doc(C,'contacts/'+pair))));
await t('alice cannot accept own', no(updateDoc(doc(A,'contacts/'+pair),{status:'accepted'})));
await t('bob lists his contacts', ok(getDocs(query(collection(B,'contacts'),where('users','array-contains','bob')))));
await t('bob accepts', ok(updateDoc(doc(B,'contacts/'+pair),{status:'accepted','info.bob':{name:'Bobby',email:'bob@x.com'}})));
// projects
const P='p1';
await t('create project as other owner fails', no(setDoc(doc(A,'projects/'+P),{name:'X',ownerUid:'bob',createdBy:'alice',roles:{bob:'owner'},memberUids:['bob']})));
await t('create with extra member fails', no(setDoc(doc(A,'projects/'+P),{name:'X',ownerUid:'alice',createdBy:'alice',roles:{alice:'owner',bob:'member'},memberUids:['alice','bob']})));
await t('alice creates project', ok(setDoc(doc(A,'projects/'+P),{name:'X',ownerUid:'alice',createdBy:'alice',roles:{alice:'owner'},memberUids:['alice'],memberInfo:{alice:{name:'Alice',email:'alice@x.com'}}})));
await t('bob cannot read', no(getDoc(doc(B,'projects/'+P))));
await t('carol (not contact) cannot be added', no(updateDoc(doc(A,'projects/'+P),{'roles.carol':'member',memberUids:arrayUnion('carol'),lastAddedUid:'carol'})));
await t('add contact without lastAddedUid fails', no(updateDoc(doc(A,'projects/'+P),{'roles.bob':'member',memberUids:arrayUnion('bob')})));
await t('cannot add contact as owner', no(updateDoc(doc(A,'projects/'+P),{'roles.bob':'owner',memberUids:arrayUnion('bob'),lastAddedUid:'bob'})));
await t('alice adds contact bob', ok(updateDoc(doc(A,'projects/'+P),{'roles.bob':'member',memberUids:arrayUnion('bob'),lastAddedUid:'bob','memberInfo.bob':{name:'Bob',email:'bob@x.com'}})));
await t('bob reads project', ok(getDoc(doc(B,'projects/'+P))));
await t('bob lists his projects', ok(getDocs(query(collection(B,'projects'),where('memberUids','array-contains','bob')))));
await t('member cannot rename', no(updateDoc(doc(B,'projects/'+P),{name:'Y'})));
await t('member cannot promote self', no(updateDoc(doc(B,'projects/'+P),{'roles.bob':'admin'})));
await t('member cannot invite', no(setDoc(doc(B,'projects/'+P+'/invites/carol@x.com'),{email:'carol@x.com',projectId:P,role:'member',invitedBy:'bob'})));
await t('owner invites carol', ok(setDoc(doc(A,'projects/'+P+'/invites/carol@x.com'),{email:'carol@x.com',projectId:P,projectName:'X',role:'viewer',invitedBy:'alice'})));
await t('cannot invite as owner role', no(setDoc(doc(A,'projects/'+P+'/invites/eve@x.com'),{email:'eve@x.com',projectId:P,role:'owner',invitedBy:'alice'})));
await t('uppercase invite id fails', no(setDoc(doc(A,'projects/'+P+'/invites/Eve@x.com'),{email:'Eve@x.com',projectId:P,role:'member',invitedBy:'alice'})));
await t('carol sees her invites', ok(getDocs(query(collectionGroup(C,'invites'),where('email','==','carol@x.com')))));
await t('bob cannot list carol invites', no(getDocs(query(collectionGroup(B,'invites'),where('email','==','carol@x.com')))));
await t('unverified carol cannot read invite', no(getDocs(query(collectionGroup(Cu,'invites'),where('email','==','carol@x.com')))));
await t('unverified carol cannot join', no(updateDoc(doc(Cu,'projects/'+P),{'roles.carol2':'viewer',memberUids:arrayUnion('carol2')})));
await t('carol cannot join with higher role', no(updateDoc(doc(C,'projects/'+P),{'roles.carol':'admin',memberUids:arrayUnion('carol')})));
await t('carol cannot rename while joining', no(updateDoc(doc(C,'projects/'+P),{'roles.carol':'viewer',memberUids:arrayUnion('carol'),name:'hack'})));
{ const b=writeBatch(C); b.update(doc(C,'projects/'+P),{'roles.carol':'viewer',memberUids:arrayUnion('carol'),'memberInfo.carol':{name:'Carol',email:'carol@x.com'}}); b.delete(doc(C,'projects/'+P+'/invites/carol@x.com'));
  await t('carol accepts invite (batch)', ok(b.commit())); }
await t('dave (no invite) cannot join', no(updateDoc(doc(D,'projects/'+P),{'roles.dave':'member',memberUids:arrayUnion('dave')})));
await t('owner promotes bob to admin', ok(updateDoc(doc(A,'projects/'+P),{'roles.bob':'admin'})));
await t('admin cannot demote owner', no(updateDoc(doc(B,'projects/'+P),{'roles.alice':'member'})));
await t('admin cannot make second owner', no(updateDoc(doc(B,'projects/'+P),{'roles.carol':'owner'})));
await t('admin cannot change ownerUid', no(updateDoc(doc(B,'projects/'+P),{ownerUid:'bob','roles.bob':'owner','roles.alice':'admin'})));
await t('admin renames', ok(updateDoc(doc(B,'projects/'+P),{name:'Renamed'})));
await t('admin kicks carol', ok(updateDoc(doc(B,'projects/'+P),{'roles.carol':deleteField(),memberUids:arrayRemove('carol'),'memberInfo.carol':deleteField()})));
await t('kick leaving memberUids stale fails', no(updateDoc(doc(B,'projects/'+P),{'roles.alice':deleteField()})));
await t('owner cannot leave', no(updateDoc(doc(A,'projects/'+P),{'roles.alice':deleteField(),memberUids:arrayRemove('alice')})));
await t('bob leaves', ok(updateDoc(doc(B,'projects/'+P),{'roles.bob':deleteField(),memberUids:arrayRemove('bob'),'memberInfo.bob':deleteField()})));
await t('bob cannot read after leaving', no(getDoc(doc(B,'projects/'+P))));
await t('owner lists invites', ok(getDocs(collection(A,'projects/'+P+'/invites'))));
await t('bob cannot delete project', no(deleteDoc(doc(B,'projects/'+P))));
await t('either side removes contact', ok(deleteDoc(doc(A,'contacts/'+pair))));
await t('owner deletes project', ok(deleteDoc(doc(A,'projects/'+P))));

// ---- Owner-only Project Archiving (ISO 19650 reason, member notice + auto-removal, unarchive & trash) ----
const PA = 'proj_archive_test';
await t('alice creates project for archiving tests', ok(setDoc(doc(A,'projects/'+PA),{
  name:'Bridge DED',ownerUid:'alice',createdBy:'alice',roles:{alice:'owner'},memberUids:['alice'],memberInfo:{alice:{name:'Alice',email:'alice@x.com'}}
})));
// Re-establish alice-bob contact and add bob (admin) + carol (viewer via invite)
await setDoc(doc(A,'contacts/alice_bob'),{users:['alice','bob'],requestedBy:'alice',requestedTo:'bob',status:'pending',info:{}});
await updateDoc(doc(B,'contacts/alice_bob'),{status:'accepted'});
await updateDoc(doc(A,'projects/'+PA),{'roles.bob':'admin',memberUids:arrayUnion('bob'),lastAddedUid:'bob','memberInfo.bob':{name:'Bob',email:'bob@x.com'}});
await setDoc(doc(A,'projects/'+PA+'/invites/carol@x.com'),{email:'carol@x.com',projectId:PA,projectName:'Bridge DED',role:'viewer',invitedBy:'alice'});
{ const b=writeBatch(C); b.update(doc(C,'projects/'+PA),{'roles.carol':'viewer',memberUids:arrayUnion('carol'),'memberInfo.carol':{name:'Carol',email:'carol@x.com'}}); b.delete(doc(C,'projects/'+PA+'/invites/carol@x.com')); await b.commit(); }
await t('admin (bob) cannot send a project archive notice', no(setDoc(doc(B,'inbox/carol/items/'+PA+'_archive'),{
  kind:'archive',projectId:PA,projectName:'Bridge DED',channel:'archive',fromUid:'bob',fromName:'Bob',text:'Archived',link:'',read:false,at:serverTimestamp()
})));
await t('admin (bob) cannot archive the project', no(updateDoc(doc(B,'projects/'+PA),{
  archived:true,archiveReason:'completed',archiveNote:'',archivedBy:'bob',archivedAt:serverTimestamp(),
  roles:{alice:'owner'},memberUids:['alice'],memberInfo:{alice:{name:'Alice',email:'alice@x.com'}}
})));
await t('owner sends reason-specific archive notices to all members (including viewers) before archiving', ok(Promise.all([
  setDoc(doc(A,'inbox/bob/items/'+PA+'_archive'),{kind:'archive',projectId:PA,projectName:'Bridge DED',channel:'archive',fromUid:'alice',fromName:'Alice',text:'Project "Bridge DED" has been archived as Completed / Handover.',link:'',read:false,at:serverTimestamp()}),
  setDoc(doc(A,'inbox/carol/items/'+PA+'_archive'),{kind:'archive',projectId:PA,projectName:'Bridge DED',channel:'archive',fromUid:'alice',fromName:'Alice',text:'Project "Bridge DED" has been archived as Completed / Handover.',link:'',read:false,at:serverTimestamp()})
])));
await t('owner archives project with ISO 19650 reason, automatically kicking all non-owner members', ok(updateDoc(doc(A,'projects/'+PA),{
  archived:true,archiveReason:'completed',archiveNote:'Handover BA signed',archivedBy:'alice',archivedAt:serverTimestamp(),
  archivedMembers:{roles:{bob:'admin',carol:'viewer'},memberInfo:{bob:{name:'Bob',email:'bob@x.com'},carol:{name:'Carol',email:'carol@x.com'}}},
  roles:{alice:'owner'},memberUids:['alice'],memberInfo:{alice:{name:'Alice',email:'alice@x.com'}}
})));
await t('archived member (bob) immediately loses read access to the project', no(getDoc(doc(B,'projects/'+PA))));
await t('archived viewer (carol) immediately loses read access to the project', no(getDoc(doc(C,'projects/'+PA))));
await t('owner cannot inject an arbitrary stranger (dave) while unarchiving', no(updateDoc(doc(A,'projects/'+PA),{
  archived:false,roles:{alice:'owner',dave:'member'},memberUids:['alice','dave'],memberInfo:{alice:{name:'Alice',email:'alice@x.com'},dave:{name:'Dave',email:'dave@x.com'}}
})));
await t('owner unarchives project and restores saved former members cleanly', ok(updateDoc(doc(A,'projects/'+PA),{
  archived:false,archiveReason:deleteField(),archiveNote:deleteField(),archivedBy:deleteField(),archivedAt:deleteField(),
  roles:{alice:'owner',bob:'admin'},memberUids:['alice','bob'],memberInfo:{alice:{name:'Alice',email:'alice@x.com'},bob:{name:'Bob',email:'bob@x.com'}}
})));
await t('restored member (bob) can read the unarchived project again', ok(getDoc(doc(B,'projects/'+PA))));
// Re-archiving a previously unarchived project overwrites the existing _archive inbox item cleanly and blocks stale invites from joining
await setDoc(doc(A,'projects/'+PA+'/invites/dave@x.com'),{email:'dave@x.com',projectId:PA,projectName:'Bridge DED',role:'member',invitedBy:'alice'});
await t('owner can send a second archive notice to bob (overwrite existing _archive inbox doc)', ok(
  setDoc(doc(A,'inbox/bob/items/'+PA+'_archive'),{kind:'archive',projectId:PA,projectName:'Bridge DED',channel:'archive',fromUid:'alice',fromName:'Alice',text:'Project "Bridge DED" has been archived again.',link:'',read:false,at:serverTimestamp()})
));
await t('owner re-archives project cleanly', ok(updateDoc(doc(A,'projects/'+PA),{
  archived:true,archiveReason:'cancelled',archiveNote:'Superseded',archivedBy:'alice',archivedAt:serverTimestamp(),
  archivedMembers:{roles:{bob:'admin'},memberInfo:{bob:{name:'Bob',email:'bob@x.com'}}},
  roles:{alice:'owner'},memberUids:['alice'],memberInfo:{alice:{name:'Alice',email:'alice@x.com'}}
})));
await t('stale invitee (dave) cannot join an archived project', no(updateDoc(doc(D,'projects/'+PA),{
  'roles.dave':'member',memberUids:arrayUnion('dave'),'memberInfo.dave':{name:'Dave',email:'dave@x.com'},updatedAt:serverTimestamp()
})));
await t('owner deletes the project', ok(deleteDoc(doc(A,'projects/'+PA))));

// ---- Direct Self-Leave (any non-owner member leaves without Owner approval) ----
const PL = 'proj_self_leave_test';
await setDoc(doc(A,'projects/'+PL),{
  name:'Foundation Package',ownerUid:'alice',createdBy:'alice',roles:{alice:'owner'},memberUids:['alice'],memberInfo:{alice:{name:'Alice',email:'alice@x.com'}}
});
await updateDoc(doc(A,'projects/'+PL),{'roles.bob':'member',memberUids:arrayUnion('bob'),lastAddedUid:'bob','memberInfo.bob':{name:'Bob',email:'bob@x.com'}});
await setDoc(doc(A,'projects/'+PL+'/invites/carol@x.com'),{email:'carol@x.com',projectId:PL,projectName:'Foundation Package',role:'viewer',invitedBy:'alice'});
{ const b=writeBatch(C); b.update(doc(C,'projects/'+PL),{'roles.carol':'viewer',memberUids:arrayUnion('carol'),'memberInfo.carol':{name:'Carol',email:'carol@x.com'}}); b.delete(doc(C,'projects/'+PL+'/invites/carol@x.com')); await b.commit(); }
await t('member (bob) cannot remove another member (carol) while leaving', no(updateDoc(doc(B,'projects/'+PL),{
  'roles.bob':deleteField(),'roles.carol':deleteField(),memberUids:arrayRemove('bob','carol'),'memberInfo.bob':deleteField(),'memberInfo.carol':deleteField(),updatedAt:serverTimestamp()
})));
await t('member (bob) cannot rename the project while leaving', no(updateDoc(doc(B,'projects/'+PL),{
  name:'Hacked','roles.bob':deleteField(),memberUids:arrayRemove('bob'),'memberInfo.bob':deleteField(),updatedAt:serverTimestamp()
})));
await t('member (bob) cannot change carol\'s role while leaving', no(updateDoc(doc(B,'projects/'+PL),{
  'roles.bob':deleteField(),'roles.carol':'admin',memberUids:arrayRemove('bob'),'memberInfo.bob':deleteField(),updatedAt:serverTimestamp()
})));
await t('member (bob) cannot send a leave notice to a non-owner (carol)', no(setDoc(doc(B,'inbox/carol/items/'+PL+'_leave_bob'),{
  kind:'leave',projectId:PL,projectName:'Foundation Package',channel:'members',fromUid:'bob',fromName:'Bob',text:'Bob left.',link:'',read:false,at:serverTimestamp()
})));
await t('member (bob) sends leave notice to owner before self-leaving', ok(setDoc(doc(B,'inbox/alice/items/'+PL+'_leave_bob'),{
  kind:'leave',projectId:PL,projectName:'Foundation Package',channel:'members',fromUid:'bob',fromName:'Bob',text:'Bob left project "Foundation Package".',link:'',read:false,at:serverTimestamp()
})));
await t('regular member (bob) leaves directly without Owner approval', ok(updateDoc(doc(B,'projects/'+PL),{
  'roles.bob':deleteField(),memberUids:arrayRemove('bob'),'memberInfo.bob':deleteField(),updatedAt:serverTimestamp()
})));
await t('bob immediately loses read access after self-leaving', no(getDoc(doc(B,'projects/'+PL))));
await t('viewer (carol) sends leave notice to owner and leaves directly', ok(Promise.all([
  setDoc(doc(C,'inbox/alice/items/'+PL+'_leave_carol'),{kind:'leave',projectId:PL,projectName:'Foundation Package',channel:'members',fromUid:'carol',fromName:'Carol',text:'Carol left.',link:'',read:false,at:serverTimestamp()}),
  updateDoc(doc(C,'projects/'+PL),{'roles.carol':deleteField(),memberUids:arrayRemove('carol'),'memberInfo.carol':deleteField(),updatedAt:serverTimestamp()})
])));
await t('viewer (carol) immediately loses read access after self-leaving', no(getDoc(doc(C,'projects/'+PL))));
await t('owner still cannot self-leave their own project', no(updateDoc(doc(A,'projects/'+PL),{
  'roles.alice':deleteField(),memberUids:arrayRemove('alice'),'memberInfo.alice':deleteField(),updatedAt:serverTimestamp()
})));
await ok(deleteDoc(doc(A,'projects/'+PL)));

// ---- User Profiles & Self-Profile Teammate Sync ----
const samplePhoto = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
await t('alice writes her own userProfile with avatar photo and About Me', ok(setDoc(doc(A,'userProfiles/alice'),{
  name:'Alice Wijaya',title:'Principal Structural Engineer',company:'ALSO Engineers',about:'Foundation and seismic engineering.',photo:samplePhoto,updatedAt:serverTimestamp()
})));
await t('bob reads alice\'s userProfile by uid', ok(getDoc(doc(B,'userProfiles/alice'))));
await t('nobody can list all userProfiles', no(getDocs(collection(B,'userProfiles'))));
await t('bob cannot overwrite alice\'s userProfile', no(setDoc(doc(B,'userProfiles/alice'),{
  name:'Hacked',title:'',company:'',about:'',photo:'',updatedAt:serverTimestamp()
})));
await t('invalid photo URL (javascript:) in userProfile is rejected', no(setDoc(doc(A,'userProfiles/alice'),{
  name:'Alice',title:'',company:'',about:'',photo:'javascript:alert(1)',updatedAt:serverTimestamp()
})));
await t('alice updates userEmails card with title, company, and photo', ok(setDoc(doc(A,'userEmails/alice@x.com'),{
  uid:'alice',email:'alice@x.com',name:'Alice Wijaya',title:'Principal Structural Engineer',company:'ALSO Engineers',photo:samplePhoto,updatedAt:serverTimestamp()
})));
const PP = 'proj_profile_sync_test';
await setDoc(doc(A,'projects/'+PP),{
  name:'Tower B',ownerUid:'alice',createdBy:'alice',roles:{alice:'owner'},memberUids:['alice'],memberInfo:{alice:{name:'Alice',email:'alice@x.com'}}
});
await updateDoc(doc(A,'projects/'+PP),{'roles.bob':'member',memberUids:arrayUnion('bob'),lastAddedUid:'bob','memberInfo.bob':{name:'Bob',email:'bob@x.com'}});
await t('member (bob) syncs own profile (name, title, company, about, photo) into active project memberInfo', ok(updateDoc(doc(B,'projects/'+PP),{
  'memberInfo.bob':{name:'Bob Santoso',email:'bob@x.com',title:'Civil Drafter',company:'ALSO Team',about:'BIM & rebar detailing.',photo:samplePhoto},updatedAt:serverTimestamp()
})));
await t('member (bob) cannot overwrite alice\'s memberInfo while syncing profile', no(updateDoc(doc(B,'projects/'+PP),{
  'memberInfo.alice':{name:'Spoofed',email:'alice@x.com',title:'',company:'',about:'',photo:''},updatedAt:serverTimestamp()
})));
await t('member (bob) cannot rename project while syncing profile', no(updateDoc(doc(B,'projects/'+PP),{
  name:'Hijacked','memberInfo.bob':{name:'Bob',email:'bob@x.com',title:'',company:'',about:'',photo:''},updatedAt:serverTimestamp()
})));
await t('member (bob) cannot write invalid photo into memberInfo', no(updateDoc(doc(B,'projects/'+PP),{
  'memberInfo.bob':{name:'Bob',email:'bob@x.com',title:'',company:'',about:'',photo:'http://insecure.example/x.png'},updatedAt:serverTimestamp()
})));
await ok(deleteDoc(doc(A,'projects/'+PP)));

// ---- Project Overview Phase 1: Configurable Milestones ----
const PM = 'proj_milestones_test';
await setDoc(doc(A,'projects/'+PM),{
  name:'SR Merangin',ownerUid:'alice',createdBy:'alice',roles:{alice:'owner'},memberUids:['alice'],memberInfo:{alice:{name:'Alice',email:'alice@x.com'}}
});
await updateDoc(doc(A,'projects/'+PM),{'roles.bob':'admin',memberUids:arrayUnion('bob'),lastAddedUid:'bob','memberInfo.bob':{name:'Bob',email:'bob@x.com'}});
await setDoc(doc(A,'projects/'+PM+'/invites/carol@x.com'),{email:'carol@x.com',projectId:PM,projectName:'SR Merangin',role:'viewer',invitedBy:'alice'});
{ const b=writeBatch(C); b.update(doc(C,'projects/'+PM),{'roles.carol':'viewer',memberUids:arrayUnion('carol'),'memberInfo.carol':{name:'Carol',email:'carol@x.com'}}); b.delete(doc(C,'projects/'+PM+'/invites/carol@x.com')); await b.commit(); }
const msRec = (uid, x={}) => ({
  title:'Detailed Engineering Design',displayOrder:0,status:'in_progress',plannedDate:'2026-12-30',completedAt:'',summary:'Foundation drawings underway.',isPublished:false,
  createdBy:uid,createdAt:serverTimestamp(),updatedBy:uid,updatedAt:serverTimestamp(),...x
});
await t('owner creates a published milestone', ok(setDoc(doc(A,'projects/'+PM+'/milestones/m1'), msRec('alice',{isPublished:true,publishedBy:'alice',publishedAt:serverTimestamp()}))));
await t('admin creates an unpublished draft milestone', ok(setDoc(doc(B,'projects/'+PM+'/milestones/m2'), msRec('bob',{title:'Procurement',displayOrder:1,isPublished:false}))));
await t('admin cannot create a Client-published milestone', no(setDoc(doc(B,'projects/'+PM+'/milestones/m3'), msRec('bob',{title:'Handover',displayOrder:2,isPublished:true,publishedBy:'bob',publishedAt:serverTimestamp()}))));
await t('admin cannot publish an unpublished draft milestone', no(updateDoc(doc(B,'projects/'+PM+'/milestones/m2'),{isPublished:true,publishedBy:'bob',publishedAt:serverTimestamp(),updatedBy:'bob',updatedAt:serverTimestamp()})));
await t('admin cannot edit an owner-published milestone', no(updateDoc(doc(B,'projects/'+PM+'/milestones/m1'),{title:'Tampered',updatedBy:'bob',updatedAt:serverTimestamp()})));
await t('admin cannot delete an owner-published milestone', no(deleteDoc(doc(B,'projects/'+PM+'/milestones/m1'))));
await t('admin updates and deletes own unpublished draft milestone', ok(updateDoc(doc(B,'projects/'+PM+'/milestones/m2'),{status:'on_hold',updatedBy:'bob',updatedAt:serverTimestamp()})));
await t('admin deletes unpublished draft milestone', ok(deleteDoc(doc(B,'projects/'+PM+'/milestones/m2'))));
await t('viewer (carol) reads project milestones', ok(getDocs(collection(C,'projects/'+PM+'/milestones'))));
await t('viewer (carol) cannot create a milestone', no(setDoc(doc(C,'projects/'+PM+'/milestones/m4'), msRec('carol',{title:'Viewer hack'}))));
await t('outsider (dave) cannot read project milestones', no(getDocs(collection(D,'projects/'+PM+'/milestones'))));
await t('extra internal task fields on milestone are rejected (Client-safe schema)', no(setDoc(doc(A,'projects/'+PM+'/milestones/m5'), msRec('alice',{internalNotes:'secret'}))));
await t('owner unpublishes and deletes milestone cleanly', ok(Promise.all([
  updateDoc(doc(A,'projects/'+PM+'/milestones/m1'),{isPublished:false,publishedBy:deleteField(),publishedAt:deleteField(),updatedBy:'alice',updatedAt:serverTimestamp()}),
]).then(()=>deleteDoc(doc(A,'projects/'+PM+'/milestones/m1')))));
await ok(deleteDoc(doc(A,'projects/'+PM)));

// ---- Project Overview Phase 2: External Client Role & Strict Server-Side Isolation ----
const PC = 'proj_client_portal_test';
const E_CLIENT = env.authenticatedContext('erin', tok('erin@x.com')).firestore();
await setDoc(doc(A,'projects/'+PC),{
  name:'Hospital Tower',code:'PRJ-881122',description:'Structural supervision',location:'Jambi',template:'Structural Design',
  ownerUid:'alice',createdBy:'alice',roles:{alice:'owner'},memberUids:['alice'],memberInfo:{alice:{name:'Alice Owner',email:'alice@x.com'}}
});
await updateDoc(doc(A,'projects/'+PC),{'roles.bob':'admin',memberUids:arrayUnion('bob'),lastAddedUid:'bob','memberInfo.bob':{name:'Bob Admin',email:'bob@x.com'}});
await setDoc(doc(A,'projects/'+PC+'/milestones/pub1'), msRec('alice',{title:'Foundation Complete',status:'completed',isPublished:true,publishedBy:'alice',publishedAt:serverTimestamp()}));
await setDoc(doc(A,'projects/'+PC+'/milestones/draft1'), msRec('alice',{title:'Internal Rebar Check',status:'in_progress',isPublished:false}));
await setDoc(doc(A,'projects/'+PC+'/channels/general/messages/m1'),{text:'Internal team message',uid:'alice',name:'Alice',createdAt:serverTimestamp()});
await setDoc(doc(A,'projects/'+PC+'/reports/r1'),{type:'Daily',title:'Internal report',reportDate:'2026-12-27',periodFrom:'',periodTo:'',participants:'',resources:'',activities:'Site work',progress:'',issues:'',authorUid:'alice',authorName:'Alice',createdAt:serverTimestamp()});

await t('owner cannot assign an internal member (bob) as external Client', no(setDoc(doc(A,'projects/'+PC+'/clientPortal/access'),{
  clientUid:'bob',clientEmail:'bob@x.com',clientName:'Bob Admin',status:'active',assignedBy:'alice',assignedAt:serverTimestamp(),updatedAt:serverTimestamp()
})));
await t('admin (bob) cannot assign a Client or write clientPortal/summary', no(setDoc(doc(B,'projects/'+PC+'/clientPortal/access'),{
  clientUid:'dave',clientEmail:'dave@x.com',clientName:'Dave Client',status:'active',assignedBy:'bob',assignedAt:serverTimestamp(),updatedAt:serverTimestamp()
})));
{
  const b = writeBatch(A);
  b.set(doc(A,'projects/'+PC+'/clientPortal/access'),{clientUid:'dave',clientEmail:'dave@x.com',clientName:'Dave Client',status:'active',assignedBy:'alice',assignedAt:serverTimestamp(),updatedAt:serverTimestamp()});
  b.set(doc(A,'projects/'+PC+'/clientPortal/summary'),{projectId:PC,projectName:'Hospital Tower',code:'PRJ-881122',description:'Structural supervision',location:'Jambi',template:'Structural Design',contractPeriod:'2026',clientName:'Health Dept',status:'In Progress',ownerUid:'alice',ownerName:'Alice Owner',ownerPhoto:'',updatedAt:serverTimestamp()});
  b.set(doc(A,'users/dave/clientProjects/'+PC),{projectId:PC,projectName:'Hospital Tower',code:'PRJ-881122',description:'Structural supervision',location:'Jambi',template:'Structural Design',contractPeriod:'2026',status:'In Progress',ownerUid:'alice',ownerName:'Alice Owner',accessStatus:'active',assignedAt:serverTimestamp(),updatedAt:serverTimestamp()});
  await t('owner assigns external Client (dave) atomically', ok(b.commit()));
}
await t('assigned Client (dave) reads own clientProjects portfolio index', ok(getDocs(collection(D,'users/dave/clientProjects'))));
await t('assigned Client (dave) reads sanitized clientPortal/summary', ok(getDoc(doc(D,'projects/'+PC+'/clientPortal/summary'))));
await t('assigned Client (dave) reads published milestones (where isPublished == true)', ok(getDocs(query(collection(D,'projects/'+PC+'/milestones'), where('isPublished','==',true)))));
// Strict Isolation Guarantees (Client MUST BE DENIED on all internal data!)
await t('CLIENT ISOLATION: dave CANNOT read root projects/{pid} doc', no(getDoc(doc(D,'projects/'+PC))));
await t('CLIENT ISOLATION: dave CANNOT read internal #general chat', no(getDocs(collection(D,'projects/'+PC+'/channels/general/messages'))));
await t('CLIENT ISOLATION: dave CANNOT read internal documents register', no(getDocs(collection(D,'projects/'+PC+'/documents'))));
await t('CLIENT ISOLATION: dave CANNOT read internal reports', no(getDocs(collection(D,'projects/'+PC+'/reports'))));
await t('CLIENT ISOLATION: dave CANNOT read internal Drive config', no(getDoc(doc(D,'projects/'+PC+'/drive/config'))));
await t('CLIENT ISOLATION: dave CANNOT read internal invites', no(getDocs(collection(D,'projects/'+PC+'/invites'))));
await t('CLIENT ISOLATION: dave CANNOT read unpublished draft milestone', no(getDoc(doc(D,'projects/'+PC+'/milestones/draft1'))));
await t('CLIENT ISOLATION: dave CANNOT query milestones without isPublished == true filter', no(getDocs(collection(D,'projects/'+PC+'/milestones'))));
await t('CLIENT ISOLATION: dave CANNOT modify clientPortal/summary or milestones', no(updateDoc(doc(D,'projects/'+PC+'/clientPortal/summary'),{projectName:'Tampered',updatedAt:serverTimestamp()})));
await t('OUTSIDER ISOLATION: unassigned erin CANNOT read clientPortal/summary', no(getDoc(doc(E_CLIENT,'projects/'+PC+'/clientPortal/summary'))));
await t('OUTSIDER ISOLATION: unassigned erin CANNOT read published milestones', no(getDocs(query(collection(E_CLIENT,'projects/'+PC+'/milestones'), where('isPublished','==',true)))));
await t('OUTSIDER ISOLATION: unassigned erin CANNOT read dave\'s clientProjects', no(getDocs(collection(E_CLIENT,'users/dave/clientProjects'))));
// Revocation immediately cuts off Client access server-side
{
  const b = writeBatch(A);
  b.set(doc(A,'projects/'+PC+'/clientPortal/access'),{clientUid:'dave',clientEmail:'dave@x.com',clientName:'Dave Client',status:'revoked',assignedBy:'alice',assignedAt:serverTimestamp(),revokedAt:serverTimestamp(),updatedAt:serverTimestamp()});
  b.delete(doc(A,'users/dave/clientProjects/'+PC));
  await t('owner revokes Client (dave) access atomically', ok(b.commit()));
}
await t('revoked Client (dave) immediately loses read access to clientPortal/summary', no(getDoc(doc(D,'projects/'+PC+'/clientPortal/summary'))));
await t('revoked Client (dave) immediately loses read access to published milestones', no(getDocs(query(collection(D,'projects/'+PC+'/milestones'), where('isPublished','==',true)))));
await ok(deleteDoc(doc(A,'projects/'+PC)));
// Contact invitation for someone who signs up later (appInvites)
const E = env.authenticatedContext('erin', tok('erin@x.com')).firestore();
const erinReq={users:['alice','erin'],requestedBy:'alice',requestedTo:'erin',status:'pending',info:{}};
await t('erin cannot make a request from alice without an invitation', no(setDoc(doc(E,'contacts/alice_erin'),erinReq)));
await t('bob cannot write an invitation in alice\'s name', no(setDoc(doc(B,'appInvites/erin@x.com'),{email:'erin@x.com',invitedBy:'alice'})));
await t('alice invites erin by email', ok(setDoc(doc(A,'appInvites/erin@x.com'),{email:'erin@x.com',invitedBy:'alice',inviterName:'Alice'})));
await t('an account whose email is not confirmed yet can invite by email', ok(setDoc(doc(Cu,'appInvites/frank@x.com'),{email:'frank@x.com',invitedBy:'carol2',inviterName:'Carol',inviterEmail:'carol@x.com'})));
await t('an invitation cannot carry extra fields', no(setDoc(doc(A,'appInvites/gina@x.com'),{email:'gina@x.com',invitedBy:'alice',role:'owner'})));
await t('an unconfirmed account cannot read an invitation for its email', no(getDoc(doc(env.authenticatedContext('frank0',tok('frank@x.com',false)).firestore(),'appInvites/frank@x.com'))));
await t('erin reads her invitation', ok(getDoc(doc(E,'appInvites/erin@x.com'))));
await t('bob cannot read erin\'s invitation', no(getDoc(doc(B,'appInvites/erin@x.com'))));
await t('erin cannot fake a request from bob', no(setDoc(doc(E,'contacts/bob_erin'),{users:['bob','erin'],requestedBy:'bob',requestedTo:'erin',status:'pending',info:{}})));
await t('erin creates the pending request from alice', ok(setDoc(doc(E,'contacts/alice_erin'),erinReq)));
await t('erin accepts it', ok(updateDoc(doc(E,'contacts/alice_erin'),{status:'accepted'})));
await t('a request to yourself is refused', no(setDoc(doc(A,'contacts/alice_alice'),{users:['alice','alice'],requestedBy:'alice',requestedTo:'alice',status:'pending',info:{}})));
console.log(`\n${pass} PASS, ${fail} FAIL`);
await env.cleanup(); process.exit(fail?1:0);
