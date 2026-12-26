// Firestore rules for closed-app notification devices (pushDevices/{uid}/devices/{deviceId}, assets/js/also-push.js).
// Run: firebase emulators:exec --only firestore "node tests/push-rules.test.mjs"
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, deleteDoc, collection, serverTimestamp, Timestamp } from 'firebase/firestore';
import { openRules, rulesAsWritten, MAINTENANCE_ON, MAINTENANCE_OFF } from './rules-for-tests.mjs';
let pass=0,fail=0;const t=(n,c,extra='')=>{if(c){pass++;console.log('PASS',n,extra)}else{fail++;console.log('FAIL',n,extra)}};
const ok=async p=>{try{await p;return true}catch(e){console.log('   ',e.code||e.message);return false}};
const denied=async p=>{try{await p;return false}catch(e){return /permission/i.test(e.code||e.message)}};
const env=await initializeTestEnvironment({projectId:'demo-also-push',firestore:{host:'127.0.0.1',port:8085,rules:openRules()}});
await env.clearFirestore();
const me=env.authenticatedContext('alice').firestore(),other=env.authenticatedContext('bob').firestore(),anon=env.unauthenticatedContext().firestore();
const DEV='0123456789abcdef0123456789abcdef',TOKEN='f'.repeat(40)+':APA91b'+'x'.repeat(100);
const rec=(x={})=>({token:TOKEN,lang:'en',platform:'android',updatedAt:serverTimestamp(),...x});
const ref=(db,uid='alice',id=DEV)=>doc(db,'pushDevices',uid,'devices',id);
t('you can register your own device',await ok(setDoc(ref(me),rec())));
t('you can refresh it (new address, language)',await ok(setDoc(ref(me),rec({token:TOKEN+'2',lang:'id',platform:'windows'}))));
t('you can read your own devices',await ok(getDocs(collection(me,'pushDevices','alice','devices'))));
t('nobody else can read your devices',await denied(getDoc(ref(other))));
t('nobody else can list your devices',await denied(getDocs(collection(other,'pushDevices','alice','devices'))));
t('nobody else can register a device for you',await denied(setDoc(ref(other,'alice','fedcba9876543210'),rec())));
t('signed-out visitors cannot write',await denied(setDoc(ref(anon,'alice','fedcba9876543210'),rec())));
t('no extra fields',await denied(setDoc(ref(me),rec({email:'a@b.c'}))));
t('all fields are needed',await denied(setDoc(ref(me),{token:TOKEN,lang:'en',updatedAt:serverTimestamp()})));
t('the address must look like one (not empty)',await denied(setDoc(ref(me),rec({token:'short'}))));
t('only English or Indonesian',await denied(setDoc(ref(me),rec({lang:'fr'}))));
t('only known kinds of device',await denied(setDoc(ref(me),rec({platform:'toaster'}))));
t('the time must be the server time',await denied(setDoc(ref(me),rec({updatedAt:Timestamp.fromMillis(Date.now()-864e5)}))));
t('the device id must be a plain id',await denied(setDoc(ref(me,'alice','a b'),rec())));
t('nobody else can delete your device',await denied(deleteDoc(ref(other))));
t('you can remove your device (signing out, turning off)',await ok(deleteDoc(ref(me))));
await env.cleanup();
// With the maintenance pause on, accounts outside the team are refused here too.
const env2=await initializeTestEnvironment({projectId:'demo-also-push2',firestore:{host:'127.0.0.1',port:8085,rules:rulesAsWritten().replace(MAINTENANCE_OFF,MAINTENANCE_ON)}});
const outsider=env2.authenticatedContext('carol',{email:'carol@x.test',email_verified:true}).firestore();
t('during the pause an account outside the team cannot register a device',await denied(setDoc(doc(outsider,'pushDevices','carol','devices',DEV),rec())));
await env2.cleanup();
console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail?1:0);
