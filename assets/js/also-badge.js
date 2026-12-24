// ALSO Project Assistant: the unread count on the installed app's icon (owner, 2026-12-24: "add notice badge on the apps
// for every received notification").
// - Windows, macOS (installed from Chrome or Edge) and iPhone/iPad home-screen apps: a number on the icon, set with the
//   Badging API (navigator.setAppBadge) from the bell's unread count, and raised by sw.js when a notification arrives
//   while ALSO is closed.
// - Android: the Badging API does not exist there. Android itself puts a dot on the app icon while ALSO notifications
//   sit in the notification shade, so the dot follows the notifications: ALSO pop-ups go into the shade (also-inbox.js,
//   through the service worker on Android), and the ones already read are cleared here, so the dot goes away.
// The count is also kept in this browser's own database ("also-badge"), so sw.js can add one to it.
export const BADGE_DB = "also-badge";

export const badgeSupported = (nav = typeof navigator !== "undefined" ? navigator : null) => !!nav && typeof nav.setAppBadge === "function";

// The inbox item a notification belongs to: sw.js tags pushes "also-<uid>_<itemId>", the open page tags pop-ups "also-<itemId>".
export function notificationItemId(tag, uid = "") {
  const t = String(tag || "");
  if (!t.startsWith("also-")) return null;
  const s = t.slice(5);
  return uid && s.startsWith(uid + "_") ? s.slice(uid.length + 1) : s;
}

function openDb(idb) {
  return new Promise(res => {
    try {
      if (!idb) return res(null);
      const q = idb.open(BADGE_DB, 1);
      q.onupgradeneeded = () => { try { q.result.createObjectStore("kv") } catch (e) {} };
      q.onsuccess = () => res(q.result);
      q.onerror = () => res(null);
    } catch (e) { res(null) }
  });
}
export async function storeBadgeCount(n, idb = typeof indexedDB !== "undefined" ? indexedDB : null) {
  const db = await openDb(idb);
  if (!db) return false;
  return new Promise(res => {
    try { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").put(Math.max(0, n | 0), "count"); tx.oncomplete = () => { db.close(); res(true) }; tx.onerror = () => { db.close(); res(false) } }
    catch (e) { db.close(); res(false) }
  });
}

let last = null;
// items: the bell's list (each { id, read }). Call it with every inbox snapshot (and after items are marked read).
// Returns the unread count. Nothing is done while the list has not loaded yet (pass loaded: false).
export async function syncAppBadge(items, { uid = "", loaded = true, nav = typeof navigator !== "undefined" ? navigator : null, idb } = {}) {
  if (!loaded) return null;
  const unread = (items || []).filter(x => x && x.read === false), n = unread.length;
  const sig = n + "|" + unread.map(x => x.id + "@" + (x.at || 0)).sort().join(",");
  if (sig === last) return n;
  last = sig;
  try { if (badgeSupported(nav)) { if (n) await nav.setAppBadge(n); else if (typeof nav.clearAppBadge === "function") await nav.clearAppBadge(); else await nav.setAppBadge(0) } } catch (e) {}
  storeBadgeCount(n, idb === undefined ? (typeof indexedDB !== "undefined" ? indexedDB : null) : idb).catch(() => {});
  // Clear ALSO notifications that are already read, so Android's dot on the icon goes away with them.
  try {
    const sw = nav && nav.serviceWorker, reg = sw && typeof sw.getRegistration === "function" ? await sw.getRegistration() : null;
    if (reg && typeof reg.getNotifications === "function") {
      const open = new Set(unread.map(x => String(x.id)));
      (await reg.getNotifications()).forEach(no => { const id = notificationItemId(no.tag, uid); if (id !== null && !open.has(id)) { try { no.close() } catch (e) {} } });
    }
  } catch (e) {}
  return n;
}
export function resetBadgeMemo() { last = null }
