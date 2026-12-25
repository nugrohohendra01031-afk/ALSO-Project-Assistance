// Project chat: who can read, post and delete messages (firestore.rules, projects/{pid}/channels/{ch}/messages).
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { openRules } from './rules-for-tests.mjs';
import { doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, addDoc, collection, query, orderBy, limit, serverTimestamp, Timestamp, arrayRemove, deleteField } from 'firebase/firestore';
const env = await initializeTestEnvironment({ projectId: 'demo-also-chat', firestore: { host: '127.0.0.1', port: 8085, rules: openRules() } });
const tok = email => ({ email, email_verified: true });
const db = uid => env.authenticatedContext(uid, tok(uid + '@x.com')).firestore();
const O = db('owner'), AD = db('admin'), M = db('member'), V = db('viewer'), E = db('eve'), ANON = env.unauthenticatedContext().firestore();
let pass = 0, fail = 0;
async function t(name, p) { try { await p; pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, e.message?.slice(0, 200)); } }
const ok = p => assertSucceeds(p), no = p => assertFails(p);
const P = 'chatp', roles = { owner: 'owner', admin: 'admin', member: 'member', viewer: 'viewer' };
await env.withSecurityRulesDisabled(async ctx => {
  const f = ctx.firestore();
  await setDoc(doc(f, 'projects/' + P), { name: 'Chat test', ownerUid: 'owner', createdBy: 'owner', roles, memberUids: Object.keys(roles), memberInfo: {} });
  await setDoc(doc(f, `projects/${P}/channels/general/messages/seed`), { text: 'seed by member', uid: 'member', name: 'Member', createdAt: Timestamp.now() });
});
const col = (d, ch = 'general') => collection(d, `projects/${P}/channels/${ch}/messages`);
const msg = (uid, text = 'Hello team', extra = {}) => ({ text, uid, name: uid, createdAt: serverTimestamp(), ...extra });
const newest = d => getDocs(query(col(d), orderBy('createdAt', 'desc'), limit(50)));

// reading
for (const [n, d] of [['owner', O], ['admin', AD], ['member', M], ['viewer', V]]) await t(`${n} reads the channel`, ok(newest(d)));
await t('outsider cannot read', no(newest(E)));
await t('signed-out visitor cannot read', no(newest(ANON)));
await t('outsider cannot read one message', no(getDoc(doc(col(E), 'seed'))));
// posting
await t('owner posts', ok(addDoc(col(O), msg('owner'))));
await t('admin posts', ok(addDoc(col(AD), msg('admin'))));
await t('member posts in #ideas', ok(addDoc(col(M, 'ideas'), msg('member'))));
await t('viewer cannot post', no(addDoc(col(V), msg('viewer'))));
await t('outsider cannot post', no(addDoc(col(E), msg('eve'))));
await t('cannot post as someone else', no(addDoc(col(M), msg('owner'))));
await t('cannot post to an unknown channel', no(addDoc(col(M, 'secret'), msg('member'))));
await t('empty message refused', no(addDoc(col(M), msg('member', ''))));
await t('blank message refused', no(addDoc(col(M), msg('member', '  \n '))));
await t('multi-line message accepted', ok(addDoc(col(M), msg('member', 'line one\nline two'))));
await t('message reply with bounded quote accepted', ok(addDoc(col(M), msg('member', 'A reply', { replyTo: { id: 'original-1', authorName: 'Owner', text: 'Please check the drawing.' } }))));
await t('message reply rejects an extra quote field', no(addDoc(col(M), msg('member', 'Bad reply', { replyTo: { id: 'original-2', authorName: 'Owner', text: 'Quoted text', uid: 'owner' } }))));
await t('message reply rejects quote text over 200 characters', no(addDoc(col(M), msg('member', 'Bad reply', { replyTo: { id: 'original-3', authorName: 'Owner', text: 'x'.repeat(201) } }))));
await t('4000 characters accepted', ok(addDoc(col(M), msg('member', 'a'.repeat(4000)))));
await t('4001 characters refused', no(addDoc(col(M), msg('member', 'a'.repeat(4001)))));
await t('backdated time refused', no(addDoc(col(M), msg('member', 'x', { createdAt: Timestamp.fromMillis(Date.now() - 864e5) }))));
await t('extra fields refused', no(addDoc(col(M), msg('member', 'x', { pinned: true }))));
await t('missing name refused', no(addDoc(col(M), { text: 'x', uid: 'member', createdAt: serverTimestamp() })));
// editing and deleting
const mine = await addDoc(col(M), msg('member', 'to edit'));
await t('nobody can edit a message', no(updateDoc(doc(col(M), mine.id), { text: 'changed' })));
await t('owner cannot edit either', no(updateDoc(doc(col(O), mine.id), { text: 'changed' })));
const ownersMsg = await addDoc(col(O), msg('owner', 'owner says'));
await t('member cannot delete the owner\'s message', no(deleteDoc(doc(col(M), ownersMsg.id))));
await t('viewer cannot delete', no(deleteDoc(doc(col(V), mine.id))));
await t('outsider cannot delete', no(deleteDoc(doc(col(E), mine.id))));
await t('member deletes own message', ok(deleteDoc(doc(col(M), mine.id))));
await t('admin deletes the member\'s message', ok(deleteDoc(doc(col(AD), 'seed'))));
const m2 = await addDoc(col(AD), msg('admin', 'admin says'));
await t('owner deletes the admin\'s message', ok(deleteDoc(doc(col(O), m2.id))));
// after leaving
const left = await addDoc(col(M), msg('member', 'before leaving'));
await env.withSecurityRulesDisabled(async ctx => updateDoc(doc(ctx.firestore(), 'projects/' + P), { 'roles.member': deleteField(), memberUids: arrayRemove('member') }));
await t('removed member cannot read', no(newest(M)));
await t('removed member cannot post', no(addDoc(col(M), msg('member'))));
await t('removed member cannot delete old message', no(deleteDoc(doc(col(M), left.id))));
await t('owner still deletes it', ok(deleteDoc(doc(col(O), left.id))));
console.log(`\n${pass} PASS, ${fail} FAIL`);
await env.cleanup(); process.exit(fail ? 1 : 0);
