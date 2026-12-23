# ALSO Document Collaboration — Product Foundation

**Status:** PROPOSED — product scope for owner review  
**Date:** 2026-12-23  
**Scope:** PDF document review, anchored markups, contextual discussion, @mentions and notifications.  
**Explicitly out of scope for this workstream:** project scheduling, Gantt charts, task boards, progress dashboards, resource planning and general project-management expansion.

## 1. Product direction

ALSO Document Collaboration is a companion workspace for engineering teams. It is not intended to replace Excel, email, existing chat tools, BIM authoring applications, or specialist review products. Its purpose is to make document review and the conversations around it simpler, more reliable, easier to follow and less time-consuming.

Bluebeam Revu and Autodesk construction collaboration products are references for selected interaction patterns, not templates to copy. ALSO must retain its own product identity, information architecture and restrained visual language.

## 2. The core user journey

1. A project member opens a document from the project document register.
2. The PDF opens in a dedicated review workspace.
3. The reviewer places a markup on a specific location or selects a markup tool.
4. The reviewer adds a comment to that markup.
5. The reviewer mentions one or more current project members using @name.
6. The mentioned members receive an in-app notification with a deep link to the exact document revision, page and markup.
7. Participants reply in the same discussion thread.
8. An authorised participant can mark the thread open, in progress or resolved.
9. The complete review history remains attached to the document revision.

The conversation must retain its drawing context. A user opening a notification should not have to search manually for the relevant drawing or comment.

## 3. Review workspace layout

### Desktop

- **Top bar:** project, document title, revision, save/sync state and review actions.
- **Left panel:** document folders/register, recent documents, revision selector and page thumbnails.
- **Central canvas:** PDF pages, zoom/pan, fit controls and annotation overlay.
- **Markup toolbar:** select, comment pin, cloud, arrow, line, rectangle, text, freehand and highlight. Measurement tools may follow after scale calibration is implemented and validated.
- **Right panel:** selected markup details, threaded discussion, @mention composer, assignee/status and activity history.

The PDF canvas remains the primary work surface. Side panels must be collapsible and resizable where practical.

### Tablet and mobile

- Preserve the document as the primary surface.
- Use compact toolbars and contextual drawers/sheets.
- Keep markup placement usable with touch and stylus.
- Do not force the desktop three-column layout into a narrow screen.
- Ensure annotation controls do not block page navigation or pinch/zoom gestures.

## 4. Markup and discussion data model

A markup is a structured record, not content painted into or written over the source PDF.

Each markup record must identify:
- projectId;
- documentId (stable logical document identity);
- revisionId (immutable source revision);
- markupId;
- pageIndex (zero-based internally);
- normalized geometry/anchor coordinates;
- markupType and style;
- authorUid and createdAt;
- optional updatedAt and status.

Coordinates must be normalized against the rendered page bounds so annotations remain aligned at different zoom levels and viewport sizes. The source PDF must remain immutable.

A discussion thread is attached to one markup and contains:
- threadId and markupId;
- initial comment and replies;
- author UID and timestamp for each message;
- structured mention recipient UIDs;
- optional assignee UID;
- status: open, in_progress, resolved;
- append-only activity/audit history.

A free-text string containing '@name' is not sufficient to create a mention. The user must select an actual current project member from the suggestion list; persist the selected UID separately from the display text.

## 5. Mention and notification behaviour

1. Typing '@' opens a member suggestion list sourced from the current project's actual membership and memberInfo.
2. Only current project members are selectable. Removed members must no longer be suggested or receive notifications.
3. Selecting a suggestion inserts a readable mention token and records the selected UID in structured metadata.
4. On send, validate the author and every mention recipient against current project membership.
5. Persist the message and mention references.
6. Create an in-app notification for each mentioned member other than the author.
7. Notification deep link identifies projectId, documentId, revisionId, pageIndex, markupId and threadId.
8. Opening the notification navigates to the document, loads the specified revision/page and focuses the markup/thread.
9. Unread counts must be derived from persisted notification state, not a browser-only counter.

Mentioning someone does not automatically assign them ownership of the review item. Assignment is a separate explicit action.

## 6. Document identity and revision rules

- A logical document has a stable documentId.
- Every uploaded source file is an immutable revision with its own revisionId.
- A markup always belongs to the exact revision on which it was created.
- New revisions must not silently move, overwrite or delete previous markups.
- A later feature may provide manual carry-forward or revision comparison, but it must clearly show the source and target revisions and require user confirmation.
- The source file must never be modified by markup operations. Markups are stored as separate structured data and may later be exported as a flattened copy when explicitly requested.

## 7. Existing implementation — verified baseline

- `project-workspace-prototype.html` already contains a local PDF/image review prototype with SVG overlay tools (pen, cloud, arrow, measurement and text).
- Its current review editor supports basic comments, but comments are a flat array and are not anchored to individual markups.
- The current document register and original files use browser IndexedDB (`ALSO_OCDA_LOCAL`). The page explicitly tells users that files remain on the current device and no server upload is made.
- The same workspace already has Firestore-backed project chat and member-aware mention functionality.
- Project membership is represented by `memberUids`, `roles` and `memberInfo`; do not create a separate invented member directory for document mentions.
- The application is currently under the maintenance pause. Do not reopen it as part of this workstream.
- The shared hand-off log records Firebase Spark as the current hosting/backend constraint. Existing Cloud Functions/R2 code in PR #30 depends on the Blaze plan and is not an approved production path.

## 8. Architecture boundaries and constraints

The document review experience needs three distinct layers:

1. **Document bytes:** the original PDF/image and immutable revisions.
2. **Review data:** markups, geometry, threads, replies, mentions and status.
3. **Communication delivery:** notification records, unread state and deep links.

Project chat and document discussions should share identity, member resolution and notification conventions, but remain different conversation contexts. A document thread must not be implemented as an unstructured general chat message.

Before implementing shared file uploads, select and approve a storage path that is compatible with the current account/hosting constraints. Do not assume Firebase Storage or Cloud Functions are available on Spark. Do not deploy or provision a new paid service without owner approval. Do not merge the existing PR #30 backend code as a shortcut; its deployment prerequisites and security design require separate review.

Potential implementation stages:
- Stage A: refine the existing local prototype into anchored markup threads and a coherent review UI; label local-only persistence honestly.
- Stage B: implement shared Firestore review metadata and security rules with emulator tests, after the collection model and role policy are approved.
- Stage C: implement a secure shared document-byte storage gateway and immutable revision lifecycle after provider and cost approval.
- Stage D: connect mention notifications and exact-context deep links to persisted review threads.
- Stage E: verify two-account collaboration, tablet/stylus interaction, mobile behaviour, both themes and recovery from connection failures.

Do not describe Stage A as real-time or multi-user collaboration. It is a UX/prototype milestone only.

## 9. Acceptance criteria

### Review canvas
- [ ] PDF page rendering and navigation are stable.
- [ ] Markups remain correctly anchored through zoom, pan, resize and page changes.
- [ ] Markups are selectable, editable where permitted, and individually identifiable.
- [ ] The original source file remains unchanged.
- [ ] Keyboard, mouse, touch and stylus interactions do not conflict.

### Discussion
- [ ] Every markup can have a persistent thread.
- [ ] Replies retain author identity and timestamps.
- [ ] @mention suggestions come from current project members.
- [ ] Mention recipients are stored as UIDs and validated against current membership.
- [ ] Removed project members cannot read or receive new thread activity.
- [ ] Thread status and activity history are auditable.

### Notifications
- [ ] Mentioned members receive an in-app notification.
- [ ] Notification opens the exact document revision, page and markup.
- [ ] Unread state is consistent across supported devices.
- [ ] The author does not receive a notification for mentioning themselves.

### Reliability and security
- [ ] Firestore rules enforce project membership and role permissions.
- [ ] A client cannot forge another user's identity or mention recipient.
- [ ] No public document reads or writes.
- [ ] No provider credentials or permanent signed URLs are stored in client-accessible data.
- [ ] Two-account tests verify access, posting, mentions, replies and removal of membership.
- [ ] Both light and dark themes, desktop/tablet/mobile layouts and keyboard focus are verified.

## 10. First implementation target

Start with Stage A in the existing document review prototype:
- introduce a dedicated comment-pin markup;
- bind a thread to each markup rather than keeping a single flat comment list;
- add project-member mention selection using the existing project membership data;
- display thread context in a review side panel;
- save draft review state locally with a clear local-only label;
- preserve the current project chat and all existing project workflows.

Do not begin unrelated project scheduling or management enhancements in this workstream.

## 11. Stage B — shared register and markups (2026-12-23)

Goal (owner): a member who is @mentioned in a markup clicks the chat message and lands on that document, at the marked page and markup, on their own device.

- **Stored online (Firestore, Spark plan):** `projects/{pid}/documents/{docId}` holds only the register entry: title, file name, type, size, revision, SHA-256 fingerprint of the file, optional https file link, `visibleTo` (`member`, `viewer`), owner uid and name. About 0.5 KB. `.../markups/{markupId}` holds one markup with its comments and status events; `.../state/review` holds page scales, page order and the last 400 activity entries.
- **Not stored online:** the file. Each member opens their own copy once (from the entry's link, WhatsApp, email); the app accepts it only if its SHA-256 matches the entry, then keeps it in that browser (IndexedDB).
- **Who sees what (rules):** Owner and Admin see every entry; Members and Viewers see an entry when `visibleTo` names their role; a Member also sees their own entries. Owner, Admin and Member write markups on entries they can see; Viewers read only. The registrant, Owner or Admin change sharing or remove the entry (with its markups).
- **Traffic:** the register is read once per visit (no live listener); markups are read once when a document opens; saving writes only the markups that changed. Two people commenting on one markup at once are merged by comment id in a transaction.
- **Not yet:** live updates while two people have the same document open (reopen to see new comments); exporting a reordered PDF; fetching the file automatically from Google Drive (needs Google sign-in setup, owner's decision).

## 12. Notifications across accounts, app notices and installing the app (2026-12-23)

Goal (owner): a member sees a red badge on the bell when someone posts, mentions them or updates a document, from any project, plus ALSO's own notices (software updates, terms and policy). Spark plan, no Cloud Functions.

- **Per-person inbox:** `inbox/{uid}/items/{id}`. The sender's app writes the items when it posts (no server). Kinds: `chat` (one item per project channel, overwritten by each new message, so it never grows per message), `mention` (one per @mention, links to the markup), `update` (one per shared document, sent only to the roles that can see it). Each person's bell listens to their newest 30 items.
- **Rules:** only the inbox owner reads or deletes; the owner may change only `read` to true. A sender must be Owner, Admin or Member of the project and the recipient a project member; the item carries the sender's own uid, arrives unread with the server time, text up to 300 characters, link https or empty. Viewers can't send. Chat items must use the id `projectId_channel`; document updates `projectId_doc_docId`.
- **App notices:** `announcements.json` in the repository, read without cache when the bell loads. Added only by a reviewed pull request. Read marks are kept per account on each device (localStorage), so a notice can show as unread again on another device.
- **Browser pop-ups:** the bell offers "Turn on notifications"; the browser asks only after that click, and "Not now" is remembered on that device. While any ALSO tab is open, new unread items show a system notification (at most 3 at a time; items present when the page opens never pop up). Nothing arrives while the app is fully closed: that needs a push server, which is not built.
- **Installing:** `manifest.webmanifest` (icons from the ALSO logo, colours unchanged), `sw.js` and `assets/js/also-pwa.js`. The Install app button shows only when the browser offers installing (Chrome, Edge, Android) and gives the Add to Home Screen steps on iPhone and iPad. The service worker caches nothing: it only passes this site's own page loads through and shows an offline notice when there is no connection, so a new release is always served and Firebase sign-in and the maintenance check are untouched. `firebase.json` serves `sw.js` and the manifest with `no-cache`.
- **Traffic:** one listener per signed-in person (30 items at most); posting writes one item per other member in batches of 200.

