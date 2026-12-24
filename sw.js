// ALSO Project Assistant service worker: makes the app installable. It caches nothing, so a new release is
// always what the browser gets, and it never touches Firebase, sign-in or the maintenance check (only this
// site's own page loads pass through it). Offline, a page load shows a short notice instead of the browser error.
// It also shows notifications that arrive while ALSO is closed (assets/js/also-push.js, apps-script/push-sender).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
const OFFLINE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ALSO Project Assistant</title><body style="font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#fff;color:#0B2346;text-align:center;padding:24px"><div><h1 style="font-size:22px">You are offline</h1><p>ALSO Project Assistant needs an internet connection. Check your connection, then try again.</p><p lang="id">Anda sedang offline. Periksa koneksi internet, lalu coba lagi.</p><button onclick="location.reload()" style="font:inherit;padding:8px 16px;border-radius:8px;border:1px solid #0B2346;background:#0B2346;color:#fff">Try again</button></div></body>';
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || r.mode !== "navigate" || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(fetch(r).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});

// ---------- notifications when ALSO is closed ----------
// The push carries only a title, a short text, a tag and a link. A tap opens that link, and only inside this app.
const appLink = v => { try { const u = new URL(String(v || ""), self.location.origin); if (u.origin === self.location.origin) return u.href } catch (err) {} return self.location.origin + "/project-management.html" };
self.addEventListener("push", e => {
  let d = {};
  try { const p = e.data ? e.data.json() : {}; d = p && p.data && typeof p.data === "object" ? p.data : (p || {}) } catch (err) { d = {} }
  const tag = d.tag ? "also-" + String(d.tag).slice(0, 150) : "";
  const opts = { body: String(d.body || "").slice(0, 200), icon: "/assets/icons/icon-192.png", badge: "/assets/icons/favicon-32.png", data: { link: appLink(d.link) } };
  if (tag) { opts.tag = tag; opts.renotify = true }
  const shown = self.registration.showNotification(String(d.title || "ALSO Project Assistant").slice(0, 120), opts);
  e.waitUntil(d.kind === "test" ? shown : Promise.all([shown, bumpBadge().catch(() => {})]));
});
// The number on the app icon (Windows, macOS, iPhone/iPad home-screen app): one more for each notification that
// arrives while ALSO is closed. The open page sets the exact unread count (assets/js/also-badge.js, same database).
// Android has no number: it shows a dot on the icon by itself while the notification is in the shade.
const badgeDb = () => new Promise(res => { try { const q = indexedDB.open("also-badge", 1); q.onupgradeneeded = () => { try { q.result.createObjectStore("kv") } catch (err) {} }; q.onsuccess = () => res(q.result); q.onerror = () => res(null) } catch (err) { res(null) } });
async function bumpBadge() {
  const db = await badgeDb();
  let n = 1;
  if (db) n = await new Promise(res => { try { const tx = db.transaction("kv", "readwrite"), st = tx.objectStore("kv"), g = st.get("count"); let v = 1; g.onsuccess = () => { v = Math.max(0, Number(g.result) || 0) + 1; st.put(v, "count") }; tx.oncomplete = () => { db.close(); res(v) }; tx.onerror = () => { db.close(); res(v) } } catch (err) { db.close(); res(1) } });
  const nav = self.navigator;
  if (nav && typeof nav.setAppBadge === "function") await nav.setAppBadge(n);
  return n;
}
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const link = appLink(e.notification.data && e.notification.data.link);
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    const w = list.find(c => { try { return new URL(c.url).origin === self.location.origin } catch (err) { return false } });
    if (w && typeof w.navigate === "function") return w.focus().then(f => (f || w).navigate(link)).catch(() => self.clients.openWindow(link));
    return self.clients.openWindow(link);
  }));
});
