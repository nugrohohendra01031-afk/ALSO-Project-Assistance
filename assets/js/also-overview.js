// ALSO Project Assistant: Live Project Overview & Configurable Milestones (Phase 1).
// Replaces the hardcoded prototype overview() with real Firestore milestones, live Document Register
// stage counts, editable Project Profile metadata, and live Reports / Document activity.
// Zero hardcoded metrics, zero fake percentage bars, Client-safe milestone schema ready for Phase 2.

const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const T = (lang, en, id) => (lang === "id" ? id : en);

export const MILESTONE_META = {
  not_started: { en: "Not Started", id: "Belum Dimulai", cls: "neutral" },
  in_progress: { en: "In Progress", id: "Sedang Berjalan", cls: "blue" },
  completed:   { en: "Completed",   id: "Selesai",         cls: "" },
  on_hold:     { en: "On Hold",     id: "Ditunda",         cls: "amber" }
};

export const STARTER_MILESTONES = [
  { en: "Concept & Preliminary Design", id: "Konsep & Desain Awal", summaryEn: "Site assessment, design criteria, and preliminary concept alignment.", summaryId: "Kajian lokasi, kriteria desain, dan penyelarasan konsep awal." },
  { en: "Detailed Engineering Design (DED)", id: "Perencanaan Teknis Terinci (DED)", summaryEn: "Detailed drawings, calculations, technical specifications, and BOQ.", summaryId: "Gambar kerja DED, perhitungan teknis, spesifikasi, dan BOQ." },
  { en: "Procurement & Tender", id: "Pengadaan & Tender", summaryEn: "Tender package release, clarification, and contractor selection.", summaryId: "Penerbitan dokumen lelang, klarifikasi, dan penetapan pelaksana." },
  { en: "Construction & Supervision", id: "Konstruksi & Pengawasan", summaryEn: "Site execution, shop drawing review, and quality supervision.", summaryId: "Pelaksanaan lapangan, pemeriksaan shop drawing, dan pengawasan mutu." },
  { en: "Commissioning & Handover", id: "Uji Fungsi & Serah Terima", summaryEn: "Final inspection, as-built documentation, and formal handover.", summaryId: "Pemeriksaan akhir, dokumen as-built, dan serah terima resmi." }
];

export function summarizeDocs(docs) {
  const out = { total: 0, shared: 0, reviewed: 0, returned: 0, partial: 0, published: 0, archived: 0 };
  (Array.isArray(docs) ? docs : []).forEach(d => {
    if (!d) return;
    out.total++;
    const st = d.status || "shared";
    if (st in out) out[st]++;
    else out.shared++;
  });
  return out;
}

export function summarizeMilestones(list) {
  const out = { total: 0, completed: 0, inProgress: 0, onHold: 0, notStarted: 0, published: 0 };
  (Array.isArray(list) ? list : []).forEach(m => {
    if (!m) return;
    out.total++;
    if (m.status === "completed") out.completed++;
    else if (m.status === "in_progress") out.inProgress++;
    else if (m.status === "on_hold") out.onHold++;
    else out.notStarted++;
    if (m.isPublished === true) out.published++;
  });
  return out;
}

function fmtDate(d, lang) {
  if (!d) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d).trim());
  if (!m) return String(d).slice(0, 20);
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString(lang === "id" ? "id-ID" : "en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtIsoShort(v, lang) {
  if (!v) return "";
  const ms = typeof v === "number" ? v : Date.parse(v);
  if (!ms || Number.isNaN(ms)) return "";
  return new Date(ms).toLocaleDateString(lang === "id" ? "id-ID" : "en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function badgeHTML(text, cls = "") {
  return `<span class="badge${cls ? " " + cls : ""}">${esc(text)}</span>`;
}

export function installOverviewStyles() {
  if (typeof document === "undefined" || document.getElementById("alsoOverviewStyles")) return;
  const st = document.createElement("style");
  st.id = "alsoOverviewStyles";
  st.textContent = `
.ov-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:16px}
.ov-kpi{background:var(--s);border:1px solid var(--line);border-radius:11px;padding:15px;min-width:0;display:flex;flex-direction:column;gap:6px;transition:border-color .15s}
.ov-kpi.clickable{cursor:pointer;text-align:left}
.ov-kpi.clickable:hover{border-color:var(--c)}
.ov-kpi-label{font-size:var(--fs-label,11px);letter-spacing:.7px;font-weight:700;color:var(--m);text-transform:uppercase}
.ov-kpi-num{font-size:24px;font-weight:750;line-height:1.15;color:var(--t);display:flex;align-items:baseline;gap:6px;flex-wrap:wrap}
.ov-kpi-foot{font-size:var(--fs-label,11px);color:var(--m);display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:2px}
.ov-grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(290px,.95fr);gap:14px;align-items:start}
.ov-col{display:flex;flex-direction:column;gap:14px;min-width:0}
.ov-ms-list{display:flex;flex-direction:column;gap:10px}
.ov-ms-item{display:flex;gap:12px;align-items:flex-start;padding:12px 13px;border:1px solid var(--line);border-radius:10px;background:var(--s2);min-width:0}
.ov-ms-dot{width:11px;height:11px;border-radius:50%;flex:none;margin-top:5px;background:#6d8294;border:2px solid transparent}
.ov-ms-dot.completed{background:var(--green,#28c993)}
.ov-ms-dot.in_progress{background:var(--b,#176b9a);box-shadow:0 0 0 3px rgba(23,107,154,.2)}
.ov-ms-dot.on_hold{background:var(--amber,#e5aa55)}
.ov-ms-body{flex:1;min-width:0}
.ov-ms-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.ov-ms-title{font-size:13.5px;font-weight:700;color:var(--t);overflow-wrap:anywhere}
.ov-ms-badges{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}
.ov-ms-summary{margin:6px 0 0;font-size:12.5px;line-height:1.5;color:var(--m);overflow-wrap:anywhere}
.ov-ms-meta{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:7px;font-size:11px;color:var(--m)}
.ov-ms-acts{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:9px}
.ov-ms-acts .btn{padding:4px 8px;font-size:11px;min-height:26px}
.ov-pub-pill{display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:20px;font-size:10.5px;font-weight:650;white-space:nowrap}
.ov-pub-pill.pub{background:#123528;color:#53d9a8;border:1px solid #1e5942}
.ov-pub-pill.draft{background:#1b2630;color:#9aa8b5;border:1px solid #2b3c4a}
.ov-empty{border:1px dashed var(--line);border-radius:10px;padding:20px 16px;text-align:center;color:var(--m)}
.ov-empty p{margin:0 0 12px;font-size:13px;line-height:1.55}
.ov-empty-acts{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
.ov-profile-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid var(--line);font-size:12.5px}
.ov-profile-row:first-of-type{border-top:0;padding-top:2px}
.ov-profile-row small{display:block;font-size:10.5px;letter-spacing:.5px;text-transform:uppercase;color:var(--m);margin-bottom:2px}
.ov-profile-row strong{display:block;font-size:13px;color:var(--t);overflow-wrap:anywhere}
.ov-owner-chip{display:inline-flex;align-items:center;gap:8px;margin-top:3px}
.ov-owner-chip .avatar{width:24px;height:24px;font-size:10px}
.ov-stage-list{display:flex;flex-direction:column;gap:6px}
.ov-stage-row{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:9px 11px;border:1px solid var(--line);border-radius:8px;background:var(--s2);color:var(--t);text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
.ov-stage-row:hover{border-color:var(--c)}
.ov-stage-row b{font-size:12.5px;font-weight:650}
.ov-stage-row small{display:block;font-size:11px;color:var(--m);margin-top:2px}
.ov-stage-count{font-size:16px;font-weight:800;min-width:26px;text-align:right;color:var(--t)}
.ov-activity-item{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:9px 0;border-top:1px solid var(--line)}
.ov-activity-item:first-of-type{border-top:0;padding-top:2px}
.ov-activity-item strong{display:block;font-size:12.5px;color:var(--t);overflow-wrap:anywhere}
.ov-activity-item small{display:block;font-size:11px;color:var(--m);margin-top:3px}
.ov-preview-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:11px 14px;border-radius:10px;border:1px solid #1d4a63;background:#0c2232;color:#d8ecf8;margin-bottom:14px;font-size:12.5px}
.ov-client-hero{background:var(--s);border:1px solid var(--line);border-radius:12px;padding:18px 20px;margin-bottom:14px}
.ov-client-hero h2{font-size:20px;margin:8px 0 6px}
.ov-client-hero p{margin:0;color:var(--m);font-size:13px;line-height:1.6}
.ov-client-meta{display:flex;flex-wrap:wrap;gap:14px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line);font-size:12px;color:var(--m)}
.ov-client-meta b{color:var(--t);font-weight:650}
.ov-client-box{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:11px 12px;border:1px solid var(--line);border-radius:9px;background:var(--s2)}
.badge.neutral{background:#1b2630;color:#a9b7c2}
:root[data-also-theme="light"] .ov-kpi{background:#FFFFFF;border-color:#DCE3E7}
:root[data-also-theme="light"] .ov-kpi.clickable:hover{border-color:#176B9A;background:#FAFCFD}
:root[data-also-theme="light"] .ov-ms-item{background:#F7F9FA;border-color:#DCE3E7}
:root[data-also-theme="light"] .ov-pub-pill.pub{background:#E8F6EF;color:#1D724F;border-color:#BFE3D1}
:root[data-also-theme="light"] .ov-pub-pill.draft{background:#EFF3F6;color:#5A6C7A;border-color:#D5DFE5}
:root[data-also-theme="light"] .ov-stage-row{background:#F7F9FA;border-color:#DCE3E7;color:#172B3A}
:root[data-also-theme="light"] .ov-stage-row:hover{background:#EAF1F5;border-color:#176B9A}
:root[data-also-theme="light"] .ov-preview-bar{background:#EAF1F5;border-color:#176B9A;color:#0C496F}
:root[data-also-theme="light"] .ov-client-hero{background:#FFFFFF;border-color:#DCE3E7}
:root[data-also-theme="light"] .ov-client-meta{border-color:#E5EBEE}
:root[data-also-theme="light"] .ov-client-box{background:#F7F9FA;border-color:#DCE3E7}
:root[data-also-theme="light"] .badge.neutral{background:#EFF3F6;color:#5A6C7A}
:root[data-also-theme="light"] .ov-profile-row,:root[data-also-theme="light"] .ov-activity-item{border-color:#E5EBEE}
@media(max-width:980px){.ov-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.ov-grid{grid-template-columns:1fr}}
@media(max-width:560px){.ov-kpis{grid-template-columns:1fr 1fr;gap:10px}.ov-kpi{padding:12px}.ov-kpi-num{font-size:20px}}
`;
  document.head.appendChild(st);
}

// Sanitized Client-Facing Project Overview (used for real Client accounts AND Owner's "Preview as Client").
// NEVER renders internal members, emails, Drive folder links, internal drafts, or internal reports.
export function renderClientOverviewHTML({
  summary = {},
  milestones = [],
  milestonesLoaded = false,
  lang = "en",
  avatarSpanHTML = null,
  isPreview = false
} = {}) {
  const published = (Array.isArray(milestones) ? milestones : []).filter(m => m && m.isPublished === true);
  const ms = summarizeMilestones(published);
  const ownerInfo = { name: summary.ownerName || T(lang, "Project Owner", "Owner Proyek"), photo: summary.ownerPhoto || "" };
  const ownerAvatar = typeof avatarSpanHTML === "function"
    ? avatarSpanHTML(ownerInfo)
    : `<span class="avatar">${esc(String(ownerInfo.name || "O").slice(0, 2).toUpperCase())}</span>`;

  const previewBar = isPreview
    ? `<div class="ov-preview-bar" data-client-preview-banner>
        <div><b>${T(lang, "Client View Preview", "Pratinjau Tampilan Klien")}</b> · ${T(lang, "This is exactly what your assigned Client sees. Internal team, unpublished drafts, chat, and Drive folders are completely hidden.", "Ini adalah tampilan persis yang dilihat Klien Anda. Tim internal, draf internal, obrolan, dan folder Drive tersembunyi sepenuhnya.")}</div>
        <button type="button" class="btn primary small" data-ov-exit-preview onclick="alsoOverview.toggleClientPreview(false)">${T(lang, "Exit preview", "Keluar pratinjau")}</button>
      </div>`
    : "";

  const hero = `<section class="ov-client-hero" data-client-portal-hero>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        ${badgeHTML(T(lang, "CLIENT PORTAL", "PORTAL KLIEN"), "blue")}
        ${summary.status ? badgeHTML(summary.status, "") : ""}
      </div>
      ${summary.code ? `<span class="tiny muted">${esc(summary.code)}</span>` : ""}
    </div>
    <h2>${esc(summary.projectName || T(lang, "Project Overview", "Ikhtisar Proyek"))}</h2>
    ${summary.description ? `<p>${esc(summary.description)}</p>` : ""}
    <div class="ov-client-meta">
      <div>${T(lang, "Project Owner", "Owner Proyek")}: <span class="ov-owner-chip" style="vertical-align:middle;margin-left:4px">${ownerAvatar}<b>${esc(ownerInfo.name)}</b></span></div>
      ${summary.location ? `<div>${T(lang, "Location", "Lokasi")}: <b>${esc(summary.location)}</b></div>` : ""}
      ${summary.contractPeriod ? `<div>${T(lang, "Period", "Periode")}: <b>${esc(summary.contractPeriod)}</b></div>` : ""}
      ${summary.template ? `<div>${T(lang, "Type", "Jenis")}: <b>${esc(summary.template)}</b></div>` : ""}
    </div>
  </section>`;

  const milestoneRows = published.map(m => {
    const meta = MILESTONE_META[m.status] || MILESTONE_META.not_started;
    const dates = [
      m.plannedDate ? `${T(lang, "Planned", "Rencana")}: ${esc(fmtDate(m.plannedDate, lang))}` : "",
      m.status === "completed" && m.completedAt ? `${T(lang, "Completed", "Selesai")}: ${esc(fmtDate(m.completedAt, lang))}` : ""
    ].filter(Boolean);
    return `<div class="ov-ms-item" data-client-milestone-id="${esc(m.id)}">
      <span class="ov-ms-dot ${esc(m.status)}" aria-hidden="true"></span>
      <div class="ov-ms-body">
        <div class="ov-ms-head">
          <span class="ov-ms-title">${esc(m.title)}</span>
          ${badgeHTML(T(lang, meta.en, meta.id), meta.cls)}
        </div>
        ${m.summary ? `<p class="ov-ms-summary">${esc(m.summary)}</p>` : ""}
        ${dates.length ? `<div class="ov-ms-meta">${dates.map(x => `<span>${x}</span>`).join("<span>·</span>")}</div>` : ""}
      </div>
    </div>`;
  }).join("");

  const milestonesCard = `<section class="card" id="ovClientMilestonesCard">
    <div class="sectiontop">
      <div>
        <h2>${T(lang, "Project milestones", "Milestone proyek")}</h2>
        <span class="tiny muted">${milestonesLoaded ? `${ms.completed} / ${ms.total} ${T(lang, "completed", "selesai")}` : T(lang, "Loading…", "Memuat…")}</span>
      </div>
    </div>
    ${!milestonesLoaded
      ? `<p class="muted tiny">${T(lang, "Loading published milestones…", "Memuat milestone yang dipublikasikan…")}</p>`
      : published.length
        ? `<div class="ov-ms-list">${milestoneRows}</div>`
        : `<div class="ov-empty"><p style="margin:0">${T(lang, "No project milestones have been published by the Project Owner yet.", "Belum ada milestone proyek yang dipublikasikan oleh Owner proyek.")}</p></div>`}
  </section>`;

  const deliverablesCard = `<section class="card" id="ovClientDeliverablesCard">
    <div class="sectiontop">
      <div>
        <h2>${T(lang, "Released deliverables", "Dokumen yang dirilis")}</h2>
        <span class="tiny muted">${T(lang, "Formal documents released by the Project Owner", "Dokumen resmi yang dirilis oleh Owner proyek")}</span>
      </div>
    </div>
    <div class="ov-empty">
      <p style="margin:0">${T(lang, "No deliverables have been formally released to the Client yet. Approved revisions released by the Project Owner will appear here for review.", "Belum ada dokumen resmi yang dirilis untuk Klien. Revisi yang disetujui dan dirilis oleh Owner proyek akan tampil di sini untuk ditinjau.")}</p>
    </div>
  </section>`;

  return previewBar + hero + `<div class="ov-grid"><div class="ov-col">${milestonesCard}</div><div class="ov-col">${deliverablesCard}</div></div>`;
}

export function renderOverviewHTML({
  project = {},
  role = "",
  milestones = [],
  milestonesLoaded = false,
  docs = [],
  docsLoaded = false,
  reports = [],
  reportsLoaded = false,
  driveConnected = false,
  driveFolderLink = "",
  clientAccess = null,
  clientPreview = false,
  lang = "en",
  avatarSpanHTML = null
} = {}) {
  const isOwner = role === "owner";
  if (isOwner && clientPreview) {
    const ownerInfo = (project.memberInfo && project.memberInfo[project.ownerUid]) || {};
    return renderClientOverviewHTML({
      summary: {
        projectName: project.name || "",
        code: project.code || "",
        description: project.description || "",
        location: project.location || "",
        template: project.template || "",
        contractPeriod: project.contractPeriod || "",
        status: project.status || "",
        ownerName: ownerInfo.name || T(lang, "Project Owner", "Owner Proyek"),
        ownerPhoto: ownerInfo.photo || ""
      },
      milestones,
      milestonesLoaded,
      lang,
      avatarSpanHTML,
      isPreview: true
    });
  }
  const canManage = role === "owner" || role === "admin";
  const ms = summarizeMilestones(milestones);
  const ds = summarizeDocs(docs);
  const rolesMap = project.roles || {};
  const memberCount = (project.memberUids || Object.keys(rolesMap)).length;
  const ownerUid = project.ownerUid || "";
  const ownerInfo = (project.memberInfo && project.memberInfo[ownerUid]) || { name: T(lang, "Project Owner", "Owner Proyek") };
  const ownerAvatar = typeof avatarSpanHTML === "function"
    ? avatarSpanHTML(ownerInfo)
    : `<span class="avatar">${esc(String(ownerInfo.name || "O").slice(0, 2).toUpperCase())}</span>`;

  const awaitingCount = ds.shared + ds.reviewed;
  const kpiMilestonesFoot = !milestonesLoaded
    ? `<span class="muted">${T(lang, "Loading milestones…", "Memuat milestone…")}</span>`
    : ms.total === 0
      ? `<span class="muted">${T(lang, "No milestones set yet", "Belum ada milestone")}</span>`
      : [
          ms.inProgress ? badgeHTML(`${ms.inProgress} ${T(lang, "in progress", "berjalan")}`, "blue") : "",
          ms.published ? badgeHTML(`${ms.published} ${T(lang, "client-visible", "tampil ke klien")}`, "") : `<span class="muted">${T(lang, "All internal drafts", "Semua masih draf internal")}</span>`
        ].filter(Boolean).join(" ");

  const roleCounts = Object.values(rolesMap).reduce((acc, r) => { acc[r] = (acc[r] || 0) + 1; return acc; }, {});
  const teamFoot = [
    roleCounts.admin ? `${roleCounts.admin} Admin` : "",
    roleCounts.contributor ? `${roleCounts.contributor} Contributor` : "",
    roleCounts.member ? `${roleCounts.member} Member` : "",
    roleCounts.viewer ? `${roleCounts.viewer} Viewer` : ""
  ].filter(Boolean).join(" · ") || T(lang, "Owner only", "Hanya Owner");

  const docFoot = !docsLoaded
    ? `<span class="muted">${T(lang, "Loading register…", "Memuat register…")}</span>`
    : ds.total === 0
      ? `<span class="muted">${T(lang, "No registered documents yet", "Belum ada dokumen terdaftar")}</span>`
      : [
          ds.published ? badgeHTML(`${ds.published} A1`, "") : "",
          awaitingCount ? badgeHTML(`${awaitingCount} ${T(lang, "in review", "diperiksa")}`, "blue") : "",
          ds.returned ? badgeHTML(`${ds.returned} ${T(lang, "returned", "revisi")}`, "amber") : ""
        ].filter(Boolean).join(" ");

  const driveBadge = driveFolderLink
    ? badgeHTML(T(lang, "Drive CDE ready", "Drive CDE aktif"), "")
    : badgeHTML(T(lang, "Drive not linked", "Drive belum terhubung"), "neutral");

  const kpis = `<div class="ov-kpis">
    <div class="ov-kpi">
      <div class="ov-kpi-label">${T(lang, "MILESTONES", "MILESTONE")}</div>
      <div class="ov-kpi-num">${milestonesLoaded ? `${ms.completed} <span class="tiny muted">/ ${ms.total} ${T(lang, "completed", "selesai")}</span>` : "—"}</div>
      <div class="ov-kpi-foot">${kpiMilestonesFoot}</div>
    </div>
    <button type="button" class="ov-kpi clickable" onclick="go('members')">
      <div class="ov-kpi-label">${T(lang, "PROJECT TEAM", "TIM PROYEK")}</div>
      <div class="ov-kpi-num">${memberCount} <span class="tiny muted">${T(lang, memberCount === 1 ? "member" : "members", "anggota")}</span></div>
      <div class="ov-kpi-foot"><span>${esc(teamFoot)}</span></div>
    </button>
    <button type="button" class="ov-kpi clickable" onclick="go('documents')">
      <div class="ov-kpi-label">${T(lang, "DOCUMENT REGISTER", "REGISTER DOKUMEN")}</div>
      <div class="ov-kpi-num">${docsLoaded ? ds.total : "—"} <span class="tiny muted">${T(lang, "documents", "dokumen")}</span></div>
      <div class="ov-kpi-foot">${docFoot}</div>
    </button>
    <div class="ov-kpi">
      <div class="ov-kpi-label">${T(lang, "PROJECT STATUS", "STATUS PROYEK")}</div>
      <div class="ov-kpi-num" style="font-size:18px">${esc(project.status || T(lang, "Active", "Aktif"))}</div>
      <div class="ov-kpi-foot">${driveBadge}${project.contractPeriod ? `<span>· ${esc(project.contractPeriod)}</span>` : ""}</div>
    </div>
  </div>`;

  // Configurable Project Milestones Card
  const milestoneRows = milestones.map((m, idx) => {
    const meta = MILESTONE_META[m.status] || MILESTONE_META.not_started;
    const canEditThis = isOwner || (canManage && !m.isPublished);
    const canMoveUp = idx > 0 && canEditThis && (isOwner || !milestones[idx - 1].isPublished);
    const canMoveDown = idx < milestones.length - 1 && canEditThis && (isOwner || !milestones[idx + 1].isPublished);
    const dates = [
      m.plannedDate ? `${T(lang, "Planned", "Rencana")}: ${esc(fmtDate(m.plannedDate, lang))}` : "",
      m.status === "completed" && m.completedAt ? `${T(lang, "Completed", "Selesai")}: ${esc(fmtDate(m.completedAt, lang))}` : ""
    ].filter(Boolean);
    return `<div class="ov-ms-item" data-milestone-id="${esc(m.id)}">
      <span class="ov-ms-dot ${esc(m.status)}" aria-hidden="true"></span>
      <div class="ov-ms-body">
        <div class="ov-ms-head">
          <span class="ov-ms-title">${esc(m.title)}</span>
          <span class="ov-ms-badges">
            ${badgeHTML(T(lang, meta.en, meta.id), meta.cls)}
            <span class="ov-pub-pill ${m.isPublished ? "pub" : "draft"}">${m.isPublished ? T(lang, "Client-visible", "Tampil ke Klien") : T(lang, "Internal Draft", "Draf Internal")}</span>
          </span>
        </div>
        ${m.summary ? `<p class="ov-ms-summary">${esc(m.summary)}</p>` : ""}
        ${dates.length ? `<div class="ov-ms-meta">${dates.map(x => `<span>${x}</span>`).join("<span>·</span>")}</div>` : ""}
        ${canEditThis || isOwner ? `<div class="ov-ms-acts">
          ${canEditThis ? `<button type="button" class="btn" data-ms-edit="${esc(m.id)}" onclick="alsoOverview.openMilestoneModal('${esc(m.id)}')">${T(lang, "Edit", "Ubah")}</button>` : ""}
          ${isOwner ? `<button type="button" class="btn" data-ms-publish="${esc(m.id)}" onclick="alsoOverview.togglePublish('${esc(m.id)}')">${m.isPublished ? T(lang, "Unpublish", "Sembunyikan") : T(lang, "Publish to Client", "Tampilkan ke Klien")}</button>` : ""}
          ${canMoveUp ? `<button type="button" class="btn" aria-label="${T(lang, "Move up", "Naikkan")}" onclick="alsoOverview.moveMilestone('${esc(m.id)}',-1)">↑</button>` : ""}
          ${canMoveDown ? `<button type="button" class="btn" aria-label="${T(lang, "Move down", "Turunkan")}" onclick="alsoOverview.moveMilestone('${esc(m.id)}',1)">↓</button>` : ""}
          ${canEditThis ? `<button type="button" class="btn danger" data-ms-delete="${esc(m.id)}" onclick="alsoOverview.deleteMilestone('${esc(m.id)}')">${T(lang, "Delete", "Hapus")}</button>` : ""}
        </div>` : ""}
      </div>
    </div>`;
  }).join("");

  const milestonesBody = !milestonesLoaded
    ? `<p class="muted tiny">${T(lang, "Loading project milestones…", "Memuat milestone proyek…")}</p>`
    : milestones.length
      ? `<div class="ov-ms-list">${milestoneRows}</div>`
      : `<div class="ov-empty">
          <p>${T(lang, "No project milestones configured yet. Add milestones tailored to your project stages and choose which ones to publish for Client visibility.", "Belum ada milestone proyek. Tambahkan milestone sesuai tahapan proyek Anda dan pilih mana yang ingin ditampilkan ke Klien.")}</p>
          ${canManage ? `<div class="ov-empty-acts">
            <button type="button" class="btn primary small" data-ms-add onclick="alsoOverview.openMilestoneModal()">＋ ${T(lang, "Add milestone", "Tambah milestone")}</button>
            <button type="button" class="btn small" data-ms-seed onclick="alsoOverview.loadStarterMilestones()">${T(lang, "Load AEC starter stages", "Muat tahapan standar proyek")}</button>
          </div>` : ""}
        </div>`;

  const milestonesCard = `<section class="card" id="ovMilestonesCard">
    <div class="sectiontop">
      <div>
        <h2>${T(lang, "Project milestones", "Milestone proyek")}</h2>
        <span class="tiny muted">${T(lang, "Configurable project stages · Owner controls Client visibility", "Tahapan proyek dapat disesuaikan · Owner mengatur visibilitas Klien")}</span>
      </div>
      ${canManage ? `<button type="button" class="btn primary small" data-ms-add onclick="alsoOverview.openMilestoneModal()">＋ ${T(lang, "Add milestone", "Tambah milestone")}</button>` : ""}
    </div>
    ${milestonesBody}
  </section>`;

  // Document Register Lifecycle Summary Card
  const stageRows = [
    ["shared",    T(lang, "Shared · Awaiting Admin Review", "Shared · Menunggu Pemeriksaan Admin"), T(lang, "Submitted revisions pending Admin review", "Revisi terkirim menunggu pemeriksaan Admin"), ds.shared, "amber"],
    ["reviewed",  T(lang, "Reviewed (S4) · Awaiting Owner Approval", "Reviewed (S4) · Menunggu Persetujuan Owner"), T(lang, "Admin-reviewed revisions ready for Owner sign-off", "Sudah diperiksa Admin, siap disetujui Owner"), ds.reviewed, "blue"],
    ["returned",  T(lang, "Returned for Revision", "Dikembalikan untuk Revisi"), T(lang, "Revisions needing updates and resubmission", "Revisi yang perlu diperbaiki dan dikirim ulang"), ds.returned, "red"],
    ["partial",   T(lang, "Partial Sign-Off (B1)", "Persetujuan Parsial (B1)"), T(lang, "Partially approved sheets published", "Lembar yang disetujui sebagian telah terbit"), ds.partial, "blue"],
    ["published", T(lang, "Published (A1)", "Diterbitkan (A1)"), T(lang, "Owner-approved final documents in CDE", "Dokumen akhir disetujui Owner di CDE"), ds.published, ""]
  ];

  const docSummaryCard = `<section class="card" id="ovDocSummaryCard">
    <div class="sectiontop">
      <div>
        <h2>${T(lang, "Document register summary", "Ringkasan register dokumen")}</h2>
        <span class="tiny muted">${T(lang, "Live lifecycle breakdown (informed by ISO 19650) · click any stage to filter", "Ringkasan siklus hidup langsung (terinspirasi ISO 19650) · klik tahap untuk memfilter")}</span>
      </div>
      <button type="button" class="btn small" onclick="go('documents')">${T(lang, "Open Register →", "Buka Register →")}</button>
    </div>
    ${!docsLoaded
      ? `<p class="muted tiny">${T(lang, "Loading document register…", "Memuat register dokumen…")}</p>`
      : `<div class="ov-stage-list">${stageRows.map(([key, label, sub, count, tone]) =>
          `<button type="button" class="ov-stage-row" data-ov-stage="${key}" onclick="alsoOverview.openStage('${key}')">
            <div><b>${esc(label)}</b><small>${esc(sub)}</small></div>
            <span class="ov-stage-count">${count > 0 ? badgeHTML(String(count), tone) : `<span class="muted">0</span>`}</span>
          </button>`
        ).join("")}</div>`}
  </section>`;

  // Project Profile Card
  const profileCard = `<section class="card" id="ovProfileCard">
    <div class="sectiontop">
      <h2>${T(lang, "Project profile", "Profil proyek")}</h2>
      ${canManage ? `<button type="button" class="btn small" data-ov-edit-profile onclick="openProjectDescriptionEditor()">${T(lang, "Edit profile", "Ubah profil")}</button>` : ""}
    </div>
    <div class="ov-profile-row"><div><small>${T(lang, "PROJECT CODE & TYPE", "KODE & JENIS PROYEK")}</small><strong>${esc(project.code || "—")} · ${esc(project.template || T(lang, "Custom Project", "Proyek Kustom"))}</strong></div></div>
    <div class="ov-profile-row"><div><small>${T(lang, "LOCATION", "LOKASI")}</small><strong>${esc(project.location || T(lang, "Not specified", "Belum ditentukan"))}</strong></div></div>
    <div class="ov-profile-row"><div><small>${T(lang, "CONTRACT / TARGET PERIOD", "PERIODE KONTRAK / TARGET")}</small><strong>${esc(project.contractPeriod || T(lang, "Not set yet", "Belum diatur"))}</strong></div></div>
    ${project.clientName ? `<div class="ov-profile-row"><div><small>${T(lang, "CLIENT / SPONSOR", "KLIEN / PEMBERI TUGAS")}</small><strong>${esc(project.clientName)}</strong></div></div>` : ""}
    <div class="ov-profile-row">
      <div>
        <small>${T(lang, "PROJECT OWNER", "OWNER PROYEK")}</small>
        <div class="ov-owner-chip">${ownerAvatar}<strong>${esc(ownerInfo.name || ownerInfo.email || "Owner")}</strong></div>
      </div>
    </div>
    <div class="ov-profile-row">
      <div><small>${T(lang, "GOOGLE DRIVE CDE", "GOOGLE DRIVE CDE")}</small><strong>${driveFolderLink ? T(lang, "Connected project folder", "Folder proyek terhubung") : T(lang, "Not connected yet", "Belum terhubung")}</strong></div>
      ${driveFolderLink
        ? `<a class="btn small" href="${esc(driveFolderLink)}" target="_blank" rel="noopener">${T(lang, "Open Drive", "Buka Drive")}</a>`
        : `<button type="button" class="btn small" onclick="go('folders')">${T(lang, "Set up", "Atur")}</button>`}
    </div>
  </section>`;

  // Recent Activity & Reports Card (real latest documents + real reports, zero fake feed items!)
  const recentDocs = (Array.isArray(docs) ? docs : [])
    .slice()
    .sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")))
    .slice(0, 5);
  const recentReports = (Array.isArray(reports) ? reports : []).slice(0, 4);

  const stageLabelMap = {
    shared: [T(lang, "Shared", "Shared"), "amber"],
    reviewed: [T(lang, "Reviewed S4", "Reviewed S4"), "blue"],
    returned: [T(lang, "Returned", "Revisi"), "red"],
    partial: [T(lang, "Partial B1", "Parsial B1"), "blue"],
    published: [T(lang, "Published A1", "Terbit A1"), ""],
    archived: [T(lang, "Archived", "Arsip"), "neutral"]
  };

  const recentDocsHTML = recentDocs.length
    ? recentDocs.map(d => {
        const sl = stageLabelMap[d.status || "shared"] || stageLabelMap.shared;
        const when = fmtIsoShort(d.updatedAt || d.createdAt, lang);
        return `<div class="ov-activity-item">
          <div style="min-width:0;flex:1">
            <strong>${esc(d.title || d.fileName || d.id)}${d.revCode ? ` <span class="tiny muted">· ${esc(d.revCode)}</span>` : ""}</strong>
            <small>${esc(d.ownerName || "")}${when ? ` · ${esc(when)}` : ""}</small>
          </div>
          ${badgeHTML(sl[0], sl[1])}
        </div>`;
      }).join("")
    : `<p class="tiny muted" style="margin:0">${docsLoaded ? T(lang, "No document updates yet.", "Belum ada pembaruan dokumen.") : T(lang, "Loading…", "Memuat…")}</p>`;

  const recentReportsHTML = recentReports.length
    ? recentReports.map(r => `<div class="ov-activity-item">
        <div style="min-width:0;flex:1">
          <strong>${esc(r.title || T(lang, "Project report", "Laporan proyek"))}</strong>
          <small>${esc(r.type || "")}${r.period ? ` · ${esc(r.period)}` : ""}${r.author ? ` · ${esc(r.author)}` : ""}</small>
        </div>
        <button type="button" class="btn small" onclick="alsoReports.open('${esc(r.id)}')">${T(lang, "View", "Lihat")}</button>
      </div>`).join("")
    : `<p class="tiny muted" style="margin:0">${reportsLoaded ? T(lang, "No project reports submitted yet.", "Belum ada laporan proyek.") : T(lang, "Loading reports…", "Memuat laporan…")}</p>`;

  const activityCard = `<section class="card" id="ovActivityCard">
    <div class="sectiontop">
      <h2>${T(lang, "Recent documents", "Dokumen terbaru")}</h2>
      <button type="button" class="btn small" onclick="go('connect')">${T(lang, "Open Chat →", "Buka Obrolan →")}</button>
    </div>
    ${recentDocsHTML}
    <div class="sectiontop" style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line)">
      <h2>${T(lang, "Recent reports", "Laporan terbaru")}</h2>
      <button type="button" class="btn small" onclick="openReportModal()">＋ ${T(lang, "New report", "Laporan baru")}</button>
    </div>
    ${recentReportsHTML}
  </section>`;

  // Owner-only Client Portal Management Card (1 external Client account per project)
  const activeClient = clientAccess && clientAccess.status === "active" && clientAccess.clientUid ? clientAccess : null;
  const clientPortalCard = isOwner ? `<section class="card" id="ovClientPortalCard">
    <div class="sectiontop">
      <div>
        <h2>${T(lang, "Client Portal", "Portal Klien")}</h2>
        <span class="tiny muted">${T(lang, "Isolated external view · limit 1 Client account per project", "Tampilan eksternal terisolasi · maksimal 1 akun Klien per proyek")}</span>
      </div>
      <button type="button" class="btn small" data-ov-preview-client onclick="alsoOverview.toggleClientPreview(true)">${T(lang, "Preview as Client", "Pratinjau Klien")}</button>
    </div>
    ${activeClient
      ? `<div class="ov-client-box">
          <div style="min-width:0;flex:1">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <b>${esc(activeClient.clientName || activeClient.clientEmail)}</b>
              ${badgeHTML(T(lang, "Active Client", "Klien Aktif"), "")}
            </div>
            <small class="muted" style="display:block;margin-top:3px">${esc(activeClient.clientEmail || "")}</small>
          </div>
          <button type="button" class="btn small danger" data-ov-revoke-client onclick="alsoOverview.revokeClient()">${T(lang, "Revoke access", "Cabut akses")}</button>
        </div>`
      : `<div class="ov-empty" style="padding:14px">
          <p style="margin:0 0 10px;font-size:12.5px">${T(lang, "No external Client assigned yet. Your Client will only see sanitized project details and milestones you explicitly publish.", "Belum ada Klien eksternal yang ditetapkan. Klien Anda hanya melihat info proyek tersaring dan milestone yang Anda publikasikan.")}</p>
          <button type="button" class="btn primary small" data-ov-assign-client onclick="alsoOverview.openAssignClientModal()">＋ ${T(lang, "Assign Client", "Tetapkan Klien")}</button>
        </div>`}
  </section>` : "";

  return kpis + `<div class="ov-grid"><div class="ov-col">${milestonesCard}${docSummaryCard}</div><div class="ov-col">${clientPortalCard}${profileCard}${activityCard}</div></div>`;
}

export function createProjectOverview({
  data,
  getProject,
  getUser,
  getRole,
  getLang,
  getDocs,
  isDocsLoaded,
  loadDocs,
  getReports,
  isReportsLoaded,
  watchReports,
  getContacts,
  getDriveFolderLink,
  avatarSpanHTML,
  openModal,
  closeModal,
  toast,
  onChange,
  onOpenStage
}) {
  installOverviewStyles();
  const S = { milestones: [], loaded: false, unwatch: null, clientAccess: null, unwatchClient: null, clientPreview: false, started: false };
  const lang = () => (typeof getLang === "function" && getLang() === "id" ? "id" : "en");
  const t = (en, id) => T(lang(), en, id);

  const api = {
    get state() { return S; },
    ensureStarted() {
      const p = getProject();
      if (!p || !p.id) return;
      if (!S.started) {
        S.started = true;
        if (data && typeof data.watchProjectMilestones === "function") {
          S.unwatch = data.watchProjectMilestones(
            p.id,
            rows => { S.milestones = rows; S.loaded = true; if (typeof onChange === "function") onChange(); },
            e => { console.error("ALSO milestones:", e); S.loaded = true; if (typeof onChange === "function") onChange(); }
          );
        }
        if (getRole() === "owner" && data && typeof data.watchClientPortalAccess === "function") {
          S.unwatchClient = data.watchClientPortalAccess(
            p.id,
            acc => { S.clientAccess = acc; if (typeof onChange === "function") onChange(); },
            e => console.warn("ALSO clientPortal access:", e && e.code || e)
          );
        }
        if (typeof loadDocs === "function") loadDocs();
        if (typeof watchReports === "function") watchReports();
      }
    },
    stop() {
      if (S.unwatch) { try { S.unwatch(); } catch (e) {} S.unwatch = null; }
      if (S.unwatchClient) { try { S.unwatchClient(); } catch (e) {} S.unwatchClient = null; }
      S.started = false;
    },
    render() {
      api.ensureStarted();
      const link = typeof getDriveFolderLink === "function" ? getDriveFolderLink() : "";
      return renderOverviewHTML({
        project: getProject() || {},
        role: getRole() || "",
        milestones: S.milestones,
        milestonesLoaded: S.loaded,
        docs: typeof getDocs === "function" ? getDocs() : [],
        docsLoaded: typeof isDocsLoaded === "function" ? isDocsLoaded() : false,
        reports: typeof getReports === "function" ? getReports() : [],
        reportsLoaded: typeof isReportsLoaded === "function" ? isReportsLoaded() : false,
        driveConnected: !!link,
        driveFolderLink: link,
        clientAccess: S.clientAccess,
        clientPreview: S.clientPreview,
        lang: lang(),
        avatarSpanHTML
      });
    },
    toggleClientPreview(on) {
      if (getRole() !== "owner") return;
      S.clientPreview = typeof on === "boolean" ? on : !S.clientPreview;
      if (typeof onChange === "function") onChange();
    },
    async syncClientSummary() {
      const p = getProject(), u = getUser();
      if (!p || !u || getRole() !== "owner" || !data || typeof data.syncClientPortalSummary !== "function") return;
      try { await data.syncClientPortalSummary(p, u, S.clientAccess); } catch (e) { console.warn("ALSO client summary sync:", e && e.code || e); }
    },
    openAssignClientModal() {
      const p = getProject();
      if (!p || getRole() !== "owner") return;
      const inProj = new Set(p.memberUids || []);
      const contacts = (typeof getContacts === "function" ? getContacts() : [])
        .filter(c => c && c.status === "accepted" && c.other && c.other.uid && !inProj.has(c.other.uid));
      const pickHTML = contacts.length
        ? `<div class="field full"><label>${t("OR PICK FROM YOUR CONTACTS", "ATAU PILIH DARI KONTAK ANDA")}</label><div class="pick-list">${contacts.map(c =>
            `<div class="person">${typeof avatarSpanHTML === "function" ? avatarSpanHTML(c.other) : ""}<div class="who"><b>${esc(c.other.name || c.other.email)}</b><small>${esc(c.other.email || "")}</small></div><button type="button" class="btn small primary" onclick="alsoOverview.assignClientEmail('${esc(c.other.email || "")}')">${t("Assign", "Tetapkan")}</button></div>`
          ).join("")}</div></div>`
        : "";
      openModal(t("Assign External Client", "Tetapkan Klien Eksternal"), `<div class="reportform">
        <div class="field full"><p class="field-help" style="margin:0">${t("Limit: 1 external Client account per project. The Client can only access this project's isolated Client Portal (sanitized header and published milestones) — never internal chat, internal members, drafts, or Google Drive folders.", "Batas: 1 akun Klien eksternal per proyek. Klien hanya dapat mengakses Portal Klien terisolasi (info tersaring dan milestone yang dipublikasikan) — tidak pernah obrolan internal, anggota internal, draf, atau folder Google Drive.")}</p></div>
        <div class="field full"><label for="ovClientEmailInput">${t("CLIENT ALSO ACCOUNT EMAIL", "EMAIL AKUN ALSO KLIEN")}</label><div class="inline-form"><input id="ovClientEmailInput" type="email" autocomplete="off" placeholder="client@company.com" onkeydown="if(event.key==='Enter'){event.preventDefault();alsoOverview.assignClientEmail()}"><button type="button" class="btn primary" id="ovClientAssignBtn" onclick="alsoOverview.assignClientEmail()">${t("Assign Client", "Tetapkan Klien")}</button></div></div>
        <div class="field full" id="ovClientAssignResult"></div>
        ${pickHTML}
        <div class="field full" style="display:flex;justify-content:flex-end"><button type="button" class="btn" onclick="closeModal()">${t("Close", "Tutup")}</button></div>
      </div>`);
      setTimeout(() => { const el = document.getElementById("ovClientEmailInput"); if (el) el.focus(); }, 20);
    },
    async assignClientEmail(presetEmail = "") {
      const p = getProject(), u = getUser();
      if (!p || !u || getRole() !== "owner") return;
      const inp = document.getElementById("ovClientEmailInput");
      const out = document.getElementById("ovClientAssignResult");
      const btn = document.getElementById("ovClientAssignBtn");
      const email = data.normEmail ? data.normEmail(presetEmail || (inp && inp.value)) : String(presetEmail || (inp && inp.value) || "").trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (out) out.innerHTML = `<div class="notice warn">${t("Enter a valid email address.", "Masukkan alamat email yang valid.")}</div>`;
        return;
      }
      if (btn) btn.disabled = true;
      if (out) out.innerHTML = `<p class="tiny muted">${t("Looking up ALSO account…", "Mencari akun ALSO…")}</p>`;
      try {
        const account = await data.findAccount(email);
        if (!account || !account.uid) {
          const link = data.appLink ? data.appLink() : location.origin + "/";
          const msg = lang() === "id"
            ? `Halo, silakan daftar akun ALSO Project Assistant menggunakan email ${email} di ${link} dan konfirmasi email Anda agar saya dapat memberikan akses Portal Klien untuk proyek "${p.name || ""}".`
            : `Hello, please sign up for ALSO Project Assistant using ${email} at ${link} and confirm your email so I can grant you Client Portal access for "${p.name || ""}".`;
          const wa = "https://wa.me/?text=" + encodeURIComponent(msg);
          const gm = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(email) + "&su=" + encodeURIComponent(t(`Client Portal access for ${p.name || "project"}`, `Akses Portal Klien untuk ${p.name || "proyek"}`)) + "&body=" + encodeURIComponent(msg);
          if (out) out.innerHTML = `<div class="notice warn">${t(`No verified ALSO account found for ${esc(email)} yet. Ask your Client to sign up and confirm their email first, then assign them here:`, `Belum ada akun ALSO terverifikasi untuk ${esc(email)}. Minta Klien mendaftar dan mengonfirmasi email dulu, lalu tetapkan di sini:`)}<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><a class="btn small" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a><a class="btn small" href="${esc(gm)}" target="_blank" rel="noopener">Gmail</a></div></div>`;
          if (btn) btn.disabled = false;
          return;
        }
        await data.assignProjectClient(p, u, account, S.clientAccess);
        closeModal();
        toast(t(`${account.name || email} assigned as Project Client.`, `${account.name || email} ditetapkan sebagai Klien Proyek.`));
      } catch (e) {
        if (out) out.innerHTML = `<div class="notice warn">${esc(data.errorText ? data.errorText(e) : String(e.message || e))}</div>`;
        if (btn) btn.disabled = false;
      }
    },
    async revokeClient() {
      const p = getProject(), u = getUser();
      if (!p || !u || getRole() !== "owner" || !S.clientAccess) return;
      const who = S.clientAccess.clientName || S.clientAccess.clientEmail || t("this Client", "Klien ini");
      if (typeof confirm === "function" && !confirm(t(`Revoke Client Portal access for ${who}? They will lose access immediately.`, `Cabut akses Portal Klien untuk ${who}? Akses mereka akan langsung berhenti.`))) return;
      try {
        await data.revokeProjectClient(p, u, S.clientAccess);
        toast(t("Client Portal access revoked.", "Akses Portal Klien dicabut."));
      } catch (e) { toast(data.errorText ? data.errorText(e) : String(e.message || e)); }
    },
    openStage(stage) {
      if (typeof onOpenStage === "function") onOpenStage(stage);
    },
    openMilestoneModal(id = "") {
      const role = getRole();
      const isOwner = role === "owner";
      const canManage = isOwner || role === "admin";
      if (!canManage) return;
      const existing = id ? S.milestones.find(x => x.id === id) : null;
      if (existing && existing.isPublished && !isOwner) {
        toast(t("Only the Project Owner can edit a Client-published milestone.", "Hanya Owner proyek yang dapat mengubah milestone yang sudah ditampilkan ke Klien."));
        return;
      }
      const status = (existing && existing.status) || "not_started";
      const opts = Object.entries(MILESTONE_META).map(([k, v]) => `<option value="${k}"${k === status ? " selected" : ""}>${esc(t(v.en, v.id))}</option>`).join("");
      openModal(
        existing ? t("Edit milestone", "Ubah milestone") : t("Add milestone", "Tambah milestone"),
        `<div class="reportform">
          <div class="field full">
            <label for="ovMsTitle">${t("MILESTONE TITLE *", "JUDUL MILESTONE *")}</label>
            <input id="ovMsTitle" type="text" maxlength="140" value="${esc(existing ? existing.title : "")}" placeholder="${t("e.g. Detailed Engineering Design (DED)", "mis. Perencanaan Teknis Terinci (DED)")}">
          </div>
          <div class="field">
            <label for="ovMsStatus">${t("STATUS", "STATUS")}</label>
            <select id="ovMsStatus" onchange="var c=document.getElementById('ovMsCompletedWrap');if(c)c.hidden=this.value!=='completed'">${opts}</select>
          </div>
          <div class="field">
            <label for="ovMsPlanned">${t("PLANNED DATE (OPTIONAL)", "TANGGAL RENCANA (OPSIONAL)")}</label>
            <input id="ovMsPlanned" type="date" value="${esc(existing ? (existing.plannedDate || "") : "")}">
          </div>
          <div class="field full" id="ovMsCompletedWrap" ${status === "completed" ? "" : "hidden"}>
            <label for="ovMsCompleted">${t("ACTUAL COMPLETION DATE (OPTIONAL)", "TANGGAL SELESAI AKTUAL (OPSIONAL)")}</label>
            <input id="ovMsCompleted" type="date" value="${esc(existing ? (existing.completedAt || "") : "")}">
          </div>
          <div class="field full">
            <label for="ovMsSummary">${t("SHORT UPDATE SUMMARY (OPTIONAL, CLIENT-SAFE)", "RINGKASAN PEMBARUAN SINGKAT (OPSIONAL, AMAN UNTUK KLIEN)")}</label>
            <textarea id="ovMsSummary" rows="3" maxlength="500" placeholder="${t("High-level milestone status note (no internal engineering drafts).", "Catatan status milestone tingkat tinggi (tanpa catatan internal).")}">${esc(existing ? (existing.summary || "") : "")}</textarea>
          </div>
          <div class="field full">
            ${isOwner
              ? `<label style="display:flex;align-items:center;gap:8px;cursor:pointer;text-transform:none;letter-spacing:0;color:var(--t)"><input type="checkbox" id="ovMsPublished" ${existing && existing.isPublished ? "checked" : ""} style="width:17px;height:17px;accent-color:var(--b)"><span>${t("Publish to Client (marks this milestone visible for Client Portal)", "Tampilkan ke Klien (menandai milestone ini terlihat di Portal Klien)")}</span></label>`
              : `<p class="tiny muted" style="margin:0">${t("Saved as an Internal Draft. Only the Project Owner can publish milestones to the Client.", "Disimpan sebagai Draf Internal. Hanya Owner proyek yang dapat menampilkannya ke Klien.")}</p>`}
          </div>
          <div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row">
            <button type="button" class="btn" onclick="closeModal()">${t("Cancel", "Batal")}</button>
            <button type="button" class="btn primary" id="ovMsSaveBtn" onclick="alsoOverview.saveMilestone('${esc(id)}')">${existing ? t("Save changes", "Simpan perubahan") : t("Add milestone", "Tambah milestone")}</button>
          </div>
        </div>`
      );
      setTimeout(() => { const el = document.getElementById("ovMsTitle"); if (el) el.focus(); }, 20);
    },
    async saveMilestone(id = "") {
      const p = getProject(), u = getUser(), role = getRole();
      if (!p || !p.id || !u) return;
      const titleEl = document.getElementById("ovMsTitle");
      const title = String(titleEl ? titleEl.value : "").trim();
      if (!title) { toast(t("Enter a milestone title.", "Masukkan judul milestone.")); if (titleEl) titleEl.focus(); return; }
      const status = String((document.getElementById("ovMsStatus") || {}).value || "not_started");
      const plannedDate = String((document.getElementById("ovMsPlanned") || {}).value || "").trim();
      const completedAt = status === "completed" ? String((document.getElementById("ovMsCompleted") || {}).value || "").trim() : "";
      const summary = String((document.getElementById("ovMsSummary") || {}).value || "").trim();
      const pubEl = document.getElementById("ovMsPublished");
      const isPublished = role === "owner" ? !!(pubEl && pubEl.checked) : false;
      const btn = document.getElementById("ovMsSaveBtn");
      if (btn) { btn.disabled = true; btn.textContent = t("Saving…", "Menyimpan…"); }
      try {
        const existing = id ? S.milestones.find(x => x.id === id) : null;
        if (existing) {
          await data.updateProjectMilestone(p.id, u, id, { title, status, plannedDate, completedAt, summary, isPublished, displayOrder: existing.displayOrder }, existing);
          toast(t("Milestone updated.", "Milestone diperbarui."));
        } else {
          const nextOrder = S.milestones.length ? Math.max(...S.milestones.map(x => Number(x.displayOrder) || 0)) + 1 : 0;
          await data.createProjectMilestone(p.id, u, { title, status, plannedDate, completedAt, summary, isPublished, displayOrder: nextOrder });
          toast(t("Milestone added.", "Milestone ditambahkan."));
        }
        closeModal();
      } catch (e) {
        toast(data.errorText ? data.errorText(e) : String(e.message || e));
        if (btn) { btn.disabled = false; btn.textContent = id ? t("Save changes", "Simpan perubahan") : t("Add milestone", "Tambah milestone"); }
      }
    },
    async togglePublish(id) {
      const p = getProject(), u = getUser();
      if (!p || !p.id || !u || getRole() !== "owner") return;
      const m = S.milestones.find(x => x.id === id); if (!m) return;
      const next = !m.isPublished;
      try {
        await data.updateProjectMilestone(p.id, u, id, { isPublished: next }, m);
        toast(next ? t("Milestone published for Client visibility.", "Milestone ditampilkan untuk Klien.") : t("Milestone moved back to Internal Draft.", "Milestone dikembalikan ke Draf Internal."));
      } catch (e) { toast(data.errorText ? data.errorText(e) : String(e.message || e)); }
    },
    async moveMilestone(id, dir) {
      const p = getProject(), u = getUser();
      if (!p || !p.id || !u) return;
      const idx = S.milestones.findIndex(x => x.id === id);
      const swap = idx + (dir < 0 ? -1 : 1);
      if (idx < 0 || swap < 0 || swap >= S.milestones.length) return;
      const ids = S.milestones.map(x => x.id);
      [ids[idx], ids[swap]] = [ids[swap], ids[idx]];
      try {
        await data.reorderProjectMilestones(p.id, u, ids);
      } catch (e) { toast(data.errorText ? data.errorText(e) : String(e.message || e)); }
    },
    async deleteMilestone(id) {
      const p = getProject();
      if (!p || !p.id) return;
      const m = S.milestones.find(x => x.id === id); if (!m) return;
      if (typeof confirm === "function" && !confirm(t(`Delete milestone "${m.title}"?`, `Hapus milestone "${m.title}"?`))) return;
      try {
        await data.deleteProjectMilestone(p.id, id);
        toast(t("Milestone deleted.", "Milestone dihapus."));
      } catch (e) { toast(data.errorText ? data.errorText(e) : String(e.message || e)); }
    },
    async loadStarterMilestones() {
      const p = getProject(), u = getUser(), role = getRole();
      if (!p || !p.id || !u || (role !== "owner" && role !== "admin")) return;
      try {
        const isID = lang() === "id";
        for (let i = 0; i < STARTER_MILESTONES.length; i++) {
          const s = STARTER_MILESTONES[i];
          await data.createProjectMilestone(p.id, u, {
            title: isID ? s.id : s.en,
            summary: isID ? s.summaryId : s.summaryEn,
            status: i === 0 ? "in_progress" : "not_started",
            displayOrder: i,
            isPublished: false
          });
        }
        toast(t("Starter milestones loaded as Internal Drafts.", "Tahapan awal dimuat sebagai Draf Internal."));
      } catch (e) { toast(data.errorText ? data.errorText(e) : String(e.message || e)); }
    }
  };
  return api;
}
