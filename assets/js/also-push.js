// ALSO Project Assistant: notifications on this device even when ALSO is closed (Android and Windows Chrome/Edge,
// installed app or tab; iPhone/iPad only in the installed app).
// - Turning it on (after a tap, never on page load) asks the browser's permission, gets this device's Firebase Cloud
//   Messaging address and keeps it in pushDevices/{uid}/devices/{deviceId} (only you can read or write yours).
// - Each time your app writes items into other people's inboxes (assets/js/also-data.js inboxWriteHooks), it tells the
//   ALSO sender (Google Apps Script, apps-script/push-sender) which items, with your sign-in token. The sender checks
//   both and delivers. sw.js shows the notification and opens the right project, chat or document on a tap.
// Settings: assets/js/also-push-config.js. Nothing here runs until both settings are filled in.
import { PUSH_CONFIG } from "./also-push-config.js";
import * as F from "./also-firebase.js";
import { db, inboxWriteHooks } from "./also-data.js";
import { doc, setDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
const MESSAGING_SDK = "https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging.js";
const DEVICE_KEY = "also.push.device", ON_KEY = "also.push.on", DAY_KEY = "also.push.day", LANG_KEY = "also.push.lang";
const ls = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} }, del: k => { try { localStorage.removeItem(k) } catch (e) {} } };

export const SENDER_URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
export const pushConfigured = (c = PUSH_CONFIG) => !!c && typeof c.vapidKey === "string" && /^[A-Za-z0-9_-]{60,120}$/.test(c.vapidKey) && SENDER_URL_RE.test(String(c.senderUrl || ""));
export function pushSupported() {
  try { return pushConfigured() && location.protocol === "https:" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window } catch (e) { return false }
}
// On for this account on this device (the device record is written and permission is still granted).
export const pushOnHere = u => !!u && ls.get(ON_KEY) === u.uid && typeof Notification !== "undefined" && Notification.permission === "granted";
// What the bell shows: "on" (with Test and Turn off), "off" (offer to turn on), "blocked" (permission denied) or "" (nothing).
export function pushPanelState(u) {
  if (!u || !pushSupported()) return "";
  if (Notification.permission === "denied") return "blocked";
  return pushOnHere(u) ? "on" : "off";
}
export function deviceId() {
  let id = ls.get(DEVICE_KEY);
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id || "")) { id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join(""); ls.set(DEVICE_KEY, id) }
  return id;
}
export function platformOf(ua = (typeof navigator !== "undefined" ? navigator.userAgent : "") || "") {
  if (/Android/i.test(ua)) return "android";
  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  if (/Windows/i.test(ua)) return "windows";
  if (/Macintosh|Mac OS X/.test(ua)) return "mac";
  if (/Linux|CrOS/.test(ua)) return "linux";
  return "other";
}
const langOf = l => l === "id" ? "id" : "en";

async function register(u, lang) {
  const m = await import(MESSAGING_SDK);
  if (!(await m.isSupported())) throw new Error("unsupported");
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const token = await m.getToken(m.getMessaging(F.app), { vapidKey: PUSH_CONFIG.vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new Error("no-token");
  await setDoc(doc(db, "pushDevices", u.uid, "devices", deviceId()), { token, lang: langOf(lang), platform: platformOf(), updatedAt: serverTimestamp() });
  ls.set(ON_KEY, u.uid); ls.set(DAY_KEY, new Date().toISOString().slice(0, 10)); ls.set(LANG_KEY, langOf(lang));
  return token;
}
// After a tap: ask permission, then register this device. Returns "granted", "denied", "default", "unsupported" or "failed".
export async function enablePush(u, lang = "en") {
  if (!pushSupported()) return "unsupported";
  let p = Notification.permission;
  if (p !== "granted") { try { p = await Notification.requestPermission() } catch (e) { p = Notification.permission } }
  if (p !== "granted") return p;
  try { await register(u, lang); return "granted" } catch (e) { console.warn("ALSO notifications:", e?.code || e); return "failed" }
}
// On page load: keep this device's address fresh (once a day, or when the language changed); forget it if permission was taken back.
export async function refreshPush(u, lang = "en") {
  if (!u || !pushSupported() || ls.get(ON_KEY) !== u.uid) return false;
  if (Notification.permission !== "granted") { await forget(u); return false }
  if (ls.get(DAY_KEY) === new Date().toISOString().slice(0, 10) && ls.get(LANG_KEY) === langOf(lang)) return true;
  try { await register(u, lang); return true } catch (e) { console.warn("ALSO notifications:", e?.code || e); return false }
}
async function forget(u) {
  ls.del(ON_KEY); ls.del(DAY_KEY); ls.del(LANG_KEY);
  try { await deleteDoc(doc(db, "pushDevices", u.uid, "devices", deviceId())) } catch (e) {}
}
export async function disablePush(u) {
  if (!u) return;
  try { const m = await import(MESSAGING_SDK); await m.deleteToken(m.getMessaging(F.app)) } catch (e) {}
  await forget(u);
}

// Tell the sender which inbox items were just written (called by also-data.js after each write).
export async function sendPush(u, refs, { fetchImpl = (typeof fetch !== "undefined" ? fetch : null) } = {}) {
  const items = (refs || []).filter(r => r && r.uid && r.itemId && r.uid !== u?.uid).slice(0, 50).map(r => ({ uid: String(r.uid), itemId: String(r.itemId) }));
  if (!u || !items.length || !pushConfigured() || !fetchImpl) return false;
  try {
    const idToken = await u.getIdToken();
    // text/plain keeps this a simple request (Apps Script web apps answer no CORS preflight).
    await fetchImpl(PUSH_CONFIG.senderUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ idToken, items }), redirect: "follow" });
    return true;
  } catch (e) { console.warn("ALSO notifications: sender not reached", e?.message || e); return false }
}
// "Send a test": the sender sends one notification to your own registered devices.
export async function testPush(u, lang = "en", { fetchImpl = (typeof fetch !== "undefined" ? fetch : null) } = {}) {
  if (!u || !pushConfigured() || !fetchImpl) return { ok: false, error: "not-set-up" };
  try {
    const r = await fetchImpl(PUSH_CONFIG.senderUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ idToken: await u.getIdToken(), action: "test", lang: langOf(lang) }), redirect: "follow" });
    return await r.json();
  } catch (e) { return { ok: false, error: "unreachable" } }
}
export function testResultText(r, lang = "en") {
  const id = lang === "id";
  if (r && r.ok && r.sent > 0) return id ? "Notifikasi uji dikirim. Seharusnya muncul dalam beberapa detik." : "Test notification sent. It should appear within a few seconds.";
  if (r && r.ok && !r.devices) return id ? "Perangkat ini belum terdaftar. Matikan lalu aktifkan lagi notifikasi." : "This device is not registered yet. Turn notifications off and on again.";
  if (r && r.error === "not-set-up") return id ? "Pengirim notifikasi belum disiapkan." : "The notification sender is not set up yet.";
  if (r && r.error === "too-many") return id ? "Terlalu banyak percobaan. Coba lagi sebentar lagi." : "Too many tries. Try again in a minute.";
  return id ? "Notifikasi uji gagal dikirim." : "The test notification could not be sent.";
}

inboxWriteHooks.push((u, refs) => sendPush(u, refs));
// Signing out removes this device's address, so a shared device stops getting your notifications.
if (Array.isArray(F.beforeSignOutHooks)) F.beforeSignOutHooks.push(async () => { const u = F.auth.currentUser; if (u && ls.get(ON_KEY) === u.uid) await disablePush(u) });
