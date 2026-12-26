// ALSO Project Assistant: temporary maintenance pause (one switch).
//
// on:true  -> visitors see a maintenance notice instead of the app. Only team accounts can
//             sign in and use it; the database rules refuse everyone else (firestore.rules,
//             maintenanceOn()). Accounts, projects and messages are kept as they are.
// on:false -> the app opens to everyone again, exactly as before.
//
// To reopen, set on:false here AND maintenanceOn() to false in firestore.rules, then publish.
// tests/maintenance-switch.test.mjs fails if the two disagree. Steps: docs/MAINTENANCE.md.
export const MAINTENANCE = { on: false };

const PROJECT = "also-project-assistance";
const CACHE_KEY = "also.maintenance.team";

// Asks the database whether this account is on the team. The answer comes from the rules, so no
// address is listed in this public file. One small read per sign-in, kept for this browser tab.
export async function teamAccess(user) {
  if (!MAINTENANCE.on) return true;
  if (!user) return false;
  try { if (sessionStorage.getItem(CACHE_KEY) === user.uid) return true; } catch (e) {}
  try {
    const token = await user.getIdToken();
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/maintenance/access`,
      { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
    const allowed = r.status === 200 || r.status === 404; // 404: allowed to look, nothing stored there
    if (allowed) { try { sessionStorage.setItem(CACHE_KEY, user.uid); } catch (e) {} }
    return allowed;
  } catch (e) { return false; }
}
export function forgetTeamAccess() { try { sessionStorage.removeItem(CACHE_KEY); } catch (e) {} }

const TEXT = {
  en: {
    badge: "SCHEDULED MAINTENANCE",
    title: "We'll be back soon.",
    body: "ALSO Project Assistant is temporarily closed for maintenance while we prepare it for launch.",
    safe: "Your account, projects and messages are kept safe and will be here when we reopen.",
    contact: "Questions? Email",
    denied: "This account can't open the app during maintenance. Please check back soon.",
    deniedAs: "Signed in as {email}. This address is not on the team list.",
    unconfirmed: "Google or Firebase reports this address as not confirmed yet.",
    other: "Use a different Google account",
    team: "Team sign-in",
    site: "Visit alsoengineers.com",
  },
  id: {
    badge: "PEMELIHARAAN TERJADWAL",
    title: "Kami akan segera kembali.",
    body: "ALSO Project Assistant ditutup sementara untuk pemeliharaan sambil kami menyiapkan peluncurannya.",
    safe: "Akun, proyek, dan pesan Anda tetap aman dan akan tersedia kembali saat kami buka.",
    contact: "Ada pertanyaan? Email",
    denied: "Akun ini belum dapat membuka aplikasi selama pemeliharaan. Silakan kembali lagi nanti.",
    deniedAs: "Masuk sebagai {email}. Alamat ini belum ada di daftar tim.",
    unconfirmed: "Google atau Firebase menyatakan alamat ini belum terkonfirmasi.",
    other: "Gunakan akun Google lain",
    team: "Masuk tim",
    site: "Kunjungi alsoengineers.com",
  },
};
const lang = () => { try { return localStorage.getItem("also.language") === "id" ? "id" : "en"; } catch (e) { return "en"; } };

const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Full-page notice over the sign-in page. onTeamSignIn: shows the normal sign-in card underneath.
// When an account was refused (denied), email is the address that was refused, shown only to that
// person so a wrong or look-alike address is easy to spot; onOtherAccount opens Google's account picker.
export function showMaintenance({ denied = false, email = "", emailConfirmed = true, onTeamSignIn, onOtherAccount } = {}) {
  let box = document.getElementById("maintenance");
  if (!box) {
    const style = document.createElement("style");
    style.textContent = `#maintenance{position:fixed;inset:0;z-index:50;overflow:auto;display:grid;place-items:center;padding:24px;
background:radial-gradient(1200px 600px at 20% 10%,#0d2a3f 0%,#071018 60%);color:#f4f7fa;font:14px Inter,"Segoe UI",Arial,sans-serif}
#maintenance .mbox{width:min(560px,100%);background:#0a141d;border:1px solid #253442;border-radius:14px;padding:30px 28px;box-shadow:0 20px 60px #0008}
#maintenance .mbrand{display:flex;align-items:center;gap:12px;margin-bottom:24px}#maintenance .mword{font-size:28px;font-weight:900;letter-spacing:2px}
#maintenance .mbar{width:2px;height:32px;background:#00d7f2}#maintenance .mname{font-size:14px;font-weight:700;line-height:1.15}
#maintenance .mbadge{display:inline-block;font-size:var(--fs-label,11px);letter-spacing:1.4px;font-weight:800;color:#f0bd70;background:#3b2b18;border-radius:20px;padding:5px 11px;margin-bottom:14px}
#maintenance h1{font-size:28px;margin:0 0 12px;line-height:1.2}#maintenance p{margin:0 0 12px;color:#c6d2dc;line-height:1.6}
#maintenance .mdenied{color:#f18d91;background:#3c2024;border-radius:8px;padding:10px 12px}
#maintenance .mdenied b{color:#f4f7fa;word-break:break-all}#maintenance .mother{background:#00d7f2;color:#071018;border:0;border-radius:8px;padding:9px 14px;font:inherit;font-weight:700;cursor:pointer;margin:0 0 12px}
#maintenance a{color:#00d7f2}#maintenance .mfoot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:22px;padding-top:16px;border-top:1px solid #1b3040;font-size:var(--fs-read,13px)}
#maintenance .mlang{display:flex;gap:6px}#maintenance .mlang button,#maintenance .mteam{background:none;border:1px solid #2a3c4b;color:#9aa8b5;border-radius:7px;padding:6px 10px;font:inherit;font-size:var(--fs-meta,12px);cursor:pointer}
#maintenance .mlang button.on{border-color:#00d7f2;color:#f4f7fa}#maintenance .mteam{border:0;padding:6px 0;text-decoration:underline}
@media(max-width:520px){#maintenance .mbox{padding:24px 18px}#maintenance h1{font-size:23px}}`;
    document.head.appendChild(style);
    box = document.createElement("div");
    box.id = "maintenance";
    box.setAttribute("role", "main");
    document.body.appendChild(box);
  }
  const render = () => {
    const t = TEXT[lang()];
    box.innerHTML = `<div class="mbox"><div class="mbrand"><div class="mword">ALSO</div><div class="mbar"></div><div class="mname">Project<br>Assistant</div></div>
<div class="mbadge">● ${t.badge}</div><h1>${t.title}</h1><p>${t.body}</p><p>${t.safe}</p>
${denied ? `<p class="mdenied">${t.denied}${email ? `<br>${t.deniedAs.replace("{email}", `<b class="memail">${esc(email)}</b>`)}` : ""}${email && !emailConfirmed ? `<br>${t.unconfirmed}` : ""}</p>` : ""}
${denied && onOtherAccount ? `<button type="button" class="mother">${t.other}</button>` : ""}
<p>${t.contact} <a href="mailto:info@alsoengineers.com">info@alsoengineers.com</a></p>
<div class="mfoot"><a href="https://alsoengineers.com/">${t.site}</a><div class="mlang"><button type="button" data-l="en" class="${lang() === "en" ? "on" : ""}">EN</button><button type="button" data-l="id" class="${lang() === "id" ? "on" : ""}">ID</button></div>
${onTeamSignIn ? `<button type="button" class="mteam">${t.team}</button>` : ""}</div></div>`;
    box.querySelectorAll(".mlang button").forEach(b => b.addEventListener("click", () => {
      try { localStorage.setItem("also.language", b.dataset.l); } catch (e) {}
      render();
    }));
    box.querySelector(".mteam")?.addEventListener("click", () => { box.remove(); document.documentElement.style.overflow = ""; onTeamSignIn(); });
    box.querySelector(".mother")?.addEventListener("click", () => { box.remove(); document.documentElement.style.overflow = ""; onOtherAccount(); });
  };
  render();
  document.documentElement.style.overflow = "hidden"; // the sign-in page underneath does not scroll
  document.title = "ALSO Project Assistant · Maintenance";
}
