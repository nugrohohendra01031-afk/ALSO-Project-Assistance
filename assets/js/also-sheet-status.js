// ALSO Project Assistant: per-sheet review (owner's plan "Per-sheet review plan: ALSO Project Assistant", all six
// decisions approved 2026-12-25 06:19 Jakarta: "I've been read all of this plan and I am completely agree").
// Pure logic, no browser, Google or Firebase code: the review workspace, the Drive steps and the tests all use it.
//
// A sheet is one page of the submitted file. Each sheet carries its own decision; the document status is worked out
// from the sheets when a reviewer closes the review (nobody types it). One document revision stays ONE file.
//
//   Admin decisions: REVIEWED, REVISE AND RESUBMIT, REJECTED
//   Owner decisions: APPROVED, APPROVED AS NOTED, REVISE AND RESUBMIT, REJECTED
//
//   Admin closes:  all REVIEWED                          -> "reviewed"  (S4-<initials>_<name>_P0n, 02 REVIEWED)
//                  any REVISE AND RESUBMIT or REJECTED   -> "returned"  (name unchanged, stays in 01 UNREVIEWED)
//   Owner closes:  all APPROVED / APPROVED AS NOTED      -> "published" (A1_<name>_C0n.pdf, 03 PUBLISHED)
//                  some approved, rest REVISE, none REJECTED -> "partial" (B1_<name>_P0n.pdf, 03 PUBLISHED)
//                  any REJECTED, or nothing approved     -> "returned"
//
// ISO 19650 codes (UK National Annex, BS EN ISO 19650-2 Table NA.1; UK BIM Framework Guidance Part C Tables 2-4):
// B1 = "Partial sign-off (with comments)", Published, carries a preliminary (P) revision; A1 carries a contractual (C)
// revision. P numbers count every submission, C numbers every approval; they never reset (Part C Table 3 step 18).

export const ADMIN_DECISIONS = ["reviewed", "revise_resubmit", "rejected"];
export const OWNER_DECISIONS = ["approved", "approved_as_noted", "revise_resubmit", "rejected"];
export const DECISIONS = ["reviewed", "approved", "approved_as_noted", "revise_resubmit", "rejected"];
export const APPROVALS = ["approved", "approved_as_noted"];
export const RETURNS = ["revise_resubmit", "rejected"];
export const SHEETS_MAX = 1000;

export const isDecision = type => DECISIONS.includes(type);
export const isApproval = type => APPROVALS.includes(type);

// Which review stage a decision stamp belongs to. REVIEWED is always the Admin's, APPROVED the Owner's; REVISE AND
// RESUBMIT and REJECTED belong to whoever placed them (the placer's role).
export function stageOf(type, role = "") {
  if (type === "reviewed") return "admin";
  if (isApproval(type)) return "owner";
  if (RETURNS.includes(type)) return role === "owner" ? "owner" : role === "admin" ? "admin" : "";
  return "";
}
// The decisions a role may stamp on a sheet.
export const decisionsFor = role => role === "admin" ? ADMIN_DECISIONS.slice() : role === "owner" ? OWNER_DECISIONS.slice() : [];

// ---------- revision codes ----------
const pad = n => String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, "0");
export const pCode = n => "P" + pad(n);
export const cCode = n => "C" + pad(n);
export const REV_CODE = /^[PC][0-9]{2,3}$/;
// Revision numbers of a register entry. Entries made before this build have no code (decision 5): a submission counts
// as P01 (an older free "Rev. 01, 02" continues from it: P(n)), an approved one as C01.
export function revOf(entry) {
  const e = entry || {};
  if (REV_CODE.test(String(e.revCode || ""))) {
    const pNo = Math.max(1, Math.floor(Number(e.pNo) || 0) || (e.revCode[0] === "P" ? Number(e.revCode.slice(1)) : 1));
    const cNo = Math.max(0, Math.floor(Number(e.cNo) || 0) || (e.revCode[0] === "C" ? Number(e.revCode.slice(1)) : 0));
    return { pNo, cNo, revCode: e.revCode, legacy: false };
  }
  const pNo = Math.max(1, parseInt(String(e.revision || "0").replace(/\D/g, ""), 10) || 0);
  const published = e.status === "published" || (e.status === "archived" && !!e.publishedFileId);
  return { pNo, cNo: published ? 1 : 0, revCode: published ? cCode(1) : pCode(pNo), legacy: true };
}
// The next submission of a document (a new revision, also after A1): the next P number; the C count is carried.
export function nextSubmission(prev) {
  if (!prev) return { pNo: 1, cNo: 0, revCode: pCode(1) };
  const r = revOf(prev), pNo = r.pNo + 1;
  return { pNo, cNo: r.cNo, revCode: pCode(pNo) };
}
// The code an approval (A1) gives: the next C number.
export function approvalRevision(entry) { const r = revOf(entry), cNo = r.cNo + 1; return { pNo: r.pNo, cNo, revCode: cCode(cNo) } }

// ---------- file names: <status>_<name>_<revision>.pdf (decision 2) ----------
// ALSO's own status prefix (S4-HT_, A1_, B1_ …) and its own revision suffix (_P01, _C02) are recognised; anything the
// author typed (for example _Rev03) is left alone and ALSO's code is added after it.
const CODE_PREFIX = /^(?:(?:S[0-7]|A[0-9]{1,2}|B[0-9]{1,2}|CR)(?:-[A-Z]{1,4})?_)+/;
const REV_SUFFIX = /_[PC][0-9]{2,3}$/;
const EXT = /\.[A-Za-z0-9]{1,5}$/;
export const splitExt = n => { const s = String(n || ""), m = s.match(EXT); return m ? [s.slice(0, -m[0].length), m[0]] : [s, ""] };
export const plainName = n => { const [b] = splitExt(String(n || "").replace(CODE_PREFIX, "")); return b.replace(REV_SUFFIX, "") || "Document" };
// name: the submitted file name; o.prefix: "S4", "A1", "B1" or ""; o.initials (S4 only); o.rev: "P01"; o.ext: forces an extension (".pdf").
export function revName(name, { prefix = "", initials = "", rev = "", ext = null } = {}) {
  const [, e] = splitExt(String(name || "").replace(CODE_PREFIX, ""));
  const base = plainName(name);
  const head = prefix ? prefix + (initials ? "-" + initials : "") + "_" : "";
  return (head + base + (rev ? "_" + rev : "")).slice(0, 240) + (ext == null ? e : ext);
}
export const recordFileName = (name, { prefix = "A1", rev = "" } = {}) => revName(name, { prefix, rev, ext: "" }).slice(0, 220) + " - Lifecycle Record.pdf";

// ---------- sheets of a submission ----------
// Matching a new submission's pages to the previous revision's sheets (decision 4): first by identical page
// fingerprint anywhere in the old set (sheets moved to another page keep their approval), then by sheet label, then by
// page position. pages: [{fp, label}]; old: [{k, fp, l, p}]. Returns {pages: [{cls, of}], removed: [old sheet], allChanged}.
const normLabel = l => String(l || "").trim().toLowerCase().replace(/\s+/g, " ");
export function matchSheets(pages, old) {
  const used = new Set(), res = (pages || []).map(() => ({ cls: "new", of: "" })), olds = (old || []).filter(o => o && o.k);
  (pages || []).forEach((p, i) => {
    if (!p || !p.fp) return;
    const o = olds.find(x => !used.has(x.k) && x.fp && x.fp === p.fp);
    if (o) { used.add(o.k); res[i] = { cls: "unchanged", of: o.k } }
  });
  (pages || []).forEach((p, i) => {
    if (res[i].of || !p || !normLabel(p.label)) return;
    const cand = olds.filter(x => !used.has(x.k) && normLabel(x.l) === normLabel(p.label));
    if (cand.length === 1) { used.add(cand[0].k); res[i] = { cls: "changed", of: cand[0].k } }
  });
  (pages || []).forEach((p, i) => {
    if (res[i].of) return;
    const o = olds.find(x => !used.has(x.k) && x.p === i);
    if (o) { used.add(o.k); res[i] = { cls: "changed", of: o.k } }
  });
  const removed = olds.filter(o => !used.has(o.k));
  return { pages: res, removed, allChanged: olds.length > 0 && res.length > 0 && !res.some(r => r.cls === "unchanged") };
}
// A stable key for a new sheet (kept through every revision once it is matched).
export function newSheetKey(used, rnd = Math.random) {
  for (let n = 0; n < 50; n++) { const k = "s-" + Math.floor(rnd() * 0xffffff).toString(16).padStart(6, "0"); if (!used.has(k)) { used.add(k); return k } }
  const k = "s-" + used.size.toString(16) + "-" + Date.now().toString(36); used.add(k); return k;
}
// The sheet list written with a new submission: key, page, label, fingerprint, class, matched old sheet, changed area.
// No decisions: carried decisions are looked up in the previous revision's register entry when the review opens.
export function buildSheets(pages, match, old, rnd = Math.random) {
  const used = new Set((old || []).map(o => o.k));
  return (pages || []).slice(0, SHEETS_MAX).map((p, i) => {
    const m = (match && match.pages && match.pages[i]) || { cls: old && old.length ? "new" : "", of: "" };
    const s = { k: m.of || newSheetKey(used, rnd), p: i, l: String(p.label || "").slice(0, 80), fp: /^[0-9a-f]{64}$/.test(String(p.fp || "")) ? p.fp : "", cls: m.cls || "" };
    if (m.of) s.of = m.of;
    if (p.chg && typeof p.chg.x === "number") s.chg = { x: +p.chg.x.toFixed(4), y: +p.chg.y.toFixed(4), w: +p.chg.w.toFixed(4), h: +p.chg.h.toFixed(4) };
    return s;
  });
}

// ---------- legacy entries (decision 5): files keep their names, the register is read as upgraded ----------
// Entries made before this build have no sheet list. Every page takes the document's current state:
// submitted -> open, S4 -> REVIEWED, A1 -> APPROVED. Nothing is written; the next status change saves the sheets.
export function upgradedSheets(entry, pageCount = 1) {
  const e = entry || {}, n = Math.max(1, Math.floor(Number(pageCount) || 0) || (Array.isArray(e.sheets) ? e.sheets.length : 1));
  if (Array.isArray(e.sheets) && e.sheets.length) return e.sheets.slice(0, SHEETS_MAX);
  const st = e.status || "shared", out = [];
  for (let i = 0; i < n; i++) {
    const s = { k: "p" + (i + 1), p: i, l: "", fp: "", cls: "", legacy: true };
    if (st === "reviewed") s.ad = "reviewed";
    if (st === "published" || (st === "archived" && e.publishedFileId)) { s.ad = e.reviewSkipped ? "" : "reviewed"; s.od = "approved"; s.rv = cCode(1) }
    out.push(s);
  }
  return out;
}

// ---------- the decisions on each sheet during a review ----------
// pageCount: sheets in the file (copies of sheets are not sheets).
// entry: the register entry under review (its sheets: key, label, class, matched old sheet, changed area).
// prev: the register entry it replaces (supersedes), with the decisions its reviewers closed with.
// stamps: live decision stamps [{id, pageIndex, type, stage, uid, by, at, legacy}] (legacy: a stamp from before this build,
//   which applies to the whole document).
// reopen: {admin: [keys], owner: [keys]} carried sheets a reviewer opened again.
// Returns [{k, p, l, cls, chg, nc, of, admin, owner}] where admin/owner = {d, by, uid, at, carried, from, legacy, id} | null.
export function resolveSheets({ pageCount = 1, entry = null, prev = null, stamps = [], reopen = {} } = {}) {
  const n = Math.max(1, Math.floor(Number(pageCount) || 0) || 1);
  const own = upgradedSheets(entry, n), prevRev = prev ? revOf(prev).revCode : "";
  const oldSheets = prev ? upgradedSheets(prev, own.length) : [];
  const reA = new Set((reopen && reopen.admin) || []), reO = new Set((reopen && reopen.owner) || []);
  const trustOwn = !!(entry && entry.status && entry.status !== "shared");
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = own.find(x => x.p === i) || { k: "p" + (i + 1), p: i, l: "", cls: "" };
    const row = { k: s.k, p: i, l: s.l || "", cls: s.cls || "", chg: s.chg || null, of: s.of || "", nc: false, admin: null, owner: null };
    // Decisions the entry closed with (written by the reviewer at Close review). A submission that waits for review has
    // none of its own: anything a submitter wrote there is ignored; its decisions come from live stamps and carry-over.
    if (s.ad && trustOwn) row.admin = { d: s.ad, by: s.ab || "", at: s.at || "", carried: !!s.from, from: s.from || "", legacy: !!s.legacy };
    if (s.od && trustOwn) row.owner = { d: s.od, by: s.ob || "", at: s.ot || "", carried: !!s.from, from: s.from || "", legacy: !!s.legacy };
    // Carried from the previous revision when the page is unchanged (decision 4).
    if (s.cls === "unchanged" && s.of && prev) {
      const o = oldSheets.find(x => x.k === s.of);
      if (o) {
        if (isApproval(o.od)) {
          if (!row.owner) row.owner = { d: o.od, by: o.ob || "", at: o.ot || "", carried: true, from: o.from || prevRev, legacy: false };
          if (!row.admin && o.ad === "reviewed") row.admin = { d: "reviewed", by: o.ab || "", at: o.at || "", carried: true, from: o.from || prevRev, legacy: false };
        } else if (o.ad === "reviewed" && !RETURNS.includes(o.od)) {
          if (!row.admin) row.admin = { d: "reviewed", by: o.ab || "", at: o.at || "", carried: true, from: o.from || prevRev, legacy: false };
        } else if (RETURNS.includes(o.od) || RETURNS.includes(o.ad)) row.nc = true; // "not changed since it was returned"
        if (o.rv) row.rv = o.rv;
      }
    }
    if (reA.has(row.k)) { if (row.admin && row.admin.carried) row.admin = null; if (row.owner && row.owner.carried) row.owner = null }
    if (reO.has(row.k) && row.owner && row.owner.carried) row.owner = null;
    out.push(row);
  }
  // Live stamps: the latest decision of each stage on a sheet wins (both stay in the record).
  const live = (stamps || []).filter(x => x && isDecision(x.type)).slice().sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")));
  for (const st of live) {
    const stage = st.stage || stageOf(st.type, st.role);
    if (!stage) continue;
    const dec = { d: st.type, by: st.by || "", uid: st.uid || "", at: st.at || "", carried: false, from: "", legacy: !!st.legacy, id: st.id || "" };
    const targets = st.legacy ? out : out.filter(r => r.p === st.pageIndex);
    for (const r of targets) {
      if (stage === "admin") r.admin = dec; else r.owner = dec;
    }
  }
  return out;
}

// A sheet counts as decided for the Admin when it has an Admin decision, or an Owner approval (carried or given).
export const adminDone = r => !!(r && (r.admin || (r.owner && isApproval(r.owner.d))));
export const ownerDone = r => !!(r && r.owner);
export const openFor = (stage, rows) => (rows || []).filter(r => stage === "admin" ? !adminDone(r) : !ownerDone(r));

// The result of closing the review. Returns {result: "incomplete"|"reviewed"|"returned"|"published"|"partial", open, approved, total, returned}.
export function closeResult(stage, rows) {
  const list = rows || [], total = list.length, open = openFor(stage, list).length;
  if (stage === "admin") {
    const returned = list.filter(r => r.admin && RETURNS.includes(r.admin.d) && !(r.owner && isApproval(r.owner.d))).length;
    if (open) return { result: "incomplete", open, total, returned, approved: 0 };
    return { result: returned ? "returned" : "reviewed", open: 0, total, returned, approved: 0 };
  }
  const approved = list.filter(r => r.owner && isApproval(r.owner.d)).length;
  const rejected = list.filter(r => r.owner && r.owner.d === "rejected").length;
  const returned = list.filter(r => r.owner && RETURNS.includes(r.owner.d)).length;
  if (open) return { result: "incomplete", open, total, returned, approved };
  if (approved === total) return { result: "published", open: 0, total, returned: 0, approved };
  if (rejected || !approved) return { result: "returned", open: 0, total, returned, approved };
  return { result: "partial", open: 0, total, returned, approved }; // B1 (decision 1): only when no sheet is REJECTED
}

// The sheet list saved when a review is closed: each sheet with the decisions it closed with.
export function closedSheets(rows, entrySheets, revCode = "") {
  const byKey = new Map((entrySheets || []).map(s => [s.k, s]));
  return (rows || []).slice(0, SHEETS_MAX).map(r => {
    const b = byKey.get(r.k) || {};
    const s = { k: r.k, p: r.p, l: String(r.l || b.l || "").slice(0, 80), fp: b.fp || "", cls: r.cls || b.cls || "" };
    if (b.of || r.of) s.of = b.of || r.of;
    if (r.chg || b.chg) s.chg = r.chg || b.chg;
    if (r.nc) s.nc = true;
    if (r.admin) { s.ad = r.admin.d; s.ab = String(r.admin.by || "").slice(0, 60); s.at = String(r.admin.at || "").slice(0, 40) }
    if (r.owner) { s.od = r.owner.d; s.ob = String(r.owner.by || "").slice(0, 60); s.ot = String(r.owner.at || "").slice(0, 40) }
    const carried = (r.owner && r.owner.carried) || (!r.owner && r.admin && r.admin.carried);
    if (carried) s.from = (r.owner && r.owner.from) || (r.admin && r.admin.from) || "";
    if (r.rv) s.rv = r.rv;
    else if (revCode && r.owner && isApproval(r.owner.d) && !r.owner.carried) s.rv = revCode;
    return s;
  });
}

// ---------- the Documents list and the Lifecycle Record ----------
// "12 of 14 sheets approved".
export function sheetSummary(entry, pageCount = 0) {
  const e = entry || {}, sheets = Array.isArray(e.sheets) && e.sheets.length ? e.sheets : (pageCount ? upgradedSheets(e, pageCount) : []);
  const total = sheets.length;
  return { total, approved: sheets.filter(s => isApproval(s.od)).length, reviewed: sheets.filter(s => s.ad === "reviewed").length,
    returned: sheets.filter(s => RETURNS.includes(s.od) || RETURNS.includes(s.ad)).length, changed: sheets.filter(s => s.cls === "changed" || s.cls === "new").length,
    carried: sheets.filter(s => s.cls === "unchanged" && s.of).length };
}
const LABEL = { reviewed: "REVIEWED", approved: "APPROVED", approved_as_noted: "APPROVED AS NOTED", revise_resubmit: "REVISE AND RESUBMIT", rejected: "REJECTED" };
export const decisionLabel = d => LABEL[d] || "";
// One line per sheet for the record's sheet table: sheet, label, revision first approved, Admin, Owner, carried.
export function lifecycleRows(rows, { revCode = "", date = v => String(v || "").slice(0, 10) } = {}) {
  return (rows || []).map(r => {
    const a = r.admin ? decisionLabel(r.admin.d) + (r.admin.by ? ", " + r.admin.by : "") + (r.admin.at ? ", " + date(r.admin.at) : "") : "—";
    const o = r.owner ? decisionLabel(r.owner.d) + (r.owner.by ? ", " + r.owner.by : "") + (r.owner.at ? ", " + date(r.owner.at) : "") : "—";
    const first = r.rv || (r.owner && isApproval(r.owner.d) && !r.owner.carried ? revCode : "") || "—";
    const carried = (r.owner && r.owner.carried) || (r.admin && r.admin.carried) ? "Yes, from " + ((r.owner && r.owner.from) || (r.admin && r.admin.from) || "") : "No";
    return [String(r.p + 1), String(r.l || "—"), first, a, o, carried];
  });
}

// ---------- page fingerprints and changed areas (decision 4) ----------
// Greyscale bytes from canvas RGBA pixels (the page drawn at a fixed scale); the page code hashes them with SHA-256.
export function greyFrom(rgba) {
  const n = Math.floor((rgba && rgba.length || 0) / 4), out = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const a = rgba[j + 3] / 255; // a see-through pixel shows the white paper
    out[i] = Math.round((rgba[j] * 0.299 + rgba[j + 1] * 0.587 + rgba[j + 2] * 0.114) * a + 255 * (1 - a));
  }
  return out;
}
// The area where two drawings of the same sheet differ, as a box of the page (0..1), or null when they are the same.
// a, b: greyscale bytes of the same width and height; a different size means the whole sheet changed.
export function diffBox(a, b, w, h, { tol = 40 } = {}) {
  if (!a || !b || a.length !== b.length || a.length !== w * h) return { x: 0, y: 0, w: 1, h: 1 };
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) if (Math.abs(a[row + x] - b[row + x]) > tol) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 < 0) return null;
  const m = Math.max(2, Math.round(Math.min(w, h) * 0.01));
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  return { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h };
}
// The fixed drawing scale for fingerprints: about 72 dpi, at most 1600 px on the long side (so a phone can do a 100-sheet set).
export const fpScale = (wPt, hPt) => Math.min(1, 1600 / Math.max(1, wPt || 0, hPt || 0));
// The sheet label: the first line of text on the page with at least two letters or digits.
export function firstLabel(items) {
  for (const it of items || []) { const t = String((it && it.str) != null ? it.str : it || "").replace(/\s+/g, " ").trim(); if (/[A-Za-z0-9].*[A-Za-z0-9]/.test(t)) return t.slice(0, 80) }
  return "";
}
