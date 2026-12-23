// ALSO Project Assistant service worker: makes the app installable. It caches nothing, so a new release is
// always what the browser gets, and it never touches Firebase, sign-in or the maintenance check (only this
// site's own page loads pass through it). Offline, a page load shows a short notice instead of the browser error.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
const OFFLINE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ALSO Project Assistant</title><body style="font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#fff;color:#0B2346;text-align:center;padding:24px"><div><h1 style="font-size:22px">You are offline</h1><p>ALSO Project Assistant needs an internet connection. Check your connection, then try again.</p><p lang="id">Anda sedang offline. Periksa koneksi internet, lalu coba lagi.</p><button onclick="location.reload()" style="font:inherit;padding:8px 16px;border-radius:8px;border:1px solid #0B2346;background:#0B2346;color:#fff">Try again</button></div></body>';
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || r.mode !== "navigate" || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(fetch(r).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});
