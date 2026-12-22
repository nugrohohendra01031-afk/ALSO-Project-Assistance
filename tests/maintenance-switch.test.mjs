// Maintenance pause: one switch, kept the same in the page code and the database rules.
// While it is on, only team accounts can read or write; everyone else is refused; nothing is deleted.
// Run: npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore --project demo-also-maint "node tests/maintenance-switch.test.mjs"
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { rulesAsWritten, MAINTENANCE_ON, MAINTENANCE_OFF } from './rules-for-tests.mjs';

let pass = 0, fail = 0;
async function t(name, p) { try { await p; pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, String(e.message || e).slice(0, 200)); } }
const check = (c, name, extra = '') => { if (c) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };

// 1. The page switch and the rules switch agree.
const pageSrc = readFileSync(new URL('../assets/js/also-maintenance.js', import.meta.url), 'utf8');
const pageOn = /export const MAINTENANCE = \{ on: (true|false) \}/.exec(pageSrc)?.[1];
const rules = rulesAsWritten();
const rulesOn = rules.includes(MAINTENANCE_ON) ? 'true' : rules.includes(MAINTENANCE_OFF) ? 'false' : undefined;
check(pageOn !== undefined, 'page switch found in assets/js/also-maintenance.js');
check(rulesOn !== undefined, 'rules switch found in firestore.rules');
check(pageOn === rulesOn, 'page and rules switches agree', `page on:${pageOn}, rules maintenanceOn() ${rulesOn}`);
check(!/@[a-z0-9-]+\.[a-z]/i.test(rules.slice(rules.indexOf('maintenanceTeam'), rules.indexOf('function onTeam'))), 'no plain email address in the team list');

// 2. With the pause on, only the team gets through. A test address stands in for the real team list.
const hash = e => createHash('sha256').update(e).digest('hex');
const pausedRules = rules.replace(MAINTENANCE_OFF, MAINTENANCE_ON)
  .replace(/function maintenanceTeam\(\) \{[\s\S]*?\n    \}/, `function maintenanceTeam() {\n      return ['${hash('team@example.com')}'];\n    }`);
const env = await initializeTestEnvironment({ projectId: 'demo-also-maint', firestore: { host: '127.0.0.1', port: 8085, rules: pausedRules } });
const tok = (email, v = true) => ({ email, email_verified: v });
const team = env.authenticatedContext('team1', tok('Team@Example.com')).firestore();
const teamUnconfirmed = env.authenticatedContext('team2', tok('team@example.com', false)).firestore();
const other = env.authenticatedContext('alice', tok('alice@x.com')).firestore();
const visitor = env.unauthenticatedContext().firestore();
await env.withSecurityRulesDisabled(async c => {
  const db = c.firestore();
  await setDoc(doc(db, 'projects/p1'), { name: 'Kept', ownerUid: 'alice', createdBy: 'alice', roles: { alice: 'owner', team1: 'member' }, memberUids: ['alice', 'team1'] });
});
await t('team account may use the app (access check)', assertSucceeds(getDoc(doc(team, 'maintenance/access'))));
await t('team account reads its project', assertSucceeds(getDoc(doc(team, 'projects/p1'))));
await t('team account writes its online status', assertSucceeds(setDoc(doc(team, 'presence/team1'), { online: true, lastSeen: serverTimestamp() })));
await t('team account creates a project', assertSucceeds(setDoc(doc(team, 'projects/p2'), { name: 'Test', ownerUid: 'team1', createdBy: 'team1', roles: { team1: 'owner' }, memberUids: ['team1'] })));
await t('team address without a confirmed email is refused', assertFails(getDoc(doc(teamUnconfirmed, 'maintenance/access'))));
await t('other account is refused the access check', assertFails(getDoc(doc(other, 'maintenance/access'))));
await t('other account cannot read its own project', assertFails(getDoc(doc(other, 'projects/p1'))));
await t('other account cannot write its online status', assertFails(setDoc(doc(other, 'presence/alice'), { online: true, lastSeen: serverTimestamp() })));
await t('other account cannot create a project', assertFails(setDoc(doc(other, 'projects/p3'), { name: 'X', ownerUid: 'alice', createdBy: 'alice', roles: { alice: 'owner' }, memberUids: ['alice'] })));
await t('signed-out visitor is refused', assertFails(getDoc(doc(visitor, 'maintenance/access'))));
await env.withSecurityRulesDisabled(async c => {
  const s = await getDoc(doc(c.firestore(), 'projects/p1'));
  check(s.exists() && s.data().name === 'Kept', 'paused project data is kept as it was');
});

// 3. With the pause off, the same account works again.
await env.cleanup();
const env2 = await initializeTestEnvironment({ projectId: 'demo-also-maint', firestore: { host: '127.0.0.1', port: 8085, rules: pausedRules.replace(MAINTENANCE_ON, MAINTENANCE_OFF) } });
await t('after reopening, the other account reads its project again', assertSucceeds(getDoc(doc(env2.authenticatedContext('alice', tok('alice@x.com')).firestore(), 'projects/p1'))));
await env2.cleanup();

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
