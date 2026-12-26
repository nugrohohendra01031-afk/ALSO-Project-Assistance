// Project Overview Phase 1 unit tests: live milestone/document summaries, role-gated controls,
// bilingual EN/ID output, and zero hardcoded prototype placeholders.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { summarizeDocs, summarizeMilestones, renderOverviewHTML, renderClientOverviewHTML } from "../assets/js/also-overview.js";

const docs = [
  { id: "d1", title: "Foundation Plan", revCode: "P01", status: "shared", ownerName: "Citra", updatedAt: "2026-12-26T08:00:00Z" },
  { id: "d2", title: "Column Schedule", revCode: "P02", status: "reviewed", ownerName: "Citra", updatedAt: "2026-12-26T09:00:00Z" },
  { id: "d3", title: "Pile Layout", revCode: "P01", status: "returned", ownerName: "Citra", updatedAt: "2026-12-26T07:00:00Z" },
  { id: "d4", title: "Roof Truss", revCode: "C01", status: "published", ownerName: "Hendra", updatedAt: "2026-12-26T10:00:00Z" },
  { id: "d5", title: "MEP Coordination", revCode: "P03", status: "partial", ownerName: "Ari", updatedAt: "2026-12-26T06:00:00Z" }
];
const ds = summarizeDocs(docs);
assert.deepEqual(ds, { total: 5, shared: 1, reviewed: 1, returned: 1, partial: 1, published: 1, archived: 0 });

const milestones = [
  { id: "m1", title: "Preliminary Design", status: "completed", plannedDate: "2026-11-15", completedAt: "2026-11-14", summary: "Criteria signed off.", isPublished: true },
  { id: "m2", title: "Detailed Engineering Design", status: "in_progress", plannedDate: "2026-12-30", completedAt: "", summary: "Structural drawings under review.", isPublished: false }
];
const ms = summarizeMilestones(milestones);
assert.deepEqual(ms, { total: 2, completed: 1, inProgress: 1, onHold: 0, notStarted: 0, published: 1 });

const project = {
  id: "P1", name: "SR Merangin", code: "PRJ-289885", template: "Structural Design",
  location: "Kab. Merangin, Jambi", contractPeriod: "Jan 2026 – Dec 2026", clientName: "Dinas PUPR",
  status: "In Progress", ownerUid: "uH",
  roles: { uH: "owner", uA: "admin", uC: "contributor" },
  memberUids: ["uH", "uA", "uC"],
  memberInfo: { uH: { name: "Hendra Nugroho", email: "hendra@also.test" } }
};
const reports = [{ id: "r1", type: "Daily", title: "Soil boring log check", period: "2026-12-26", author: "Hendra Nugroho" }];

const ownerHtml = renderOverviewHTML({
  project, role: "owner", milestones, milestonesLoaded: true, docs, docsLoaded: true,
  reports, reportsLoaded: true, driveConnected: true, driveFolderLink: "https://drive.google.com/drive/folders/abc", lang: "en"
});

// Zero hardcoded legacy prototype strings
for (const dummy of ["42%", "48 / 55", "01 Sep 2026", "Project Coordinator", "DOC-014", "DOC-026", "Planned: 46%"]) {
  assert.ok(!ownerHtml.includes(dummy), "must not contain legacy dummy text: " + dummy);
}
assert.ok(ownerHtml.includes("1 <span class=\"tiny muted\">/ 2 completed</span>"), "shows live completed/total milestones");
assert.ok(ownerHtml.includes("Client-visible"), "shows Client-visible pill for published milestone");
assert.ok(ownerHtml.includes("Internal Draft"), "shows Internal Draft pill for unpublished milestone");
assert.ok(ownerHtml.includes('data-ms-publish="m2"'), "Owner sees Publish to Client button");
assert.ok(ownerHtml.includes("Dinas PUPR") && ownerHtml.includes("Jan 2026 – Dec 2026"), "renders real clientName and contractPeriod");
assert.ok(ownerHtml.includes("Soil boring log check") && ownerHtml.includes("Roof Truss"), "renders real reports and recent docs");

// Admin cannot publish or edit already-published milestones
const adminHtml = renderOverviewHTML({
  project, role: "admin", milestones, milestonesLoaded: true, docs, docsLoaded: true,
  reports, reportsLoaded: true, lang: "en"
});
assert.ok(!adminHtml.includes("data-ms-publish="), "Admin must NOT see Owner-only Publish to Client button");
assert.ok(!adminHtml.includes('data-ms-edit="m1"'), "Admin cannot edit an already-published milestone");
assert.ok(adminHtml.includes('data-ms-edit="m2"'), "Admin CAN edit an unpublished draft milestone");

// Viewer is read-only
const viewerHtml = renderOverviewHTML({
  project, role: "viewer", milestones, milestonesLoaded: true, docs, docsLoaded: true,
  reports, reportsLoaded: true, lang: "id"
});
assert.ok(!viewerHtml.includes("data-ms-add") && !viewerHtml.includes("data-ms-edit=") && !viewerHtml.includes("data-ov-edit-profile"), "Viewer is strictly read-only");
assert.ok(viewerHtml.includes("Milestone proyek") && viewerHtml.includes("Tampil ke Klien") && viewerHtml.includes("Draf Internal"), "Indonesian labels render natively");

// Workspace HTML function overview() delegates to live alsoOverview (no legacy 42% dummy markup)
const wsHtml = readFileSync("project-workspace-prototype.html", "utf8");
const ovFnLine = wsHtml.split("\n").find(l => l.startsWith("function overview()")) || "";
assert.ok(ovFnLine.includes("window.alsoOverview") && !ovFnLine.includes("42%"), "function overview() uses live alsoOverview instead of hardcoded 42% dummy markup");

// Phase 2: Client Portal sanitized view, Owner Preview toggle, and Owner-only Client Portal card
assert.ok(ownerHtml.includes("ovClientPortalCard") && ownerHtml.includes("data-ov-assign-client") && ownerHtml.includes("data-ov-preview-client"), "Owner sees Client Portal card, Assign Client, and Preview as Client");
assert.ok(!adminHtml.includes("ovClientPortalCard") && !viewerHtml.includes("ovClientPortalCard"), "Admin and Viewer do NOT see Owner-only Client Portal management card");

const ownerWithClientHtml = renderOverviewHTML({
  project, role: "owner", milestones, milestonesLoaded: true, docs, docsLoaded: true, reports, reportsLoaded: true,
  clientAccess: { clientUid: "uClient", clientName: "Bpk. Direktur", clientEmail: "client@pupr.go.id", status: "active" }, lang: "en"
});
assert.ok(ownerWithClientHtml.includes("Bpk. Direktur") && ownerWithClientHtml.includes("data-ov-revoke-client") && !ownerWithClientHtml.includes("data-ov-assign-client"), "When 1 active Client is assigned, Owner sees Active Client and Revoke (enforcing 1-Client limit)");

const previewHtml = renderOverviewHTML({
  project, role: "owner", milestones, milestonesLoaded: true, docs, docsLoaded: true, reports, reportsLoaded: true,
  clientPreview: true, lang: "en"
});
assert.ok(previewHtml.includes("data-client-preview-banner") && previewHtml.includes("data-ov-exit-preview"), "Owner Preview as Client renders preview banner and Exit preview button");
assert.ok(previewHtml.includes("Preliminary Design") && !previewHtml.includes("Detailed Engineering Design"), "Client view shows ONLY published milestones and hides Internal Drafts");
assert.ok(!previewHtml.includes("hendra@also.test") && !previewHtml.includes("Soil boring log check") && !previewHtml.includes("drive.google.com"), "Client view leaks ZERO internal emails, reports, or Google Drive folder links");

const clientOnlyHtml = renderClientOverviewHTML({
  summary: { projectName: "SR Merangin", code: "PRJ-289885", status: "In Progress", ownerName: "Hendra Nugroho" },
  milestones, milestonesLoaded: true, lang: "id", isPreview: false
});
assert.ok(clientOnlyHtml.includes("PORTAL KLIEN") && !clientOnlyHtml.includes("data-client-preview-banner") && clientOnlyHtml.includes("Preliminary Design") && !clientOnlyHtml.includes("Detailed Engineering Design"), "Real Client Portal view (ID) renders sanitized Client Portal cleanly without preview banner or draft milestones");

console.log("Project Overview Phases 1 & 2 unit tests: ALL PASS");
