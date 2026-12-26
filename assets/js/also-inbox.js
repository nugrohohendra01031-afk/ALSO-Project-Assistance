// ALSO Project Assistant: the bell's notification list and browser pop-ups (shared by the portfolio and workspace pages).
// Items come from inbox/{uid}/items (see also-data.js watchInbox / notifyProjectPost). These pop-ups show only while an
// ALSO tab is open; notifications when ALSO is closed come through sw.js (assets/js/also-push.js).
const NOT_NOW_KEY = "also.notify.notNow";
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const T = (lang, en, id) => lang === "id" ? id : en;

export const inboxUnread = items => (items || []).filter(x => x && x.read === false).length;

// Where an item leads: a document markup link from this app, or the project chat channel.
export function inboxTarget(item, origin = location.origin) {
  if (item && item.kind === "archive") return "";
  if (item && item.kind === "leave") { const u = new URL(origin + "/project-workspace-prototype.html"); u.searchParams.set("project", item.projectId); u.hash = "members"; return u.toString(); }
  if (item && item.kind === "notice") { try { const u = new URL(item.link, origin); if (u.protocol === "https:" || u.origin === origin) return u.toString() } catch (e) {} return "" }
  if (item && item.link) { try { const u = new URL(item.link); if (u.origin === origin && /\/project-workspace-prototype\.html$/.test(u.pathname)) return u.toString() } catch (e) {} }
  const u = new URL(origin + "/project-workspace-prototype.html");
  u.searchParams.set("project", item.projectId); u.searchParams.set("channel", item.channel || "general"); u.hash = "connect";
  return u.toString();
}
function ago(ms, lang) {
  if (!ms) return "";
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return T(lang, "just now", "baru saja");
  if (m < 60) return T(lang, `${m} min ago`, `${m} menit lalu`);
  const h = Math.round(m / 60); if (h < 24) return T(lang, `${h} h ago`, `${h} jam lalu`);
  return new Date(ms).toLocaleDateString(lang === "id" ? "id-ID" : "en-GB", { day: "numeric", month: "short" });
}
export function inboxTitle(item, lang = "en") {
  if (item.kind === "notice") return item.title || T(lang, "ALSO notice", "Pemberitahuan ALSO");
  if (item.kind === "archive") return T(lang, `Project archived: ${item.projectName || "a project"}`, `Proyek diarsipkan: ${item.projectName || "proyek"}`);
  if (item.kind === "leave") return T(lang, `Member left: ${item.projectName || "a project"}`, `Anggota keluar: ${item.projectName || "proyek"}`);
  if (item.kind === "mention") return T(lang, `${item.fromName || "Someone"} mentioned you in ${item.projectName || "a project"}`, `${item.fromName || "Seseorang"} menyebut Anda di ${item.projectName || "proyek"}`);
  if (item.kind === "request") return T(lang, `${item.fromName || "A member"} asks for file access in ${item.projectName || "a project"}`, `${item.fromName || "Anggota"} meminta akses file di ${item.projectName || "proyek"}`);
  if (item.kind === "update") return T(lang, `Document update in ${item.projectName || "a project"}`, `Pembaruan dokumen di ${item.projectName || "proyek"}`);
  return T(lang, `New message in ${item.projectName || "a project"} · #${item.channel}`, `Pesan baru di ${item.projectName || "proyek"} · #${item.channel}`);
}

// ---------- app-wide notices (software updates, terms and policy changes) ----------
// announcements.json is published with the app itself, so only a reviewed change to the repository can add one.
// Read state is kept per account on this device.
const annKey = uid => "also.noticesRead." + uid;
export async function loadNotices() {
  try { const r = await fetch("announcements.json", { cache: "no-cache" }); if (!r.ok) return []; const j = await r.json();
    return (Array.isArray(j.items) ? j.items : []).filter(x => x && typeof x.id === "string" && typeof x.title === "string").slice(0, 20) } catch (e) { return [] }
}
const readNotices = uid => { try { return new Set(JSON.parse(localStorage.getItem(annKey(uid)) || "[]")) } catch (e) { return new Set() } };
export function noticeItems(notices, uid, lang = "en") {
  const read = readNotices(uid);
  return (notices || []).map(n => ({ id: "notice:" + n.id, kind: "notice", noticeType: n.type || "update", title: (lang === "id" && n.title_id) || n.title,
    text: (lang === "id" && n.body_id) || n.body || "", at: Date.parse(n.date) || 0, read: read.has(n.id), link: typeof n.link === "string" ? n.link : "" }));
}
// ---------- What's new (owner, 2026-12-25: tell every user what was upgraded) ----------
// The newest "update" notice in announcements.json is shown once to each account on each device, as a card, the first time
// the app opens after the deploy that added it; it stays in the bell. Each user-facing pull request adds its own entry.
const shownKey = uid => "also.whatsNewShown." + uid;
export function whatsNewPending(notices, uid) {
  let shown = []; try { shown = JSON.parse(localStorage.getItem(shownKey(uid)) || "[]") } catch (e) {}
  const read = readNotices(uid);
  const n = (notices || []).filter(x => (x.type || "update") === "update").sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))[0];
  return n && !shown.includes(n.id) && !read.has(n.id) ? n : null;
}
export function markWhatsNewShown(uid, id) {
  let shown = []; try { shown = JSON.parse(localStorage.getItem(shownKey(uid)) || "[]") } catch (e) {}
  if (!shown.includes(id)) shown.push(id); try { localStorage.setItem(shownKey(uid), JSON.stringify(shown.slice(-100))) } catch (e) {}
}
export function whatsNewHTML(n, lang = "en") {
  const items = (lang === "id" && Array.isArray(n.items_id) && n.items_id.length ? n.items_id : Array.isArray(n.items) ? n.items : []).filter(x => typeof x === "string").slice(0, 12);
  const body = (lang === "id" && n.body_id) || n.body || "";
  const when = Date.parse(n.date) ? new Date(Date.parse(n.date)).toLocaleDateString(lang === "id" ? "id-ID" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }) : "";
  return `<div class="whatsnew-card" role="dialog" aria-modal="true" aria-labelledby="whatsNewTitle"><p class="whatsnew-kicker">${T(lang, "WHAT'S NEW", "YANG BARU")}${when ? " · " + esc(when) : ""}</p>` +
    `<h2 id="whatsNewTitle">${esc((lang === "id" && n.title_id) || n.title)}</h2>` +
    (items.length ? `<ul>${items.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p>${esc(body)}</p>`) +
    `<p class="whatsnew-foot">${T(lang, "You can read this again in the bell.", "Anda dapat membaca ini lagi di lonceng.")}</p><div class="whatsnew-actions"><button type="button" class="btn primary" data-whatsnew-close>${T(lang, "Got it", "Mengerti")}</button></div></div>`;
}
// Shows the card over the page. onClose runs once when it is closed (Got it, Escape or a tap outside).
export function showWhatsNew(n, { lang = "en", onClose } = {}) {
  if (!n || typeof document === "undefined") return null;
  installInboxStyles();
  const old = document.getElementById("alsoWhatsNew"); if (old) old.remove();
  const wrap = document.createElement("div"); wrap.id = "alsoWhatsNew"; wrap.className = "whatsnew-wrap"; wrap.innerHTML = whatsNewHTML(n, lang);
  let done = false; const close = () => { if (done) return; done = true; wrap.remove(); document.removeEventListener("keydown", key); if (onClose) try { onClose(n) } catch (e) {} };
  const key = e => { if (e.key === "Escape") close() };
  wrap.addEventListener("click", e => { if (e.target === wrap || (e.target.closest && e.target.closest("[data-whatsnew-close]"))) close() });
  document.addEventListener("keydown", key); document.body.appendChild(wrap);
  const b = wrap.querySelector("[data-whatsnew-close]"); if (b && b.focus) try { b.focus() } catch (e) {}
  return wrap;
}
export function markNoticesRead(uid, ids) {
  const read = readNotices(uid); (ids || []).forEach(id => read.add(String(id).replace(/^notice:/, "")));
  try { localStorage.setItem(annKey(uid), JSON.stringify([...read].slice(-200))) } catch (e) {}
}

// The list inside a bell panel: project activity from every project you belong to, plus ALSO notices, newest first.
// filter: "" (everything), "notices", or a projectId. onOpen / onMarkAll / onFilter name global functions.
export function inboxRowsHTML(items, { lang = "en", filter = "", onOpen = "alsoOpenInboxItem", onMarkAll = "alsoMarkAllInboxRead", onFilter = "alsoFilterInbox" } = {}) {
  const all = (items || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  if (!all.length) return `<p class="notif-empty">${T(lang, "Nothing yet. Messages, @mentions and document updates from all your projects, and ALSO notices, show here.", "Belum ada. Pesan, @sebutan dan pembaruan dokumen dari semua proyek Anda, serta pemberitahuan ALSO, muncul di sini.")}</p>`;
  const projects = []; all.forEach(x => { if (x.projectId && !projects.some(p => p.id === x.projectId)) projects.push({ id: x.projectId, name: x.projectName || x.projectId }) });
  const list = all.filter(x => !filter || (filter === "notices" ? x.kind === "notice" : x.projectId === filter));
  const unread = inboxUnread(all);
  const opts = [["", T(lang, "Everything", "Semua")], ...projects.map(p => [p.id, p.name]), ["notices", T(lang, "ALSO notices", "Pemberitahuan ALSO")]];
  return `<div class="inbox-head"><select class="inbox-filter" aria-label="${T(lang, "Show", "Tampilkan")}" onchange="${onFilter}(this.value)">${opts.map(o => `<option value="${esc(o[0])}"${o[0] === filter ? " selected" : ""}>${esc(o[1])}</option>`).join("")}</select>${unread ? `<button type="button" class="btn small" onclick="${onMarkAll}()">${T(lang, "Mark all as read", "Tandai semua dibaca")}</button>` : ""}</div>` +
    (list.length ? "" : `<p class="notif-empty">${T(lang, "Nothing here.", "Tidak ada.")}</p>`) +
    list.map(x => `<button type="button" class="inbox-row${x.read === false ? " unread" : ""}" data-inbox-id="${esc(x.id)}" onclick="${onOpen}('${esc(x.id)}')">` +
      `<span class="inbox-kind ${x.kind}">${x.kind === "mention" ? "@" : x.kind === "notice" ? "i" : x.kind === "update" ? "▤" : x.kind === "leave" ? "↩" : x.kind === "archive" ? "⬡" : "#"}</span>` +
      `<span class="inbox-text"><b>${esc(inboxTitle(x, lang))}</b><small>${x.kind === "notice" ? "" : esc(x.fromName || "") + (x.fromName ? ": " : "")}${esc(String(x.text || "").slice(0, 160))}</small><small class="muted">${esc(ago(x.at, lang))}</small></span>` +
      `${x.read === false ? `<span class="inbox-dot" aria-label="${T(lang, "Unread", "Belum dibaca")}"></span>` : ""}</button>`).join("");
}

// ---------- browser pop-ups (asked for after a click, never on page load) ----------
export const notifySupported = () => typeof window !== "undefined" && "Notification" in window;
// push (from also-push.js pushPanelState): "on", "off", "blocked" or "" when closed-app notifications are not set up.
export function notifyPromptHTML(lang = "en", { onAsk = "alsoAskNotify", onNotNow = "alsoNotifyNotNow", push = "", onTest = "alsoPushTest", onOff = "alsoPushOff" } = {}) {
  if (push === "on") return `<div class="notify-ask"><span>${T(lang, "Notifications are on for this device, also when ALSO is closed.", "Notifikasi aktif di perangkat ini, juga saat ALSO ditutup.")}</span>` +
    `<span class="notify-ask-actions"><button type="button" class="btn small" onclick="${onTest}()">${T(lang, "Send a test", "Kirim uji")}</button><button type="button" class="btn small" onclick="${onOff}()">${T(lang, "Turn off", "Matikan")}</button></span></div>`;
  if (push === "blocked") return `<div class="notify-ask"><span>${T(lang, "Notifications are blocked for ALSO in this browser. Allow them in the browser's site settings to get them when ALSO is closed.", "Notifikasi untuk ALSO diblokir di browser ini. Izinkan di pengaturan situs browser agar tetap menerima notifikasi saat ALSO ditutup.")}</span></div>`;
  if (!notifySupported() || (Notification.permission !== "default" && push !== "off")) return "";
  try { if (localStorage.getItem(NOT_NOW_KEY)) return "" } catch (e) {}
  const text = push === "off"
    ? T(lang, "Get a notification on this device when someone messages or mentions you, or a document changes, even when ALSO is closed.", "Dapatkan notifikasi di perangkat ini saat seseorang mengirim pesan, menyebut Anda, atau dokumen berubah, meskipun ALSO ditutup.")
    : T(lang, "Get a pop-up on this device when someone messages or mentions you (while ALSO is open in a tab).", "Dapatkan pop-up di perangkat ini saat seseorang mengirim pesan atau menyebut Anda (selama ALSO terbuka di tab).");
  return `<div class="notify-ask"><span>${text}</span>` +
    `<span class="notify-ask-actions"><button type="button" class="btn small primary" onclick="${onAsk}()">${T(lang, "Turn on notifications", "Aktifkan notifikasi")}</button><button type="button" class="btn small" onclick="${onNotNow}()">${T(lang, "Not now", "Nanti saja")}</button></span></div>`;
}
export async function askNotify() { if (!notifySupported()) return "unsupported"; try { return await Notification.requestPermission() } catch (e) { return Notification.permission } }
export function notifyNotNow() { try { localStorage.setItem(NOT_NOW_KEY, String(Date.now())) } catch (e) {} }

const safeTarget = x => { try { return inboxTarget(x) } catch (e) { return "" } };
function swNotify(title, opts) {
  const sw = typeof navigator !== "undefined" && navigator.serviceWorker;
  if (!sw || typeof sw.getRegistration !== "function") return Promise.reject(new Error("no service worker"));
  return sw.getRegistration().then(r => { if (!r || typeof r.showNotification !== "function") throw new Error("no service worker"); return r.showNotification(title, opts) });
}
// Returns a function to call with every inbox snapshot. The first snapshot only records what is already there;
// later, each new unread item (or a channel item with a newer message) shows one system notification.
// quiet(): true while closed-app notifications are on for this device (sw.js shows them, so no second pop-up here).
export function inboxPopups({ lang = () => "en", onClick, quiet = () => false } = {}) {
  let seen = null;
  const key = x => x.id + "@" + (x.at || 0);
  return items => {
    const list = items || [];
    if (seen === null) { seen = new Set(list.map(key)); return [] }
    const fresh = list.filter(x => x.read === false && !seen.has(key(x)));
    list.forEach(x => seen.add(key(x)));
    if (!fresh.length || !notifySupported() || Notification.permission !== "granted" || quiet()) return fresh;
    fresh.slice(0, 3).forEach(x => {
      const title = inboxTitle(x, lang()), body = `${x.fromName ? x.fromName + ": " : ""}${String(x.text || "").slice(0, 160)}`;
      try {
        const n = new Notification(title, { body, tag: "also-" + x.id, icon: "/favicon.ico" });
        n.onclick = () => { try { window.focus() } catch (e) {} n.close(); if (onClick) onClick(x) };
      } catch (e) {
        // Android allows notifications only through the service worker. There they also go into the notification
        // shade, which gives the installed app's icon its dot; sw.js opens the item when it is tapped.
        swNotify(title, { body, tag: "also-" + x.id, icon: "/assets/icons/icon-192.png", badge: "/assets/icons/favicon-32.png", data: { link: safeTarget(x) } }).catch(err => console.warn("ALSO pop-up:", err || e));
      }
    });
    return fresh;
  };
}

// Small styles for the list, shared by both bells.
export const INBOX_CSS = `.inbox-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:10px 0 6px}
.inbox-row{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--line,#253442);padding:9px 4px;color:inherit;font:inherit;cursor:pointer}
.inbox-row:hover,.inbox-row:focus-visible{background:var(--hover,rgba(127,127,127,.08))}
.inbox-row.unread b{font-weight:800}.inbox-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.inbox-text small{overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.inbox-kind{flex:0 0 22px;height:22px;border-radius:6px;display:grid;place-items:center;font-weight:800;background:#176B9A;color:#fff}
.inbox-kind.mention{background:#C6A76A;color:#1b1b1b}.inbox-kind.notice{background:#5b6b78}.inbox-kind.update{background:#2f7d5b}
.inbox-filter{flex:1;min-width:0;max-width:220px;padding:5px 8px;border-radius:7px;border:1px solid var(--line,#253442);background:transparent;color:inherit;font:inherit;font-size:var(--fs-meta,12px)}.inbox-dot{flex:0 0 9px;height:9px;border-radius:50%;background:#e5484d;margin-top:5px}
.notify-ask{display:flex;flex-direction:column;gap:8px;padding:10px;margin:8px 0;border:1px solid var(--line,#253442);border-radius:8px;font-size:13px}
.notify-ask-actions{display:flex;gap:6px;flex-wrap:wrap}`;
const WHATSNEW_CSS = `.whatsnew-wrap{position:fixed;inset:0;z-index:300;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(17,24,32,.55)}
.whatsnew-card{width:min(520px,100%);max-height:calc(100vh - 32px);overflow:auto;padding:18px 20px;border-radius:14px;background:var(--s,#fff);color:var(--t,#172B3A);border:1px solid var(--line,#DCE3E7);box-shadow:0 18px 50px rgba(0,0,0,.3)}
.whatsnew-kicker{margin:0 0 4px;font-size:var(--fs-label,11px);font-weight:800;letter-spacing:.06em;color:var(--b,#176B9A)}.whatsnew-card h2{margin:0 0 10px;font-size:18px;line-height:1.3}
.whatsnew-card ul{margin:0;padding-left:18px;display:grid;gap:7px}.whatsnew-card li,.whatsnew-card p{font-size:var(--fs-read,13px);line-height:1.5}.whatsnew-foot{margin:12px 0 0;color:var(--m,#61717D)}
.whatsnew-actions{display:flex;justify-content:flex-end;margin-top:12px}`;
export function installInboxStyles() { if (document.getElementById("alsoInboxCss")) return; const s = document.createElement("style"); s.id = "alsoInboxCss"; s.textContent = INBOX_CSS + "\n" + WHATSNEW_CSS; document.head.appendChild(s) }
