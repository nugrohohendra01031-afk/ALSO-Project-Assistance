// ALSO Project Assistant: shared User Profile dropdown menu, Profile Settings modal, and Avatar helpers.
// Used by both project-management.html and project-workspace-prototype.html.
import { signOutToLogin, displayName } from "./also-firebase.js";
import * as D from "./also-data.js";

const THEME_KEY = "also.project-assistant.theme";
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const initialsOf = n => String(n || "?").split(/[\s._@-]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "?";

export function avatarInnerHTML(person) {
  const name = (person && (person.name || person.email)) || "?";
  const photo = D.cleanProfilePhoto(person && person.photo);
  const init = esc(initialsOf(name));
  if (!photo) return init;
  return `<img class="also-avatar-img" src="${esc(photo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` +
    `<span class="also-avatar-fallback" aria-hidden="true">${init}</span>`;
}

export function avatarSpanHTML(person, extraClass = "") {
  const hasPhoto = !!D.cleanProfilePhoto(person && person.photo);
  return `<span class="avatar${hasPhoto ? " has-photo" : ""}${extraClass ? " " + extraClass : ""}">${avatarInnerHTML(person)}</span>`;
}

export function paintAvatarEl(el, person) {
  if (!el) return;
  const hasPhoto = !!D.cleanProfilePhoto(person && person.photo);
  el.classList.toggle("has-photo", hasPhoto);
  el.innerHTML = avatarInnerHTML(person);
}

// Center-crops and resizes any picked photo to a crisp 160x160 square (<= ~25 KB, Spark-friendly).
export function compressAvatarFile(file, size = 160) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\/(jpeg|png|webp|gif)$/i.test(file.type || "")) {
      reject(new Error("Please pick a JPG, PNG, or WebP image."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not decode that image."));
      img.onload = () => {
        try {
          const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
          const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
          const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          let out = canvas.toDataURL("image/webp", 0.84);
          if (!/^data:image\/webp;base64,/.test(out) || out.length > 60000) {
            out = canvas.toDataURL("image/jpeg", 0.84);
          }
          if (out.length > 60000) out = canvas.toDataURL("image/jpeg", 0.68);
          if (out.length > 64000) {
            reject(new Error("Image is still too large after resizing. Try a simpler image."));
            return;
          }
          resolve(out);
        } catch (e) {
          reject(e);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function getTheme() {
  return document.documentElement.getAttribute("data-also-theme") === "dark" ? "dark" : "light";
}

function setTheme(next) {
  const theme = next === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-also-theme", theme);
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  document.querySelectorAll("[data-also-theme-toggle]").forEach(b => {
    const opp = theme === "dark" ? "light" : "dark";
    b.innerHTML = `<span aria-hidden="true">${theme === "dark" ? "☼" : "☾"}</span><span class="also-theme-label">${opp === "light" ? "Switch to light theme" : "Switch to dark theme"}</span>`;
    b.setAttribute("aria-pressed", String(theme === "light"));
  });
}

function switchLanguage(nextLang) {
  const u = new URL(location.href);
  u.searchParams.set("lang", nextLang === "id" ? "id" : "en");
  location.href = u.toString();
}

export function installProfileStyles() {
  if (typeof document === "undefined" || document.getElementById("alsoProfileStyles")) return;
  const st = document.createElement("style");
  st.id = "alsoProfileStyles";
  st.textContent = `
.avatar{position:relative;overflow:hidden}
.avatar.has-photo{background:transparent!important}
.also-avatar-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;z-index:1}
.also-avatar-fallback{position:relative;z-index:0}
.also-user-wrap{position:relative;display:inline-flex;align-items:center}
.also-user-trigger{display:inline-flex;align-items:center;gap:8px;padding:4px 10px 4px 5px;border:1px solid var(--line,#30434f);border-radius:999px;background:var(--s2,#1a242d);color:var(--t,#e7edf2);font:600 12px/1.2 Inter,"Segoe UI",Arial,sans-serif;cursor:pointer;transition:border-color .15s,background .15s;max-width:240px}
.also-user-trigger:hover,.also-user-trigger[aria-expanded="true"]{border-color:var(--b,#176b9a)}
.also-user-trigger .avatar{width:28px;height:28px;flex:none;font-size:11px}
.also-user-trigger-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
.also-user-trigger-name{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit}
.also-user-trigger-role{display:block;font-size:10px;font-weight:500;color:var(--m,#8aa0b2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.also-user-caret{width:6px;height:6px;flex:none;border-right:1.5px solid var(--m,#8aa0b2);border-bottom:1.5px solid var(--m,#8aa0b2);transform:rotate(45deg) translateY(-1px);margin-left:2px;transition:transform .15s}
.also-user-trigger[aria-expanded="true"] .also-user-caret{transform:rotate(225deg) translate(-1px,-1px)}
.also-user-menu{position:absolute;top:calc(100% + 8px);right:0;width:min(300px,calc(100vw - 24px));background:var(--s,#1a242d);border:1px solid var(--line,#30434f);border-radius:12px;box-shadow:0 16px 38px rgba(0,0,0,.35);padding:8px;z-index:40}
.also-user-menu-head{display:flex;align-items:center;gap:11px;padding:8px 8px 11px;border-bottom:1px solid var(--line,#30434f);margin-bottom:6px}
.also-user-menu-head .avatar{width:44px;height:44px;flex:none;font-size:15px}
.also-user-menu-who{min-width:0;flex:1}
.also-user-menu-who b{display:block;font-size:13px;color:var(--t,#e7edf2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.also-user-menu-who small{display:block;font-size:11px;color:var(--m,#8aa0b2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
.also-user-menu-item{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:9px 10px;border:0;border-radius:8px;background:transparent;color:var(--t,#e7edf2);font:500 12.5px/1.3 Inter,"Segoe UI",Arial,sans-serif;text-align:left;cursor:pointer}
.also-user-menu-item:hover{background:var(--s2,#202e38)}
.also-user-menu-item.danger{color:#e58a8a}
.also-user-menu-item.danger:hover{background:#2f191d;color:#ffc9cb}
.also-user-menu-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 10px;font-size:12px;color:var(--m,#8aa0b2)}
.also-user-menu-sep{height:1px;background:var(--line,#30434f);margin:6px 4px}
.also-user-seg{display:inline-flex;border:1px solid var(--line,#30434f);border-radius:7px;overflow:hidden;background:var(--bg,#111820)}
.also-user-seg button{border:0;background:transparent;color:var(--m,#8aa0b2);padding:5px 10px;font:600 11px/1.1 Inter,"Segoe UI",Arial,sans-serif;cursor:pointer}
.also-user-seg button.active{background:var(--b,#176b9a);color:#fff}
.also-profile-avatar-row{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:12px;border:1px solid var(--line,#30434f);border-radius:10px;background:var(--s2,#202e38)}
.also-profile-preview{width:72px!important;height:72px!important;flex:none;font-size:24px!important}
.also-profile-avatar-acts{display:flex;flex-direction:column;gap:8px;min-width:0;flex:1}
.also-profile-avatar-btns{display:flex;gap:8px;flex-wrap:wrap}
.also-profile-account{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--line,#30434f);border-radius:8px;font-size:12px}
.also-member-card-head{display:flex;align-items:center;gap:14px;margin-bottom:14px}
.also-member-card-head .avatar{width:60px;height:60px;flex:none;font-size:20px}
.also-member-link{background:none;border:0;padding:0;color:inherit;font:inherit;text-align:left;cursor:pointer}
.also-member-link:hover{text-decoration:underline;color:var(--c,#176b9a)}
:root[data-also-theme="light"] .also-user-trigger{background:#FFFFFF;border-color:#DCE3E7;color:#172B3A}
:root[data-also-theme="light"] .also-user-trigger:hover,:root[data-also-theme="light"] .also-user-trigger[aria-expanded="true"]{background:#F7F9FA;border-color:#176B9A}
:root[data-also-theme="light"] .also-user-menu{background:#FFFFFF;border-color:#DCE3E7;box-shadow:0 16px 38px rgba(23,43,58,.14)}
:root[data-also-theme="light"] .also-user-menu-head{border-color:#E5EBEE}
:root[data-also-theme="light"] .also-user-menu-who b{color:#172B3A}
:root[data-also-theme="light"] .also-user-menu-who small{color:#61717D}
:root[data-also-theme="light"] .also-user-menu-item{color:#172B3A}
:root[data-also-theme="light"] .also-user-menu-item:hover{background:#EAF1F5;color:#0C496F}
:root[data-also-theme="light"] .also-user-menu-item.danger{color:#A6343A}
:root[data-also-theme="light"] .also-user-menu-item.danger:hover{background:#FDF2F2;color:#A6343A}
:root[data-also-theme="light"] .also-user-menu-sep{background:#E5EBEE}
:root[data-also-theme="light"] .also-user-seg{background:#F7F9FA;border-color:#DCE3E7}
:root[data-also-theme="light"] .also-user-seg button{color:#61717D}
:root[data-also-theme="light"] .also-user-seg button.active{background:#176B9A;color:#FFFFFF}
:root[data-also-theme="light"] .also-profile-avatar-row{background:#F7F9FA;border-color:#DCE3E7}
:root[data-also-theme="light"] .also-profile-account{background:#F7F9FA;border-color:#DCE3E7;color:#172B3A}
@media(max-width:680px){
  .also-user-trigger{padding:3px 7px 3px 4px;max-width:165px}
  .also-user-trigger-role{display:none}
}
`;
  document.head.appendChild(st);
}

export function mountUserProfileMenu({
  user,
  lang = "en",
  roleLabel = "",
  getProjects = () => null,
  onProfileChange = () => {},
  openModal,
  closeModal,
  toast = () => {}
}) {
  installProfileStyles();
  const isID = lang === "id";
  const t = (en, id) => (isID ? id : en);

  let profile = {
    uid: user.uid,
    email: D.normEmail(user.email),
    name: displayName(user),
    title: "",
    company: "",
    about: "",
    photo: D.cleanProfilePhoto(user.photoURL || "")
  };
  let curRole = roleLabel || "";
  let menuOpen = false;
  let draftPhoto = "";

  const host = document.querySelector(".topright");
  if (!host) return { setProfile() {}, setRoleLabel() {}, openSettings() {}, openMemberCard() {} };

  // Hide legacy static avatar, name span, standalone Sign Out button, and standalone theme toggle in .topright.
  const legacyAvatar = host.querySelector(":scope > .avatar");
  const legacyName = host.querySelector(":scope > #workspaceUser, :scope > .tiny");
  const legacySignOut = host.querySelector(":scope > #signOutButton");
  const legacyTheme = host.querySelector(":scope > [data-also-theme-toggle]");
  if (legacyAvatar) legacyAvatar.hidden = true;
  if (legacyName) legacyName.hidden = true;
  if (legacySignOut) legacySignOut.remove();
  if (legacyTheme) legacyTheme.hidden = true;

  const existing = host.querySelector(".also-user-wrap");
  if (existing) existing.remove();

  const wrap = document.createElement("div");
  wrap.className = "also-user-wrap";
  wrap.innerHTML =
    `<button type="button" class="also-user-trigger" id="alsoUserTrigger" aria-haspopup="menu" aria-expanded="false" aria-controls="alsoUserMenu">` +
    `<span class="avatar" id="alsoUserAvatar"></span>` +
    `<span class="also-user-trigger-text"><span class="also-user-trigger-name" id="alsoUserName"></span><span class="also-user-trigger-role" id="alsoUserRole" hidden></span></span>` +
    `<span class="also-user-caret" aria-hidden="true"></span>` +
    `</button>` +
    `<div class="also-user-menu" id="alsoUserMenu" role="menu" hidden></div>`;
  host.appendChild(wrap);

  // Also ensure any theme toggle mounted after us inside .topright stays hidden cleanly (theme control lives inside the menu).
  const hideExtraTheme = () => {
    host.querySelectorAll(":scope > [data-also-theme-toggle]").forEach(b => { b.hidden = true; });
  };
  hideExtraTheme();
  setTimeout(hideExtraTheme, 120);

  const trigger = wrap.querySelector("#alsoUserTrigger");
  const menu = wrap.querySelector("#alsoUserMenu");
  const avEl = wrap.querySelector("#alsoUserAvatar");
  const nameEl = wrap.querySelector("#alsoUserName");
  const roleEl = wrap.querySelector("#alsoUserRole");

  function paintTrigger() {
    paintAvatarEl(avEl, profile);
    nameEl.textContent = profile.name || displayName(user);
    if (curRole) {
      roleEl.textContent = curRole;
      roleEl.hidden = false;
    } else {
      roleEl.hidden = true;
    }
    trigger.title = `${profile.name || displayName(user)}${profile.email ? " · " + profile.email : ""}`;
  }

  function paintMenu() {
    if (menu.hidden) return;
    const theme = getTheme();
    const subtitle = [profile.title, profile.company].filter(Boolean).join(" · ");
    menu.innerHTML =
      `<div class="also-user-menu-head">` +
      avatarSpanHTML(profile) +
      `<div class="also-user-menu-who"><b>${esc(profile.name || displayName(user))}</b>` +
      (subtitle ? `<small>${esc(subtitle)}</small>` : "") +
      `<small>${esc(profile.email || "")}</small></div></div>` +
      `<button type="button" class="also-user-menu-item" role="menuitem" data-profile-action="settings">` +
      `<span>${t("Profile Settings", "Pengaturan Profil")}</span><span class="tiny muted">›</span></button>` +
      `<div class="also-user-menu-row"><span>${t("Language", "Bahasa")}</span>` +
      `<span class="also-user-seg"><button type="button" class="${!isID ? "active" : ""}" data-profile-lang="en">EN</button><button type="button" class="${isID ? "active" : ""}" data-profile-lang="id">ID</button></span></div>` +
      `<div class="also-user-menu-row"><span>${t("Theme", "Tampilan")}</span>` +
      `<span class="also-user-seg"><button type="button" class="${theme === "light" ? "active" : ""}" data-profile-theme="light">☀ ${t("Light", "Terang")}</button><button type="button" class="${theme === "dark" ? "active" : ""}" data-profile-theme="dark">☾ ${t("Dark", "Gelap")}</button></span></div>` +
      `<div class="also-user-menu-sep"></div>` +
      `<button type="button" class="also-user-menu-item danger" id="signOutButton" role="menuitem" data-profile-action="signout">` +
      `<span>${t("Sign out", "Keluar")}</span></button>`;
  }

  function setMenuOpen(open) {
    menuOpen = !!open;
    menu.hidden = !menuOpen;
    trigger.setAttribute("aria-expanded", menuOpen ? "true" : "false");
    if (menuOpen) paintMenu();
  }

  trigger.addEventListener("click", e => {
    e.stopPropagation();
    setMenuOpen(!menuOpen);
  });

  menu.addEventListener("click", e => {
    const langBtn = e.target.closest("[data-profile-lang]");
    if (langBtn) {
      const next = langBtn.dataset.profileLang;
      if ((next === "id") !== isID) switchLanguage(next);
      setMenuOpen(false);
      return;
    }
    const themeBtn = e.target.closest("[data-profile-theme]");
    if (themeBtn) {
      setTheme(themeBtn.dataset.profileTheme);
      paintMenu();
      return;
    }
    const act = e.target.closest("[data-profile-action]");
    if (!act) return;
    if (act.dataset.profileAction === "settings") {
      setMenuOpen(false);
      openSettings();
    } else if (act.dataset.profileAction === "signout") {
      setMenuOpen(false);
      signOutToLogin();
    }
  });

  document.addEventListener("click", e => {
    if (!menuOpen) return;
    if (wrap.contains(e.target)) return;
    setMenuOpen(false);
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && menuOpen) {
      setMenuOpen(false);
      trigger.focus();
    }
  });

  function paintDraftPreview() {
    const prev = document.getElementById("alsoProfilePreview");
    const nameInput = document.getElementById("alsoProfName");
    const rmBtn = document.getElementById("alsoProfRemovePhoto");
    const gBtn = document.getElementById("alsoProfUseGoogle");
    const draftName = (nameInput && nameInput.value.trim()) || profile.name || displayName(user);
    if (prev) paintAvatarEl(prev, { name: draftName, photo: draftPhoto });
    if (rmBtn) rmBtn.hidden = !draftPhoto;
    const gPhoto = D.cleanProfilePhoto(user.photoURL || "");
    if (gBtn) gBtn.hidden = !gPhoto || draftPhoto === gPhoto;
  }

  function openSettings() {
    if (typeof openModal !== "function") return;
    draftPhoto = D.cleanProfilePhoto(profile.photo);
    const gPhoto = D.cleanProfilePhoto(user.photoURL || "");
    openModal(t("Profile Settings", "Pengaturan Profil"), `<div class="reportform" id="alsoProfileForm">
      <div class="field full">
        <div class="also-profile-avatar-row">
          <span class="avatar also-profile-preview" id="alsoProfilePreview"></span>
          <div class="also-profile-avatar-acts">
            <div class="also-profile-avatar-btns">
              <button type="button" class="btn small primary" id="alsoProfUploadBtn">${t("Upload photo", "Unggah foto")}</button>
              <button type="button" class="btn small" id="alsoProfUseGoogle" ${!gPhoto || draftPhoto === gPhoto ? "hidden" : ""}>${t("Use Google photo", "Pakai foto Google")}</button>
              <button type="button" class="btn small danger" id="alsoProfRemovePhoto" ${!draftPhoto ? "hidden" : ""}>${t("Remove", "Hapus")}</button>
              <input type="file" id="alsoProfFile" accept="image/png,image/jpeg,image/webp" hidden>
            </div>
            <span class="tiny muted">${t("Square avatar photo (JPG, PNG, or WebP), auto-cropped and resized.", "Foto avatar persegi (JPG, PNG, atau WebP), dipotong dan diperkecil otomatis.")}</span>
          </div>
        </div>
      </div>
      <div class="field full">
        <label for="alsoProfName">${t("DISPLAY NAME", "NAMA TAMPILAN")}</label>
        <input id="alsoProfName" type="text" maxlength="120" value="${esc(profile.name || displayName(user))}" placeholder="${t("Your full name", "Nama lengkap Anda")}">
      </div>
      <div class="field">
        <label for="alsoProfTitle">${t("JOB TITLE / DISCIPLINE (OPTIONAL)", "JABATAN / BIDANG (OPSIONAL)")}</label>
        <input id="alsoProfTitle" type="text" maxlength="80" value="${esc(profile.title || "")}" placeholder="${t("e.g. Structural Engineer", "mis. Ahli Struktur")}">
      </div>
      <div class="field">
        <label for="alsoProfCompany">${t("COMPANY / ORGANIZATION (OPTIONAL)", "PERUSAHAAN / INSTANSI (OPSIONAL)")}</label>
        <input id="alsoProfCompany" type="text" maxlength="100" value="${esc(profile.company || "")}" placeholder="${t("e.g. ALSO Engineers", "mis. Konsultan Teknik")}">
      </div>
      <div class="field full">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <label for="alsoProfAbout" style="margin:0">${t("ABOUT ME (OPTIONAL)", "TENTANG SAYA (OPSIONAL)")}</label>
          <span class="tiny muted" id="alsoProfAboutCount">${(profile.about || "").length}/400</span>
        </div>
        <textarea id="alsoProfAbout" rows="3" maxlength="400" placeholder="${t("A short bio, area of expertise, or role on projects…", "Profil singkat, bidang keahlian, atau peran Anda di proyek…")}">${esc(profile.about || "")}</textarea>
      </div>
      <div class="field full">
        <div class="also-profile-account">
          <span><span class="muted">${t("Account email", "Email akun")}:</span> <b>${esc(profile.email || "")}</b></span>
          <span class="badge ${user.emailVerified ? "" : "amber"}">${user.emailVerified ? t("Verified", "Terverifikasi") : t("Unverified", "Belum terverifikasi")}</span>
        </div>
        <p class="field-help" style="margin:6px 0 0">${t("Your display name, photo, title, company, and About Me sync automatically across your active projects so teammates see updates right away.", "Nama tampilan, foto, jabatan, perusahaan, dan Tentang Saya otomatis disinkronkan ke proyek aktif Anda agar rekan tim langsung melihat pembaruannya.")}</p>
      </div>
      <div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row">
        <button type="button" class="btn" id="alsoProfCancelBtn">${t("Cancel", "Batal")}</button>
        <button type="button" class="btn primary" id="alsoProfSaveBtn">${t("Save profile", "Simpan profil")}</button>
      </div>
    </div>`);

    paintDraftPreview();

    const fileInput = document.getElementById("alsoProfFile");
    const uploadBtn = document.getElementById("alsoProfUploadBtn");
    const gBtn = document.getElementById("alsoProfUseGoogle");
    const rmBtn = document.getElementById("alsoProfRemovePhoto");
    const nameInput = document.getElementById("alsoProfName");
    const aboutInput = document.getElementById("alsoProfAbout");
    const aboutCount = document.getElementById("alsoProfAboutCount");
    const cancelBtn = document.getElementById("alsoProfCancelBtn");
    const saveBtn = document.getElementById("alsoProfSaveBtn");

    uploadBtn?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!f) return;
      uploadBtn.disabled = true;
      uploadBtn.textContent = t("Processing…", "Memproses…");
      try {
        draftPhoto = await compressAvatarFile(f);
        paintDraftPreview();
      } catch (e) {
        toast(e.message || t("Could not process that photo.", "Foto tidak dapat diproses."));
      } finally {
        uploadBtn.disabled = false;
        uploadBtn.textContent = t("Upload photo", "Unggah foto");
      }
    });
    gBtn?.addEventListener("click", () => {
      draftPhoto = gPhoto;
      paintDraftPreview();
    });
    rmBtn?.addEventListener("click", () => {
      draftPhoto = "";
      paintDraftPreview();
    });
    nameInput?.addEventListener("input", paintDraftPreview);
    aboutInput?.addEventListener("input", () => {
      if (aboutCount) aboutCount.textContent = `${aboutInput.value.length}/400`;
    });
    cancelBtn?.addEventListener("click", () => { if (typeof closeModal === "function") closeModal(); });
    saveBtn?.addEventListener("click", async () => {
      const name = String(nameInput?.value || "").trim();
      if (!name) {
        toast(t("Enter your display name.", "Masukkan nama tampilan Anda."));
        nameInput?.focus();
        return;
      }
      const title = String(document.getElementById("alsoProfTitle")?.value || "").trim();
      const company = String(document.getElementById("alsoProfCompany")?.value || "").trim();
      const about = String(aboutInput?.value || "").trim();
      saveBtn.disabled = true;
      saveBtn.textContent = t("Saving & syncing…", "Menyimpan & menyinkronkan…");
      try {
        const res = await D.saveUserProfile(user, { name, title, company, about, photo: draftPhoto }, { projects: getProjects() });
        profile = { ...profile, ...res.profile };
        paintTrigger();
        onProfileChange(profile);
        if (typeof closeModal === "function") closeModal();
        toast(res.syncedProjects > 0
          ? t(`Profile saved and synced to ${res.syncedProjects} active project(s).`, `Profil disimpan dan disinkronkan ke ${res.syncedProjects} proyek aktif.`)
          : t("Profile saved.", "Profil disimpan."));
      } catch (e) {
        toast(D.errorText(e));
        saveBtn.disabled = false;
        saveBtn.textContent = t("Save profile", "Simpan profil");
      }
    });
  }

  function openMemberCard(member, { roleText = "" } = {}) {
    if (!member || typeof openModal !== "function") return;
    const subtitle = [member.title, member.company].filter(Boolean).join(" · ");
    openModal(t("Member Profile", "Profil Anggota"), `<div class="reportform">
      <div class="field full">
        <div class="also-member-card-head">
          ${avatarSpanHTML(member)}
          <div style="min-width:0;flex:1">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <b style="font-size:16px">${esc(member.name || member.email || t("Member", "Anggota"))}</b>
              ${roleText ? `<span class="role-badge ${esc(member.role || "")}">${esc(roleText)}</span>` : ""}
            </div>
            ${subtitle ? `<div class="tiny" style="margin-top:4px">${esc(subtitle)}</div>` : ""}
            ${member.email ? `<div class="tiny muted" style="margin-top:3px">${esc(member.email)}</div>` : ""}
          </div>
        </div>
      </div>
      ${member.about
        ? `<div class="field full"><label>${t("ABOUT", "TENTANG")}</label><div class="notice" style="margin:0;white-space:pre-wrap">${esc(member.about)}</div></div>`
        : `<div class="field full"><p class="tiny muted" style="margin:0">${t("No bio added yet.", "Belum ada bio.")}</p></div>`}
      <div class="field full" style="display:flex;justify-content:flex-end">
        <button type="button" class="btn" onclick="closeModal()">${t("Close", "Tutup")}</button>
      </div>
    </div>`);
  }

  paintTrigger();

  // Live watch Firestore userProfiles/{uid} so changes made on another tab or device update immediately.
  D.watchUserProfile(user, p => {
    if (!p) return;
    profile = { ...profile, ...p };
    paintTrigger();
    onProfileChange(profile);
  }, e => console.warn("ALSO userProfile:", e?.code || e));

  return {
    getProfile: () => ({ ...profile }),
    setProfile(p) {
      if (!p) return;
      profile = { ...profile, ...p };
      paintTrigger();
    },
    setRoleLabel(r) {
      curRole = r || "";
      paintTrigger();
    },
    openSettings,
    openMemberCard
  };
}
