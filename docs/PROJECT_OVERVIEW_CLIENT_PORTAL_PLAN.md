# Project Overview & Client Portal — Multi-Phase Implementation Plan

**Status:** Phases 1–2 IMPLEMENTED (`feat/project-overview-phase-2`) · Phases 3–4 PLANNED  
**Prepared:** 2026-12-27 (Jakarta, UTC+7)  
**Source:** Synthesised from the owner-reviewed Client Communication upgrade proposal (`ALSO_Client_Communication_MD_Files.zip`, prepared by OpenAI) and adapted to ALSO Project Assistant's actual live **Firebase Spark + Google Drive CDE** architecture.  
**Audience:** Every contributor and AI agent (Claude, Antigravity, Codex/OpenAI, and human developers) so work across phases stays aligned to one shared target.

---

## 1. Purpose & Design Principle

Replace the hardcoded placeholder `overview()` screen in `project-workspace-prototype.html` with a real, live **Project Overview** that serves **two clearly separated audiences** without building a bloated separate portal:

1. **Internal Project Team (`owner`, `admin`, `contributor`, `member`, `viewer`):** sees real Firestore-backed project metadata, configurable milestones, live Document Register stage summary, recent reports/activity — plus any Client discussion **only if** explicitly invited by the Project Owner as a Temporary Collaborator.
2. **External Client (`client`, distinct from internal `viewer`):** sees **what is happening to the project and what requires the Client's attention** — published milestones, formally released deliverables, Project Overview Chat, and revision-linked deliverable discussions — with **zero visibility** into internal engineering work, internal `#general` chat, internal drafts/markups, internal members, or internal Google Drive folders.

---

## 2. Non-Negotiable Architecture & Repo Rules

Before writing any code for any phase, follow **PRESERVE → INSPECT → MAP → MODIFY → VERIFY** and strictly respect these live ALSO constraints:

- **Backend stack (IMPORTANT correction from original OpenAI draft):** ALSO runs **100% on Firebase Spark** (Firebase Auth, Cloud Firestore + `firestore.rules`, Firebase Hosting) + **Google Drive CDE** (`drive.file` scope). **Do NOT introduce Supabase, Postgres migrations, Cloud Functions, or Firebase Storage.** All access control, expiry enforcement (`request.time`), and atomic audit writes (`writeBatch()`) must work natively in Firestore + `firestore.rules`.
- **Firestore document-level security boundary:** Firestore cannot hide individual fields inside a readable document.
  - **NEVER** allow a `client` account to read the root `projects/{pid}` document (which exposes internal `roles`, `memberInfo` emails/names, `drive` folder IDs/links, and `archivedMembers`).
  - **NEVER** mix internal engineering notes/tasks with Client-facing fields in the same Firestore document. Keep Client-readable records in strictly scoped, sanitized subcollections enforced in `firestore.rules`.
- **Google Drive CDE file delivery:** Released PDFs live in the Project Owner's Google Drive. Releasing a deliverable to the Client must share **only that single immutable approved revision file** (read-only `reader` permission for the Client's email — **never** the project folder and **never** another member's personal Drive) and open it inside the existing ALSO Document Viewer locked to **Reading Mode**.
- **Approval semantics:** Keep **Internal Verification / Approval (Admin S4 → Owner A1)**, **Released to Client**, and **Client Response (Accepted / Revision Required)** strictly distinct. Client acceptance never overwrites or replaces professional/technical approval, and a new revision never merges or erases an earlier revision's discussion or decision.
- **Standards wording control:** Any public or UI reference to ISO 19650 or ISO 9001 must use owner-approved qualified wording (*"informed by the principles and guidance"*); never claim or imply certification, accreditation, or formal conformity.
- **Brand, Theme & Language:** Follow `docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md` (80% neutral, 15% ALSO blue `#176B9A`, ≤5% champagne gold `#C6A76A`), preserve both Light and Dark themes, and provide equivalent English & Bahasa Indonesia strings.
- **Branching & Merging:** Work on dedicated feature branches (one per phase or sub-phase); **never merge to `main` without explicit owner approval**. Update `announcements.json` and `docs/AGENT_HANDOFF_LOG.md` in each phase PR.

---

## 3. Canonical Firestore Data Model (Firebase Spark)

Every phase must map cleanly onto this additive schema (all paths under `projects/{pid}` unless noted):

| Path | Purpose | Who Reads | Who Writes |
|---|---|---|---|
| `projects/{pid}/clientPortal/summary` | Sanitized Client-safe header: `projectName`, `description`, `location`, `contractPeriod`, `ownerName`, `updatedAt`. Zero internal emails, roles, or Drive folder links. | Assigned active `client` + internal project members | `owner` only |
| `projects/{pid}/clientAccess/{clientUid}` | Client assignment record: `uid`, `email`, `name`, `status` (`active` \| `revoked`), `assignedBy`, `assignedAt`, `revokedAt`. | `owner` + the assigned `clientUid` (own doc only) | `owner` only |
| `users/{clientUid}/clientProjects/{pid}` | Lightweight index so a Client's `project-management.html` lists only their active assigned projects without querying `projects/{pid}`. | `clientUid` (own index) | `owner` (on assign/revoke) |
| `projects/{pid}/milestones/{milestoneId}` | Client-safe milestone record: `title`, `displayOrder`, `status` (`not_started` \| `in_progress` \| `completed` \| `on_hold`), `plannedDate`, `completedAt`, `summary`, `isPublished`, `publishedBy`, `publishedAt`, `updatedAt`. **Zero internal task fields.** | Internal members (all); active `client` (**only** where `isPublished == true`) | `owner` (and `admin` for unpublished drafts if approved) |
| `projects/{pid}/clientReleases/{releaseId}` | Immutable release record linked to a specific document revision: `documentId`, `revCode`, `title`, `docType`, `fileName`, `driveFileId`, `sha256`, `releasedBy`, `releasedAt`, `clientStatus` (`submitted` \| `under_review` \| `comments_received` \| `accepted` \| `revision_required` \| `superseded` \| `withdrawn`), `clientDecisionBy`, `clientDecisionAt`, `clientDecisionReason`. | Internal `owner`/`admin` + active `client` | `owner` creates/updates status; active `client` may submit formal decision transition only |
| `projects/{pid}/clientDiscussions/{discId}` | Controlled discussion container: `type` (`overview` \| `deliverable`), `releaseId` (required if `deliverable`, null if `overview`), `revCode`, `status` (`open` \| `closed`), `createdBy`, `createdAt`, `closedBy`, `closedAt`. | `owner`, active `client`, or `participants/{me}` with valid active/leave_requested state & `request.time < expiresAt` | `owner` (create/close); active `client` (create deliverable thread on released item if allowed) |
| `projects/{pid}/clientDiscussions/{discId}/participants/{uid}` | Temporary internal specialist participation (6-state lifecycle): `uid`, `name`, `status` (`INVITED` \| `ACTIVE` \| `LEAVE_REQUESTED` \| `COMPLETED` \| `REVOKED` \| `EXPIRED`), `purpose`, `expiresAt`, `invitedBy`, `invitedAt`, `acceptedAt`, `leaveRequestedAt`, `leaveDecision` (`APPROVED` \| `DECLINED`), `leaveDecidedBy`, `leaveDecidedAt`, `revokedBy`, `revokedAt`, `revocationReason`. | `owner`, active `client` (read active roster), or `uid == me()` | `owner` (invite, approve/decline leave, revoke); `uid == me()` (accept `INVITED→ACTIVE`, request leave `ACTIVE→LEAVE_REQUESTED` only — never self-approve or self-revoke) |
| `projects/{pid}/clientDiscussions/{discId}/messages/{msgId}` | Append-only discussion messages: `text`, `uid`, `name`, `participantRole` (`client` \| `owner` \| `specialist`), `createdAt == request.time`. **`allow update, delete: if false`.** | Authorised active participants (with server-side `request.time < expiresAt` check for specialists) | Authorised active participants while `discussion.status == 'open'` |
| `projects/{pid}/clientAudit/{eventId}` | Append-only audit trail (`allow update, delete: if false`): `eventType`, `actorUid`, `targetUid`, `entityType`, `entityId`, `discussionId`, `occurredAt == request.time`, allowlisted non-secret `metadata`. | `owner` (and `admin` read-only if permitted; **never** `client`) | Written atomically via `writeBatch()` alongside every state transition |

### Allowed Temporary Participant State Transitions (Enforced in `firestore.rules`)

```text
INVITED
  ├── invitee accepts          → ACTIVE
  ├── owner cancels / revokes  → REVOKED
  └── request.time >= expiresAt → treated as EXPIRED (denied on every read/write)

ACTIVE
  ├── invitee requests leave   → LEAVE_REQUESTED  (access stays active until Owner decides)
  ├── owner revokes directly   → REVOKED          (access ends immediately)
  └── request.time >= expiresAt → treated as EXPIRED (denied on every read/write)

LEAVE_REQUESTED
  ├── owner approves           → COMPLETED        (access ends immediately; history kept for Owner & Client)
  └── owner declines           → ACTIVE           (access continues; decision recorded)
```

---

## 4. Four-Phase Delivery Roadmap

Each phase is self-contained, leaves existing Chat / Documents / Markup / Drive workflows 100% intact, and ships with automated tests + Firestore emulator verification.

### Phase 1 — Live Internal Project Overview & Configurable Milestones
**Goal:** Eliminate all hardcoded prototype metrics in `overview()` and give every project a real, live Overview with Owner-managed milestones. (No external Client login yet — immediate value for all current users.)

- **Deliverables:**
  1. Replace hardcoded `overview()` in `project-workspace-prototype.html` with live Firestore data:
     - **Project Profile Card:** real name, description, location, template, contract period (editable by Owner/Admin), active member count.
     - **Document Register Summary Card:** live counts by ISO stage (`Shared / Awaiting Review`, `Reviewed / Awaiting Owner`, `Returned`, `Published A1`) with 1-click jump to filtered `Documents`.
     - **Configurable Project Milestones Card:** Owner adds/reorders/edits project-specific milestones (e.g., *Design, Procurement, Construction, Commissioning, Handover* — never hard-coded), sets status (`Not Started`, `In Progress`, `Completed`, `On Hold`), optional planned/actual dates, short update summary, and a **Publish to Client** toggle (`isPublished`, defaults `false` so internal drafts stay private). No fake `%` progress bar.
     - **Recent Activity & Reports Card:** real latest reports (`projectReportPosts`) and recent registered/reviewed documents.
  2. Add `projects/{pid}/milestones/{milestoneId}` rules in `firestore.rules` + `assets/js/also-overview.js` module.
  3. Add unit & Firestore emulator tests verifying CRUD permissions and unpublished-vs-published state.
- **Definition of Done:** Zero dummy numbers (`42%`, `48 / 55`, `01 Sep 2026`, `SM/SE/AC/PM`) remain in `overview()`; light/dark themes, mobile/tablet responsive layout, EN/ID labels, and existing tests all pass.

---

### Phase 2 — External Client Role, Strict Isolation & Client-Facing Overview Portal
**Goal:** Allow the Project Owner to assign Client account(s) and give Clients a clean, rock-solid Overview-only experience with zero leakage of internal project data.

- **Deliverables:**
  1. **Client Assignment & Sanitized Summary (`clientAccess/{uid}`, `clientPortal/summary`, `users/{uid}/clientProjects/{pid}`):**
     - Owner can assign/invite a Client by email (and revoke access anytime) from Project Overview → Client Portal settings.
     - Keep `clientPortal/summary` synced automatically when Owner edits project profile fields.
     - Owner gets a **"Preview as Client"** toggle inside Overview to inspect the exact Client view before/after publishing milestones.
  2. **Strict Client Workspace Shell:**
     - `project-management.html` lists assigned Client projects cleanly (with a `CLIENT` badge, no archive/delete/member controls).
     - `project-workspace-prototype.html` detects Client access and renders **only** the Client Project Overview (hides internal `Chat`, `Workspace`, `Members`, `Notifications` internal channels, and never subscribes to internal Firestore collections).
  3. **Database-Side Isolation (`firestore.rules` + Emulator Security Suite):**
     - Prove with real authenticated emulator accounts (`client`, `owner`, `admin`, `contributor`, `otherProjectUser`, `unauthenticated`) that `client` is **DENIED** on: `projects/{pid}` root doc, internal `channels/*/messages`, internal `documents/*` & `markups/*`, internal `reports/*`, `exitRequests/*`, unpublished milestones (`isPublished == false`), and any other project.
- **Definition of Done:** Full Client isolation passes server-side in Firebase Emulator; internal roles experience zero regressions.

---

### Phase 3 — Client Deliverables Register & Revision-Linked Deliverable Discussions
**Goal:** Let the Owner formally release immutable approved deliverables to the Client, let the Client inspect them in Reading Mode, ask revision-specific questions, and submit formal decisions.

- **Deliverables:**
  1. **Release to Client Flow (Owner-only):**
     - From `Documents` or `Overview`, Owner selects a verified/published revision (default: `A1 Published`) and clicks **Release to Client** → creates immutable `projects/{pid}/clientReleases/{releaseId}` record (`documentId`, `revCode`, `driveFileId`, `sha256`, `docType`, `releasedAt`).
     - Shares **only that single immutable PDF file** read-only (`reader`) with the Client's Google email via Drive API (never the project folder).
  2. **Client Deliverables Table (in Project Overview):**
     - Displays Deliverable Title/Ref, Document Type, Revision, Submission Date, Client-Facing Status (`Submitted for Review`, `Under Client Review`, `Client Comments Received`, `Accepted by Client`, `Revision Required`, `Superseded`, `Withdrawn`), and **Review** button.
     - Internal drafts, internal review notes, and internal markups are never shown or returned.
  3. **In-Viewer Client Review & Revision-Scoped Discussion:**
     - Clicking **Review** opens the exact released revision in the existing ALSO Document Viewer locked to **Reading Mode** (no markup editing tools) with a dedicated **Deliverable Discussion** side panel linked strictly to `Project → Deliverable → Revision`.
     - New revisions create a fresh release & thread; prior revision discussions stay read-only and never silently merge.
     - Client can submit formal decision (**Accept** or **Revision Required** with mandatory reason/comment), recorded in `clientReleases` + `clientAudit` + Owner `inbox` notification, without touching internal A1 approval status.
- **Definition of Done:** All Workflow B & Workflow D acceptance tests pass; cross-revision and unreleased-document access attempts are denied in `firestore.rules`.

---

### Phase 4 — Project Overview Chat, Temporary Specialist Invites & Audit Lifecycle
**Goal:** Enable controlled Client–Owner messaging and auditable, time-bound, discussion-scoped specialist participation.

- **Deliverables:**
  1. **Project Overview Chat (`clientDiscussions/{discId}` where `type == 'overview'`):**
     - Dedicated Client ↔ Project Owner chat inside Project Overview, strictly separate from internal `#general` chat.
     - Uninvited Admins, Contributors, Members, and Viewers are denied read/write in `firestore.rules`.
  2. **Temporary Specialist Lifecycle (Overview Chat & Deliverable Discussions):**
     - Owner invites an eligible internal project member into a specific discussion with mandatory **Purpose** and **Expiry (`expiresAt`)** (`status: INVITED`).
     - Invitee receives an `inbox` notification + sees an invitation banner in `Overview` → clicks **Accept** (`INVITED → ACTIVE`) to read & reply directly to the Client inside **that exact discussion only**.
     - Active specialist sees **Request to Leave Discussion** (`ACTIVE → LEAVE_REQUESTED`, duplicate pending requests prevented, access remains active until Owner decides) → Owner clicks **Approve** (`COMPLETED`, immediate access revocation) or **Decline** (`ACTIVE`).
     - Owner can also click **Revoke Access** directly at any time (`REVOKED`, immediate server-side cutoff).
     - Owner can **Close Discussion** (`status: 'closed'`, blocks new messages, preserves history).
  3. **Server-Side Enforcement & Audit Trail:**
     - `firestore.rules` validates `request.time < participant.expiresAt` on every message read/write and blocks self-approval of leave requests.
     - Every state transition writes an append-only `clientAudit` entry atomically via `writeBatch()` and triggers scoped `inbox` notifications (never leaking private content to uninvited users).
     - Full security regression matrix (Section 9 of OpenAI's `04_WORKFLOWS_AND_ACCEPTANCE_TESTS.md`) passes against Firebase Emulator, including active `onSnapshot` cutoff upon revocation/expiry.
- **Definition of Done:** All Workflows C, E, F, G, H and every security regression test pass; existing General Chat, Documents, Drive, and Membership suites pass 100%.

---

## 5. Owner Decisions to Confirm Before Implementation

The next agent picking up Phase 1 can start immediately on the **Internal Live Overview & Milestones**, and should confirm these 5 open product calls with the owner before starting Phases 2–4:

| # | Decision Item | Proposed Default | Status |
|---|---|---|---|
| 1 | **Client accounts per project:** 1 Client account or multiple authorised Client representatives? | **1 Client account per project** (`projects/{pid}/clientPortal/access` single doc) | DECIDED (2026-12-27) |
| 2 | **Client role vs existing `viewer` role:** Keep `viewer` internal and add external `client`? | **Yes** — distinct `client` assignment isolated from internal `projects/{pid}` | DECIDED (2026-12-27) |
| 3 | **Deliverable release eligibility:** Only `A1 Published` documents, or also `B1` / any verified file? | Default to `A1 Published`, with optional Owner override if needed | OPEN |
| 4 | **Client decision labels:** `Accepted`, `Revision Required` (comment mandatory), `Comment Only` — also include `Rejected`? | `Accepted` + `Revision Required` (mandatory reason) + `Comment Only` | OPEN |
| 5 | **Temporary specialist max expiry & extension:** Default duration cap (e.g., 24h / 7d / 30d) and Owner extend button? | Presets `24h / 3d / 7d / 14d` + custom date (max 30d) with Owner extend | OPEN |

---

## 6. Commercial Positioning Note (Pro / Team Plan)

Per owner direction (2026-12-26), high-value B2B differentiators should be cleanly flagged for future Pro/Team plan packaging. The **Client Portal (Phases 2–4)** — especially single-file A1 Client release and auditable Temporary Specialist invites — is a prime Pro/Team feature candidate; keep its entry points cleanly modular (`assets/js/also-overview.js` / `assets/js/also-client-portal.js`) so plan gating can be toggled without refactoring core workspace logic.
