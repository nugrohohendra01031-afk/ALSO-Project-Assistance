// ALSO Project Assistant: starter working-folder presets, folder signature codes, and blueprint helpers.
// Every preset is only an editable starting point; Owner and Admin can add, rename, or remove folders at any time.
// Custom Project starts empty so the Owner/Admin defines the exact institutional folder standard before creation.

export const FOLDER_CODE_RE = /^[A-Z0-9][A-Z0-9-]{1,15}$/;
export const BLUEPRINT_MAX = 60;

// Indonesian construction roles + general project categories. Each entry: { path, code }.
export const FOLDER_PRESETS = {
  "Construction — Design & Planning (Perencana)": {
    descEn: "KAK & contract, survey, reports, DED drawings (Architecture/Structure/MEP/Civil), BOQ/specs, tender.",
    descId: "KAK & kontrak, survei, laporan, gambar DED (Arsitektur/Struktur/MEP/Sipil), RAB/spektek, dokumen tender.",
    folders: [
      { path: "01. KAK & Kontrak", code: "ADM" },
      { path: "02. Survey & Data Primer", code: "SRV" },
      { path: "03. Laporan", code: "LAP" },
      { path: "04. Gambar DED/Arsitektur", code: "DED-ARS" },
      { path: "04. Gambar DED/Struktur", code: "DED-STR" },
      { path: "04. Gambar DED/MEP", code: "DED-MEP" },
      { path: "04. Gambar DED/Sipil", code: "DED-SPL" },
      { path: "05. RAB & Spesifikasi Teknis", code: "RAB" },
      { path: "06. Dokumen Tender", code: "TND" }
    ]
  },
  "Construction — Contractor (Kontraktor)": {
    descEn: "Contract, shop drawings, material approvals, progress reports, QA-QC, backup data/MC, as-built & PHO-FHO.",
    descId: "Kontrak, shop drawings, persetujuan material, laporan progres, QA-QC, backup data/MC, as-built & PHO-FHO.",
    folders: [
      { path: "01. Kontrak & Administrasi", code: "ADM" },
      { path: "02. Shop Drawings", code: "SHP" },
      { path: "03. Material Approval & Metode Kerja", code: "MAT" },
      { path: "04. Laporan Progres", code: "LAP" },
      { path: "05. QA-QC & Uji Lab", code: "QAQC" },
      { path: "06. Backup Data & MC", code: "MC" },
      { path: "07. As-Built & PHO-FHO", code: "ASB" }
    ]
  },
  "Construction — Supervision & MK (Pengawas)": {
    descEn: "Administration & PCM/SCM minutes, shop drawing review, field inspection/NCR, progress S-curve, opname & reports.",
    descId: "Administrasi & rapat (PCM/SCM), review shop drawing, pengawasan lapangan/NCR, kurva S, opname & laporan.",
    folders: [
      { path: "01. Administrasi & Rapat", code: "ADM" },
      { path: "02. Review Shop Drawing & Material", code: "REV" },
      { path: "03. Pengawasan Lapangan & NCR", code: "NCR" },
      { path: "04. Evaluasi Progres & Kurva S", code: "PRG" },
      { path: "05. Opname & Berita Acara", code: "BA" },
      { path: "06. Laporan Pengawasan", code: "LAP" }
    ]
  },
  "Construction & Engineering": {
    descEn: "Full project (Owner / PPK): contract, DED drawings, shop drawings, BOQ, site reports and as-built handover.",
    descId: "Proyek penuh (Owner / PPK): kontrak, gambar DED, shop drawings, BOQ, laporan lapangan, dan serah terima as-built.",
    folders: [
      { path: "01. Administration & Contract", code: "ADM" },
      { path: "02. DED/Architecture", code: "DED-ARS" },
      { path: "02. DED/Structure", code: "DED-STR" },
      { path: "02. DED/MEP", code: "DED-MEP" },
      { path: "03. Shop Drawings", code: "SHP" },
      { path: "04. BOQ & Specifications", code: "BOQ" },
      { path: "05. Site Reports & QA-QC", code: "SITE" },
      { path: "06. As-Built & Handover", code: "ASB" }
    ]
  },
  "Software Development": {
    descEn: "Product specs, architecture & design, QA & test reports, releases.",
    descId: "Spesifikasi produk, arsitektur & desain, laporan QA & pengujian, rilis.",
    folders: [
      { path: "01. Product & Specs", code: "SPEC" },
      { path: "02. Architecture & Design", code: "ARCH" },
      { path: "03. QA & Test Reports", code: "QA" },
      { path: "04. Releases & Ops", code: "REL" }
    ]
  },
  "Business & Corporate": {
    descEn: "Governance & policies, proposals & contracts, finance & reports, deliverables.",
    descId: "Tata kelola & kebijakan, proposal & kontrak, keuangan & laporan, hasil kerja.",
    folders: [
      { path: "01. Governance & Policies", code: "GOV" },
      { path: "02. Proposals & Contracts", code: "CTR" },
      { path: "03. Finance & Reports", code: "FIN" },
      { path: "04. Deliverables", code: "DEL" }
    ]
  },
  "Research & Development": {
    descEn: "Proposals & literature, data & methodology, findings & reports, publications.",
    descId: "Proposal & literatur, data & metodologi, temuan & laporan, publikasi.",
    folders: [
      { path: "01. Proposals & Literature", code: "LIT" },
      { path: "02. Data & Methodology", code: "DATA" },
      { path: "03. Findings & Reports", code: "RPT" },
      { path: "04. Publications", code: "PUB" }
    ]
  },
  "Events & Organisation": {
    descEn: "Planning & schedule, vendors & logistics, marketing & media, reports.",
    descId: "Perencanaan & jadwal, vendor & logistik, pemasaran & media, laporan.",
    folders: [
      { path: "01. Planning & Schedule", code: "PLN" },
      { path: "02. Vendors & Logistics", code: "LOG" },
      { path: "03. Marketing & Media", code: "MKT" },
      { path: "04. Reports", code: "RPT" }
    ]
  },
  "Custom Project": {
    descEn: "Define your own working folders and codes to match your institution's exact standard.",
    descId: "Tentukan sendiri folder kerja dan kode sesuai standar instansi Anda.",
    folders: []
  }
};

export const PRESET_NAMES = Object.keys(FOLDER_PRESETS);

export function presetFolders(name) {
  const p = FOLDER_PRESETS[name];
  return p ? p.folders.map(x => ({ path: x.path, code: x.code })) : [];
}

// Clean a user-typed folder code to ^[A-Z0-9][A-Z0-9-]{1,15}$ (or "" if invalid/empty).
export function normalizeFolderCode(raw) {
  const s = String(raw || "").toUpperCase().replace(/[^A-Z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 16);
  return FOLDER_CODE_RE.test(s) ? s : "";
}

// Derive a short signature code from a folder path, e.g. "04. Gambar DED/Struktur" -> "DED-STR".
export function makeFolderCode(path) {
  const segs = String(path || "").split(/[\\/]+/).map(s => s.trim()).filter(Boolean);
  if (!segs.length) return "DOC";
  const stop = new Set(["AND", "DAN", "THE", "OF", "GAMBAR", "FOLDER", "DOKUMEN", "DATA", "FILE"]);
  const tokenOf = seg => {
    const clean = seg.replace(/^[0-9]+[.)\s-]+/, "").trim();
    const words = clean.replace(/[^A-Za-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
    const useful = words.filter(w => !stop.has(w.toUpperCase()));
    const pick = useful.length ? useful : words;
    if (!pick.length) return "";
    if (pick.length === 1) return pick[0].toUpperCase().slice(0, 4);
    const first = pick[0].toUpperCase();
    if (first.length <= 4 && /^[A-Z0-9]+$/.test(first)) return first;
    return pick.slice(0, 3).map(w => w[0].toUpperCase()).join("");
  };
  const parts = segs.slice(-2).map(tokenOf).filter(Boolean);
  let code = normalizeFolderCode(parts.join("-"));
  if (!code) {
    const raw = segs[segs.length - 1].replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6);
    code = normalizeFolderCode(raw.length >= 2 ? raw : (raw + "DOC"));
  }
  if (/^(?:S[0-7]|A[0-9]{1,2}|B[0-9]{1,2}|CR)$/.test(code)) code = "F-" + code;
  return code || "DOC";
}

// Sanitize a folder path into slash-separated segments (no empty, dot, or traversal segments; max 4 levels).
export function cleanFolderPath(raw) {
  const segs = String(raw || "").split(/[\\/]+/).map(s => s.trim().replace(/\s+/g, " ").slice(0, 80))
    .filter(s => s && s !== "." && s !== "..").slice(0, 4);
  return segs.join("/");
}

// Sanitize a list of { path, code } working folders (deduplicated by lower-case path).
export function cleanBlueprint(list) {
  const out = [], seen = new Set();
  for (const item of (Array.isArray(list) ? list : [])) {
    const path = cleanFolderPath(typeof item === "string" ? item : item && item.path);
    if (!path) continue;
    const key = path.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const code = normalizeFolderCode(typeof item === "object" && item ? item.code : "") || makeFolderCode(path);
    out.push({ path, code });
    if (out.length >= BLUEPRINT_MAX) break;
  }
  return out;
}

// Strip a leading folder signature prefix (e.g. "DED-STR_") from a base file name so it never duplicates.
export function stripFolderSignature(name, code = "") {
  const s = String(name || "");
  if (code) {
    const esc = code.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
    return s.replace(new RegExp("^" + esc + "_", "i"), "");
  }
  return s;
}

// Apply a folder signature prefix cleanly to a file name (e.g. "Foundation plan_P01.pdf" + "DED-STR" -> "DED-STR_Foundation plan_P01.pdf").
export function applyFolderSignature(fileName, code) {
  const c = normalizeFolderCode(code);
  const s = String(fileName || "Document").trim() || "Document";
  if (!c) return s;
  // Never place the folder code ahead of an ISO 19650 stage prefix (A1_, B1_, S4-XX_); insert right after it.
  const stage = s.match(/^((?:S4-[A-Za-z0-9]{1,6}|A1|B1)_)(.*)$/);
  if (stage) {
    const rest = stripFolderSignature(stage[2], c);
    return stage[1] + c + "_" + rest;
  }
  return c + "_" + stripFolderSignature(s, c);
}
