# Project Lifecycle — Archive & Restore Proposal

**Status:** PROPOSED — documentation only; no application behaviour is changed by this document.  
**Date:** 2026-12-25  
**Scope:** ALSO Project Assistant project portfolio, project records, and Google Drive project documents.

## 1. Purpose

Give every project a safe, understandable lifecycle. A project may finish successfully, or it may be cancelled or abandoned because of budget constraints, changed decisions, or other circumstances. An unsuccessful closure must not destroy the possibility of restarting the same project if those circumstances change.

The archive is a safe place for closed projects and their history. It is not a deletion command.

## 2. Core concepts

Keep these concepts separate:

- **Project state** describes whether the project is active or archived.
- **Closure outcome** describes why the project was archived.
- **Archive package** is an optional, portable snapshot of project files and exported records. It is not the project itself and is not the only source of truth.

### Proposed states and outcomes

| Concept | Meaning |
|---|---|
| Active | The project is available in the active portfolio and can continue to be worked on. |
| Archived | The project is removed from the active portfolio and preserved in the Archived Projects portfolio. |
| Successful closure | The project reached its intended completion. |
| Unsuccessful closure | The project was cancelled or abandoned before achieving its intended completion. |
| Restored | An archived project has been returned to Active, retaining its original identity and history. |

A project may be archived with either closure outcome. The outcome must be recorded separately from the Archived state.

A temporary pause that is expected to resume soon may eventually need an On Hold state. This proposal does not require that additional state; it should be considered separately so that a temporary pause is not confused with a final closure decision.

## 3. Portfolio behaviour

- Keep the existing Board and List views.
- Add an **Archived Projects** portfolio alongside the active project portfolio.
- Show the closure outcome, closure date, and a short closure reason on each archived project.
- Keep successful and unsuccessful projects in the same Archived Projects portfolio, with filters or labels to distinguish them.
- Provide an authorised **Restore Project** action for archived projects.
- Restoring a project returns the same logical project to Active; it must not create a duplicate project or discard its previous history.

Project categories remain organisational labels. They must not be reused as lifecycle states or closure outcomes.

## 4. Archive behaviour — preserve first

Only the **Project Owner** may archive a project. Project Admins, contributors, and other members must not be able to initiate project archiving. When the Project Owner archives a project, ALSO should:

1. Ask for the closure outcome: Successful or Unsuccessful.
2. Record the closure date, reason, actor, and time.
3. Mark the project Archived and remove it from the Active Projects portfolio.
4. Preserve its Firestore project record and related application records, including document-register information, comments/discussions, activity history, membership history, and relevant workflow state, to the extent those records exist.
5. Preserve the existing Google Drive project folder and its files.
6. Revoke project access for **every other project member**, including Admins, contributors, and viewers. The Project Owner is the sole person who may access the archived project and its contents until restoration.
7. Remove former members' access both in ALSO's application authorisation and, where the Owner's Google Drive permissions allow, from the Owner-controlled project folder and its files. Hiding the project in the interface is not sufficient; application and Firestore access must also be denied.
8. Keep the archived project visible to the Project Owner in the Archived Projects portfolio, with archive-management and restore actions available only to that Owner.

**Safety rule:** Archiving must not delete, trash, move, or overwrite original Google Drive files or folders. Access revocation is intentional and mandatory under this lifecycle rule, not an optional default. The Owner remains responsible for the Google Drive folder because it resides in the Owner's Drive.

## 5. Google Drive and archive package

The current Drive architecture is owner-controlled. The project folder is created in the project owner's Google Drive. The current design uses the `drive.file` scope and browser-side Drive API calls; the repository's Drive architecture records that Firebase Spark is in use, with no Cloud Functions or Firebase Storage.

This proposal therefore does not assume that a server-side ZIP service already exists or that ALSO can read every file in every member's Drive.

### Proposed archive package

As a later capability, ALSO may generate a standard ZIP package containing:

- Files that the authorised archiving account can access and that are included in the project's registered/approved scope.
- An archive manifest listing each included file, its original Drive file ID, name, MIME type, source location where available, size, and archive result.
- A project summary containing the project ID, name, code, closure outcome, closure reason, closure date, and archive creation details.
- Exported application records in documented formats (for example JSON and a human-readable report), including relevant comments, activity, document-register metadata, and workflow history where available.
- A report of items that could not be included, with the reason. An incomplete package must never be presented as complete.

Google-native Docs, Sheets, and Slides may require export to a supported file format before they can be placed in a ZIP. Permissions, sharing relationships, live collaboration, and Firestore records are not preserved merely by zipping Drive files; they need separate metadata exports and restoration logic.

The archive destination and the execution mechanism (browser-side, Apps Script, or another approved service) remain **OPEN**. They must be selected only after a technical feasibility check against the current free-tier and OAuth constraints.

## 6. Restore behaviour

Only the **Project Owner** should be able to select **Restore Project** from Archived Projects.

The restore process should:

1. Confirm the project to be restored and show its closure outcome and archive details.
2. Recover or reconnect the original project files from their preserved Drive locations or, if necessary, from a verified archive package.
3. Restore the same logical project record and its supported application history.
4. Preserve the original project ID, document references, comments, activity history, and audit trail.
5. Keep all former members blocked by default. The Project Owner must explicitly choose which people, if any, to invite back and assign their roles; do not automatically reinstate previous memberships or Drive permissions.
6. Return the project to Active only after required recovery checks pass.
7. Record who restored it, when, and what recovery source was used.

If any required file or record cannot be recovered, show the limitation clearly and do not report a fully successful restoration.

## 7. Retention and deletion safeguards

- Original Drive folders and files remain in place during the initial archive implementation.
- Creating a ZIP is a preservation copy, not permission to delete the originals.
- Deletion or cleanup may be considered only as a separate future feature, with explicit owner approval, a verified archive, a successful extraction/recovery test, and a documented retention policy.
- The system must never automatically delete a project, its source files, or its historical records merely because the project is archived.
- Access revocation is part of archiving: all members other than the Project Owner lose access. The Owner alone controls any later invitations and permission grants.

## 8. Phased implementation

| Phase | Scope | Acceptance condition |
|---|---|---|
| 0 — Specification | Agree on states, outcomes, permissions, retention, and recovery principles. | Owner approves the lifecycle rules. |
| 1 — Portfolio lifecycle | Add project archive metadata, Archived Projects portfolio, closure outcome/reason, and Restore action. Preserve original Drive content. | Archive and restore the same project record without data loss; existing Board/List views remain intact. |
| 2 — Record snapshot | Export a manifest and supported application records for an archived project. | Export is complete for the defined record set and reports omissions. |
| 3 — ZIP feasibility and generation | Prototype packaging of authorised Drive files, including Google-native exports, within the approved architecture and quotas. | ZIP opens and extracts; manifest matches included files; incomplete exports are clearly reported. |
| 4 — Recovery verification | Restore from preserved originals and, where supported, from the ZIP package. | Restored files and records are verified; original project identity and history remain intact. |
| 5 — Optional cleanup review | Evaluate whether any original files may be removed after archival. | Separate owner approval and retention policy; never enabled by default. |

Each implementation phase must be delivered in an isolated pull request, tested against the existing project portfolio, Drive permissions, Firestore rules, and document lifecycle. No production merge or deployment occurs without the owner's explicit approval.

## 9. Compatibility with the existing document lifecycle

This proposal concerns the **project lifecycle**, not the existing document revision lifecycle.

The existing document lifecycle uses project Drive locations such as `03 PUBLISHED` and `04 ARCHIVE` for published documents and superseded revisions. Those document-level rules must remain unchanged.

Archiving a whole project must preserve its document register and the existing revision trail. It must not reinterpret a superseded document as an archived project or alter the approval workflow.

## 10. Open technical questions

These are implementation questions, not decisions the owner needs to make now:

- Which exact Firestore collections and subcollections form the authoritative project history and must be included in the record snapshot?
- Which Drive files are guaranteed to be accessible under the current `drive.file` scope, especially files contributed by other Google accounts?
- Can the ZIP be generated reliably in the current browser-only architecture, or is an approved execution service required?
- Where should the ZIP and manifest be stored, and who owns that storage?
- Which file formats should Google Docs, Sheets, and Slides use when exported?
- What retention period applies to archived project records? The access policy is owner-only while archived.

## 11. Non-goals for the first release

- No automatic deletion of original Drive files or folders.
- No access for Admins, contributors, viewers, or other former members while archived; only the Project Owner may access the archived project.
- No change to the existing document approval/revision lifecycle.
- No migration to paid Firebase services, a new backend, or a third-party storage provider without a separate approved architecture decision.
- No production UI or data changes as part of this documentation proposal.

## 12. Approval principle

The owner controls project closure, restoration, and any later deletion. ALSO should make the safe action easy and the destructive action difficult.

**Plain-language rule:** Archiving puts the project in a sealed box with its label and history intact. Only the Project Owner keeps the key. All Admins, contributors, and other members lose access until the Owner restores the project and explicitly grants access again. Nothing is thrown away just because the project is closed.
