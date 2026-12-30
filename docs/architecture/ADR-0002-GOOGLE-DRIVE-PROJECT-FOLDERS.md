# ADR-0002: Google Drive project folders (owner-controlled document storage)

- **Status:** Built in the same PR (owner: "Start the build", 2026-12-24 00:58 Jakarta). §0 lists what changed from the first plan during the build; where §0 and a later section differ, §0 holds.
- **Date:** 2026-12-23 (Jakarta)
- **Author:** Claude, for the owner (Hendra)
- **Builds on:** PR #59, merged 2026-12-24 (pasted project folder link `folderLink`, Download/Open rows, Request access + bell notice). This plan replaces the pasted link with a folder the app creates; it keeps #59's fields and flows and does not edit that branch.
- **Constraints kept:** Firebase Spark (free) plan, no Cloud Functions, no Firebase Storage, no server of our own; Firestore `asia-southeast2`; TypeScript/JavaScript primary (ADR-0001); colour standard (80 / 15 / ≤5); one PR per feature, merge only on the owner's "Merge".


## 0. Decisions made during the build (2026-12-24, owner on voice calls, relayed)

| # | Decision | Effect in the code |
|---|---|---|
| B1 | Files on a phone, tablet or laptop are **uploaded into Google Drive**, never kept only on the device. | Register form: "Upload from this device" and "Pick from your submissions folder". No local-only file input once the project has a folder. The picker's Upload tab is on (`PICKER_UPLOAD_INTO_FOLDER`). |
| B2 | New role **Contributor** (engineers, drafters, document preparers). Owner = PPK/KPA, full authority; Admin = project or site manager; Viewer = divisions of the owner or contractor. "Submit by the project contributors. Review by the project administrators and approve it by the project owners." | `contributor` added to roles, invites, chat, markups and rules. Owner, Admin and Contributor submit (replaces D1 "Owner and Admin only"). Contributors **view** the Owner's folder (B7). Member stays as it was (Viewer in Drive); whether Member is kept or merged into Viewer is still open. |
| B3 | Waiting sharing changes must not wait for a rarely active owner. | The owner's **or an Admin's** app applies them; the folder is created with `writersCanShare: true` (Editors may share). Rules: `drive/access` writable by Owner or Admin; `drive/config` stays owner-only. |
| B4 | ISO 19650 governs the document life cycle; the Owner's approval governs. Every submission goes to an Admin's review (no reject at that stage); the Owner may approve at any stage "per project owner risk and consequences", recorded as "Admin review skipped". | New entries start as `shared`; status rules in §12; ISO 19650 note at the top of Documents, a stage label and the trail (submitted → reviewed → approved) on every entry; "Reviewed: pass to Owner" for Admins, "Approve" for the Owner. Owner Return: not built (waiting for the owner's answer). |
| B5 | Owners never do setup. | One "Connect Google Drive" tap, Google's Allow screen, once; on Create project the app asks Drive from that same tap and the project page creates the folder by itself. |
| B6 | On free Gmail a file someone uploads is owned by them and uses their storage. | Solved by B7: the official copy is made by the Owner's approval and owned by the Owner. Folder health still flags a published copy not owned by the Owner. |
| B7 | "The only thing to be approved is when the document need to be stored to the project owner Google Drive." Owner on the plan: "it can be traced from the bottom to the top." | A submission stays in the submitter's own Drive: "ALSO - <project> - SUBMISSIONS" with `01 WIP` and `02 SHARED`, made on the first submission; `02 SHARED` is shared view-only with the Owner and the Admins (a new Admin is added on the next submission). The Owner's Approve **copies** the file into `03 PUBLISHED` of the Owner's folder (Owner owns it); a superseded published copy moves to `04 ARCHIVE`. The Owner's folder holds only `03 PUBLISHED` and `04 ARCHIVE`. Members and Viewers open a document only once it is published. Record: `projects/{pid}/submitFolders/{uid}`. |
| B8 | Owner, after the first phone test (2026-12-24): folders must not sit loose in My Drive. "In the very surface we have the ALSO folder ... We have the child folder that contains our project folders." Child folder name, his pick (option 2): "ALSO PROJECT ASSISTANT", leaving ALSO free for other ALSO apps. | Every ALSO folder lives in **My Drive / ALSO / ALSO PROJECT ASSISTANT**: the Owner's "ALSO - <project>" and each person's "ALSO - <project> - SUBMISSIONS". ALSO finds its own ALSO and ALSO PROJECT ASSISTANT folders by a hidden tag (appProperties), never by name, so a person's own folder called ALSO is left alone. Folders made loose by the first build move in by themselves the next time Drive is connected (same folders, same links and sharing); a folder the person moved elsewhere stays. |
| B9 | Owner: Google's picker "covering the whole of screen and it's hard to be executed to choosing files" is a bug. | "Choose from your submissions folder" shows ALSO's own list (01 WIP and 02 SHARED, newest first, already-submitted files marked); Submit on a 01 WIP file moves it to 02 SHARED. Google's picker stays only as "Find it in Google Drive" for files added through Google Drive itself (drive.file can't see those until picked once), opens as a grid, sized to fit the screen where Google allows (on narrow phones Google still uses the whole screen), without its Upload tab. Google's own window can't be restyled. |
| B10 | Owner, after a real test (2026-12-24): "all of the hierarchy from owner, administrator, and contributor can see the attached or the submitted document". An Admin saw "No documents" in Google's window when opening a submission. | A submission's 02 SHARED is shared view-only with the Owner, the Admins **and the Contributors** (was Owner and Admins); Members and Viewers see a document once it is published. The submitter's app re-checks this sharing every time it opens with Drive connected, so a new Admin or Contributor gets access without waiting for the next submission. Contributors may open others' submissions before publishing. Drive must be connected with the same Google account as the ALSO account (files are shared with that email): another account is refused with a card naming both accounts and one button to switch (Google's account picker). |
| B11 | Owner (2026-12-24): reviewed and unreviewed files must differ by a prefix with the reviewer's initials, and the final by another; his pick: ISO 19650 status codes (UK National Annex to ISO 19650-2). | Submit: the file in the submitter's 02 SHARED ("unreviewed") is named `S3_<name>`. Admin review: it moves into the Owner's project folder `02 REVIEWED` (found by a hidden tag, made by the Owner's or Admin's app) and is renamed `S4-<Admin initials>_<name>` (if Google refuses moving another person's file, an S4 copy goes there instead); the register keeps `reviewedFileId`/`reviewedLink`. Owner approval: the official copy in `03 PUBLISHED` is `A1_<name>`, made from the S4 file (or from the submission when review was skipped). For the rename and move, the Owner and Admins are Editors of each 02 SHARED; Contributors view. Documents shows a legend of the codes. |
| B12 | Owner (2026-12-24): "the project administrator should never request granted access to the project owner to review ... project administrators is the second hand of the project owners." | No Request access button for Admins or Contributors (Members and Viewers may still ask for edit access). Opening a document reads the file straight away when ALSO made it and it is shared with the person; Google's picker comes up only for a file ALSO can't see yet. Limit (no server on the free plan): Drive sharing changes only from a browser where ALSO is open: the Owner's or any Admin's app shares the project folder, and each submitter's app shares their submissions, each time it opens with Drive connected. |
| B13 | Owner (2026-12-24 22:06 Jakarta), replacing B7 for new submissions: store submissions in the Owner's Drive straight away, "That close the gap of adiminstrator fail to accessing submitted files"; a file keeps its submitted name until it is stamped. | The Owner's app makes `ALSO - <project> - REVIEW` with `01 UNREVIEWED` and `02 REVIEWED` beside the project folder (not inside it, so Members and Viewers, who view the project folder, never see unreviewed work), on the setup tap or the first connect after this update. Sharing: Admins Editor of the review folder, Contributors Viewer of it and Editor of `01 UNREVIEWED` (records `drive/reviewAccess`, `drive/uploadAccess`, applied by the Owner's or an Admin's app like `drive/access`). Uploads go into `01 UNREVIEWED` with their own name (no S3); the Admin's Reviewed stamp moves the file into `02 REVIEWED` as `S4-<initials>_<name>`. A person whose review-folder access is not shared yet still submits into their own SUBMISSIONS folder (B7), so nothing waits. Google's rule for personal accounts: a file a Contributor uploads into the Owner's folder stays owned by the Contributor (and counts on their storage); the Owner owns the A1 copy. |
| B14 | Owner (2026-12-24 22:06 Jakarta): "add stamp button in the document workspace to act as approval sign button. Reviewed Samp for the administrator and Approved Stamp for the owneer. ... Pressing Approving Stamp mean deleting all coment and transcipting all coment to become Document Lifecycle Record that will be attached at the end page of this document but being encripted to un printable. Printed as nothing (blank). The attachement should not exceed two pages." | Review workspace: "Reviewed stamp" (Admin, document Shared) and "Approved stamp" (Owner, Shared or Reviewed; before the Admin = "Admin review skipped"), each asked first, drawn as a stamp markup (kind `stamp`) on the first page, top right, 220 x 76 pt; stamps can't be deleted or undone. The Approved stamp builds `A1_<name>.pdf` (`assets/js/also-lifecycle-pdf.js`, pdf-lib): the stamps drawn into the page, then the Document Lifecycle Record (title, trail, markups, comments; Helvetica 9 pt minimum) on at most two A4 pages, the rest counted and kept in ALSO. The record pages have no printable content; the record is a locked, read-only annotation with the PDF print flag off, inside an optional content layer set to view ON, print OFF. Honest limit: this is not encryption; a PDF editor can remove the annotation or change its flags. The full record goes to `documents/{id}/state/lifecycle` (Owner only, before publishing), then the review's markups and comments are deleted. PDF and pictures only (a picture becomes a one-page PDF); other files keep the plain Approve (copy). |
| B15 | Owner (2026-12-25 01:19 and 01:32 Jakarta), replacing the record part of B14: "we need to treat the document revision notes as separated files from the reviewed document"; asked whether the separate file should replace the pages added to the end: "Yes, replace". | The Approved stamp writes two files into `03 PUBLISHED`: `A1_<name>.pdf` (the document with the stamps drawn in, nothing appended) and `A1_<name> - Lifecycle Record.pdf` (the Document Lifecycle Record, an ordinary A4 PDF of at most two pages, titled with the document and revision; the rest counted and kept in ALSO). The non-printing annotation and the print-OFF layer are gone: the record stays off the drawing's print because it is a different file. The record text is still kept in `documents/{id}/state/lifecycle`. When a revision is superseded, its record moves to `04 ARCHIVE` with the A1 file. |

## 1. Owner's rules (his words, 2026-12-24 00:20 to 00:27 Jakarta)

| # | Rule |
|---|---|
| R1 | "Everyone with specific role must able to request for access. For regular member, they can only have acces to view" |
| R2 | "We have to automate this process. ... before they landed a new folder, our system must directing them to create a shared folder in their g drive" |
| R3 | "Thats rule also used to attach files in from also docyment manager" |
| R4 | "Rule that prefent the user to selecting file outside the shared folder" |
| R5 | "the project owner have full control and full responsibility for the document and folder health" |
| R6 | Treat this as a new project: "Lets work on it like we re starting new project" |

## 1a. Hard product requirement: no setup for owners

Owner (voice call, 2026-12-24 00:52 Jakarta): if every user who creates a project has to do "this kind of confusing stuff", the app "will gonna be die immediately".

- The Google Cloud setup in `docs/GOOGLE_DRIVE_SETUP.md` is done **once, by ALSO**, for the whole app. No owner or member ever sees Google Cloud Console, an API key, a client ID or a test-user list.
- An owner's whole Drive experience: one **Connect Google Drive** button, then Google's own **Allow** screen, once. Folder creation, sharing by role, the folder-limited picker and folder health run automatically after that.
- Every error is shown in plain words with one action (for example "Reconnect Google Drive", "Restore the folder from your Drive trash"), never a Google error code or console instruction.
- Real owners must never meet Google's test-user limit (100 accounts, Testing status). The consent screen is **published** before the app reopens (Phase P below).

## 2. Scope

**In scope**

1. Connect Google Drive once per person (owner, admins, members), from inside the app.
2. On project creation (and for existing projects, from a "Create project folder" button), the owner's app creates `ALSO - <project name>` in the **owner's** Drive.
3. The folder is shared by role, automatically: Owner and Admin = Editor, Member and Viewer = Viewer (R1). Removing a person or lowering a role removes or lowers their Drive access.
4. Only the owner can change folder sharing (Drive setting "Editors can change permissions and share" turned off on the folder) (R5).
5. Every registered document, every new revision and every file attached from the document manager (for example into chat) is a **reference** to a file inside the project folder: Drive file id + link + SHA-256. Never an upload to Firebase (R3).
6. Picking a file opens Google's file picker at the project folder; after the pick the app checks the file's parent folder and refuses anything outside the project folder (R4).
7. Request access: a person who lacks access (or wants Editor) presses Request access; the owner gets a bell notice and approves or declines in the app (R1).
8. Folder health for the owner: who has access, pending sharing changes, registered files that were deleted, trashed or moved out, files owned by someone else (R5).

**Out of scope for this plan** (later, separate PRs): live updates while two people have a document open; automatic project-folder mirroring of the register structure; Microsoft OneDrive; transfer of project ownership (the Drive folder stays with the old owner, see §8); exporting a reordered PDF.

## 3. Architecture (client side only)

```
Browser (owner / admin / member)
 ├─ Firebase Auth (existing Google / email sign-in)          → who the person is in ALSO
 ├─ Google Identity Services token client (drive.file only) → a short-lived Drive access token held in the user's browser session
 ├─ Drive REST API v3 (fetch, from the browser)              → project-folder operations and explicit file submission
 ├─ Google Picker API                                        → choose a file (opens at the project folder)
 └─ Firestore (existing rules, new fields)                   → folder id, desired access, access record, requests, register refs
```

- **New module:** `assets/js/also-drive.js` (connect, token cache, `createProjectFolder`, `shareFolder`, `unshareFolder`, `setRole`, `pickFromProjectFolder`, `checkFile`, `downloadFile`, `listFolderAccess`). One place for every Google call so tests can replace it with a fake.
- **Scripts loaded on demand** (only when a Drive action starts): `https://accounts.google.com/gsi/client` and `https://apis.google.com/js/api.js` (Picker). The page has no Content-Security-Policy today, so no header change is needed.
- **Why not Firebase Auth's Google sign-in token?** Firebase can return a Google access token at sign-in, but it is not refreshed and email/password users have none. A separate GIS token client works for every sign-in method and asks for Drive only when a Drive action starts.
- **No refresh tokens.** The browser gets a short (1 hour) access token; when it runs out, the app asks again. After the first consent Google normally returns the new token without asking again (a popup may flash). Nothing secret is stored in Firestore or `localStorage`.

## 4. Scope chosen and why

| Scope | Google class | Decision | Why |
|---|---|---|---|
| `https://www.googleapis.com/auth/drive.file` | Non-sensitive, recommended | **Use** | Project-folder operations and access to a document only after the user explicitly opens, creates, or selects it for ALSO. |
| `https://www.googleapis.com/auth/drive.metadata.readonly` | Restricted | **Reject for this workflow** | Personal Drive browsing is out of scope; local files are selected explicitly through the device picker. |
| `drive.readonly`, `drive` | Restricted | **Reject** | Unnecessary: ALSO must not request broad personal-file content access or broad Drive management. |
| `openid email profile` | Non-sensitive | Already used by sign-in | Unchanged. |

**What `drive.file` means in practice (designed around it):**

- Access is **per person, per file**. The owner's app can manage the folder it created and the files it created; it **cannot** see a file an admin added unless that file was picked in the owner's own Picker. So:
  - Each person's app checks the files **it** can see (the ones that person registered or picked) and writes the result to the register entry (`driveStatus`, `driveCheckedAt`).
  - The owner can press **Check all files** in Folder health: the Picker opens on the project folder with multi-select, the owner selects everything once, and from then on the owner's app can check all those files itself.
- A file someone adds straight in Drive (not through ALSO) is invisible to the app until someone picks it. This is acceptable: such a file is not registered, so it is not part of the project record.

## 5. Data model and rules changes (Firestore)

New documents keep the strict `projects/{pid}` update rule untouched.

### 5.1 `projects/{pid}/drive/config` (one document)

| Field | Type | Notes |
|---|---|---|
| `folderId` | string `^[A-Za-z0-9_-]{10,100}$` | The project folder |
| `folderLink` | string `https://drive.google.com/...` | Same meaning as #59's `folderLink` on the project; #59's field is kept and filled from here for old pages |
| `folderName` | string ≤ 200 | `ALSO - <project name>` |
| `ownerUid`, `ownerEmail` | string | Must equal the project owner (rules check `ownerUid == projectData(pid).ownerUid`) |
| `subfolders` | map `{folderId: name}` ≤ 50 | Only folders the app created (Phase 3), the only places a file may live besides the root |
| `createdAt`, `updatedAt` | timestamp | |

Rules: read = any project member; create/update/delete = **project owner only**.

### 5.2 `projects/{pid}/drive/access` (one document, the access record)

`people: { uid: { email, driveRole: 'writer'|'reader', permissionId, state: 'shared'|'needs-google-account'|'failed', error, updatedAt } }`

Rules: read = every project member (members' emails are already visible to them on the project); write = the owner or an Admin (B3).

### 5.3 Pending sharing changes (the "queue")

There is no server, so sharing can only change while the **owner's** app is open. Instead of a list of commands that can be lost or applied twice, the app keeps **desired state** and **actual state** and compares them:

- **Desired:** `projects/{pid}.roles` + `memberInfo[uid].email` (already maintained by invites, contact adds, role changes, removals).
- **Actual:** `drive/access.people`.
- **Pending changes** = the difference (share, change role, remove). Applying a change is idempotent: share again = no harm; remove a missing permission = no harm.

When the owner opens any ALSO page, the app shows "3 sharing changes waiting" in the bell and on the project; one tap ("Apply now") gets a Drive token (popup only on that tap, so browsers don't block it) and applies them. If the owner already has a valid token in this tab, changes apply automatically in the background. Members see "Waiting for the owner to open ALSO" on their own access line, and the owner gets one bell notice per new pending change.

### 5.4 `projects/{pid}/accessRequests/{uid}` (Request access)

`{ uid, email, name, want: 'view'|'edit', note ≤ 300, state: 'pending'|'approved'|'declined', createdAt, decidedAt, decidedBy }`

Rules: create only for yourself (`uid == me()`, `state == 'pending'`, you are a project member); update = owner (admins may decline, only the owner approves an `edit` request, R5); read = yourself, owner, admins. Creating one also writes an inbox item for the owner (existing `inbox/{uid}/items` path, kind `access-request`). Approving `edit` for a Member changes nothing in ALSO roles; it records an override `driveRoleOverride: 'writer'` on that person in `drive/access` (owner's decision, revocable).

PR #59 (merged) sends Request access as a bell item to the owner only (`inbox/{ownerUid}/items`, rules line "An access request (Drive folder or file) goes only to the project owner"). Phase 2 keeps that bell item and adds this request document, so the owner can approve or decline inside ALSO and the app applies the Drive change.

### 5.5 Register entries `projects/{pid}/documents/{docId}` (extend, keep #58/#59 fields)

| New field | Type | Notes |
|---|---|---|
| `driveFileId` | string id | The file in the project folder |
| `driveParentId` | string id | Must equal `folderId` or a key of `subfolders` at registration time |
| `driveStatus` | `'ok'|'trashed'|'deleted'|'moved'|'unknown'` | Written by whichever member's app last checked it |
| `driveCheckedAt` | timestamp | |
| `driveOwnerEmail` | string ≤ 200 | Who owns the file in Drive (see §8, ownership) |

`fileLink` (#58) becomes the Drive `webViewLink`. `sha256` stays the integrity check for the local copy used by the markup tools. Rules add these keys to `validDoc` with type and pattern checks; rules cannot see Drive, so the folder check is done by the app (§6) and re-checked by Folder health.

Chat attachments from the document manager (R3): a chat message carries `{docId, revision}` only; opening it goes through the register (same access check as Open). No file bytes in chat.

## 6. Picker restricted to the project folder (R4)

Google's Picker setting `DocsView.setParent(folderId)` only sets the folder the Picker **opens** in; the person can still browse or search elsewhere. So the restriction is two-layered:

1. **Open at the folder:** `new google.picker.DocsView().setParent(folderId).setIncludeFolders(true)`; one view only (no "Recent", no "Shared drives" tab), title "Pick from ALSO - <project name>".
2. **Hard check after the pick:** the app reads `files.get(id, fields=parents,trashed,owners,md5Checksum,webViewLink)` with the person's own token (the pick grants access to that file). If `parents[0]` is not the project folder or an app-created subfolder, or the file is trashed, the app refuses it: "This file is outside ALSO - <project>. Move it into the project folder in Drive, or ask the owner to add it." Nothing is written to Firestore.
3. **Re-check later:** Folder health flags `moved` when a registered file's parent changes.

Members are Viewers in Drive, so they can pick files that are already in the folder (to open or attach them) but cannot add new ones. Registering is Owner/Admin only (decision D1).

## 7. Flows

| Flow | Who | Steps |
|---|---|---|
| Connect Drive | Anyone | Profile menu → "Connect Google Drive" → Google consent (drive.file) → status "Connected as name@gmail.com". Disconnect clears the token in this tab and revokes it. |
| New project | Owner | New project dialog gains step 2 "Project folder": "ALSO will create **ALSO - <name>** in your Google Drive and share it with your team." [Create folder] (or "Skip for now" → project shows a banner until done). Existing projects: banner "Create project folder". The #59 pasted-link step stays as a fallback for people who don't use Google. |
| Member joins / role changes / removed | Owner/Admin in ALSO | ALSO roles change as today → pending sharing change → applied by the owner's app (§5.3). Google sends its own share email to the person (free, no server). |
| Register / new revision | Owner/Admin only (D1, decided) | Register → "Pick from project folder" → Picker → parent check → fingerprint computed from the downloaded bytes → entry saved with `driveFileId`. New revision = new pick, `supersedes` (#59). |
| Get my copy / Open | Anyone who can see the entry | If the local copy is missing: Picker opened on that one file (`setFileIds`) → one tap Select → download → SHA-256 must match → open at page/markup. |
| Attach to chat | Anyone | Attach → choose from the register (not from Drive directly) → chat card with `{docId, revision}`. |
| Request access | Anyone | Request access (view or edit) → owner bell notice → Approve / Decline in the project's Folder health → pending change applied. |
| Folder health | Owner (admins read-only) | People and their Drive access vs. their ALSO role; pending changes + Apply now; register files with status; Check all files (multi-select Picker); files owned by others; folder trashed/missing warning. |

## 8. Failure cases

| Case | What the app does |
|---|---|
| Owner revokes ALSO's Drive access (Google Account → Third-party connections) | Drive calls return 401/403 → "Reconnect Google Drive" on the owner's side. Existing sharing in Drive is unchanged, members keep access; pending changes wait. |
| Owner deletes or trashes the project folder | Folder health shows red "Project folder is in the Drive trash / missing". Trashed: restore it from Drive's trash (link). Deleted for good: "Create a new project folder" (new `folderId`); register entries keep their old links and show "missing" until re-picked. |
| Member has no Google account (signed up with email/password on a non-Google address) | Sharing fails or Google sends a "create a Google account" email; access record `needs-google-account`; the member sees "Sign in to Google with name@example.com, or ask the owner for a different address". Owner sees it in Folder health. |
| Member's ALSO email differs from their Google account | Same as above: Drive shares to the ALSO email. Member can Request access naming the Google address; owner approves (owner decides, R5). |
| Registered file deleted / trashed / moved out | `driveStatus` = `deleted` / `trashed` / `moved`; red row in the register and Folder health; markups are kept. |
| File owned by someone else | On personal Gmail, a file an Editor adds stays **owned by that Editor** and uses their storage. The owner can't force ownership. Folder health lists these with "Ask to transfer ownership" (Drive's own ownership request, the other person accepts). This is the honest limit of "full control" on free Gmail; Google Workspace shared drives would remove it later. |
| Owner's Drive full (15 GB free) | Folder creation still works; adding files is the adder's storage (see above). The app shows Google's error text. |
| Popup blocked | Drive token requests run only from a tap (Connect, Apply now, Pick), which browsers allow. |
| Owner leaves/transfers project | Out of scope; folder stays in the old owner's Drive. Documented. |
| Maintenance pause on | All of this is behind the same switch; nothing changes for refused accounts. |

## 9. Phases (each one PR, merged only on the owner's "Merge")

| Phase | Content | Needs |
|---|---|---|
| 0 | This plan + setup guide (docs only) | Owner reads it |
| Setup | Owner does `docs/GOOGLE_DRIVE_SETUP.md` (about 10–15 min) and sends back the OAuth client ID and the Picker API key | Owner, Google Cloud Console |
| 1 | `also-drive.js`, Connect Drive, create project folder (new + existing projects), `drive/config` rules, owner-only sharing setting | Setup done (PR #59 is merged) |
| 2 | Role sharing with desired/actual compare, pending changes + Apply now, bell notices, Request access (view/edit), `drive/access` + `accessRequests` rules | Phase 1 |
| 3 | Picker restricted to folder + parent check, register/new revision/Get my copy via Drive, attach from register to chat, app-created subfolders | Phase 2 |
| 4 | Folder health view, Check all files, ownership warnings | Phase 3 |
| P | **Publish before reopening:** privacy policy page and home page on alsoengineers.com (website PR, owner approves wording), links added on Google's Branding page, then **Publish app** (leave Testing). With only `drive.file` and sign-in scopes, Google asks for no app review; adding a logo triggers a short brand check. | Before the maintenance pause ends |

**Tests (every phase):** Google calls are behind `also-drive.js`, replaced in tests by a fake Drive (in-memory folders, files, permissions, parents) so the browser tests run without a Google account; Firestore rules tests on the emulator for each new path (owner-only writes, member reads, request create-only-for-self, register field patterns). A real check on the live app with the owner's and the teammate's accounts after each merge (the pause stays on).

## 10. Open decisions for the owner

| # | Question | Suggested answer |
|---|---|---|
| D1 | Members are Viewers in Drive, so they cannot put files into the folder. Today the register lets Members register documents. Should registering be Owner/Admin only, or should Members get Editor on request? | **Decided 2026-12-24 00:33 Jakarta, owner: "Owner and Admin only".** Registering and new revisions become Owner/Admin only (rules change in Phase 3); a Member who needs to add files uses Request access → edit (owner approves). |
| D2 | Default subfolders when the folder is created (for example `01 Drawings`, `02 Calculations`, `03 Reports`, `04 Correspondence`)? | Root folder only in Phase 1; owner adds subfolders from the app in Phase 3. |
| D3 | Viewer role in ALSO (below Member): same Drive Viewer access as Members? | Yes, Viewer. |
| D5 | Privacy policy page on alsoengineers.com, needed before publishing the consent screen (§11) | Write it before the app reopens; website PR, owner approves wording |
| D4 | Logo on Google's permission screen now (Google checks the brand, usually minutes, sometimes 2–3 business days) or later? | Later; app name only first, so nothing waits on Google. |

## 11. Setup state (2026-12-24 00:50 Jakarta)

- Drive API and Picker API enabled on project `also-project-assistance`.
- OAuth consent: app name "ALSO Project Assistance", External, publishing status **Testing**. Test users: the owner's Gmail and the teammate's Gmail. Scope `drive.file` added.
- OAuth client: "Web client (auto created by Google Service)", Client ID `553775068834-0jf4pv1mqee3th7ubpp6dtiom08fh22c.apps.googleusercontent.com` (public by design). JavaScript origins include the production `web.app` and `firebaseapp.com` hosts and localhost.
- Picker API key: being created by the owner (Websites restriction, Picker API only).

**Consequences of Testing status**

- Only listed test users can give ALSO Drive access. Every new member who must connect Drive in the app has to be added as a test user first (Google allows up to 100). Members who only open the shared folder in Drive itself need nothing.
- Publishing (leaving Testing) needs, on the Branding page, a home page link and a **privacy policy page**. Before publishing: add a privacy policy page on alsoengineers.com (what ALSO stores, the Drive access it asks for, how to revoke it) and link it from Branding. Do this before the app reopens to the public.
- Check before reopening: whether Testing status also limits Google **sign-in** (it shares this consent screen) for accounts outside the test list.

## 12. ISO 19650 document life cycle (data model and rules, built)

| Stage (status) | Folder | Who moves it there | Fields written |
|---|---|---|---|
| WIP | submitter's `01 WIP` | Author's own work in their Drive; not registered | none |
| `shared` | submitter's `02 SHARED` | Contributor, Admin or Owner submits | `status` |
| `reviewed` | submitter's `02 SHARED` | **Admin only** (project or site manager), from shared; passes it to the Owner, no reject | `reviewedBy`, `reviewedAt` |
| `published` | Owner's `03 PUBLISHED` (copy) | **Owner only**, from shared (recorded `reviewSkipped`) or reviewed | `approvedBy`, `approvedAt`, `reviewSkipped`, `publishedFileId`, `publishedLink` |
| `archived` | Owner's `04 ARCHIVE` | Owner or Admin, from published (superseded) | `archivedBy`, `archivedAt` |
| `returned` | — | Refused by the rules until the owner decides whether the Owner can send a document back | (`returnedBy`, `returnedAt`, `returnNote`) |

- Rules (`firestore.rules`, `statusChange`): a new entry can only be `shared`; each move checks the role and the stage it comes from, and that the person writes their own uid and the server time. Tested in `tests/drive-rules.test.mjs`.
- Data: `setDocumentStatus(pid, user, id, status, note)` in `assets/js/also-data.js`.
- Built: Admin "Reviewed: pass to Owner", Owner "Approve" (with a warning when no Admin has reviewed it), copy into `03 PUBLISHED`, archiving the superseded published revision, bell notices to the people who can see the document, the trail on each row.
- Not built: Owner Return (waiting for the owner's answer); a chat post for review and approval (bell only for now).


## 13. Project folder browser (owner decision, 2026-12-25)

The owner approved a lightweight folder-management interface inside ALSO Documents. This is a navigation layer over the active project's designated Google Drive folder, not a replica or synchronisation of the Google Drive application.

- Show immediate child folders and files, with nested folder navigation and breadcrumbs. Folder entries appear before file entries.
- Show simple file metadata only (name, type, size and modified date when Google provides them). Do not render thumbnails, previews, or document contents in the browser.
- Open files through their Google Drive link. A Drive shortcut may be listed as an item, but ALSO does not follow its target or import the target's contents into the project browser.
- All project members, including Members and Viewers, receive the same browsing interface. Their ability to open or modify an item remains subject to the existing ALSO role model and Google's actual Drive permissions. The interface does not grant or elevate permissions.
- The browser is strictly rooted at the active project's configured `folderId`. It must reject folders outside that root, including the separate REVIEW folder and personal submission folders. Every navigation request validates a live folder ancestry path back to that root.
- Retain the existing OAuth `drive.file` scope. Do not broaden Drive access scopes as part of this feature. Consequently, the browser can list only items visible to ALSO under that scope (items created by ALSO or explicitly opened/picked for ALSO). A folder can therefore appear empty or incomplete even when the Google Drive application shows additional items. This limitation must be communicated honestly; do not imply that ALSO has a complete inventory of the user's Drive.
- Fetch all available pages of Drive metadata for a folder. Do not download file content merely to populate the browser.

This decision supersedes the earlier out-of-scope statement about automatic project-folder mirroring only to the extent of this lightweight, metadata-only browser. It does not authorise replication of Google Drive, broader account access, or changes to the document lifecycle.


## 14. Shared project folder and local-device submission (owner decision, 2026-12-25)

The document workspace presents two independent panels:

1. **Shared Project Folder** — the project folder explicitly shared by the Project Owner with authorised project members in Google Drive. ALSO displays only this configured project folder and its descendants. Google Drive remains the authority for membership and file permissions. A member must connect the Google account that received the share and explicitly authorise the project folder for ALSO when required by Google's file-specific access model.
2. **My Devices** — a local file-selection panel using the browser/device file picker. The browser does not receive permission to enumerate or scan the user's device. A file becomes available to the project workflow only after the user explicitly selects and submits it.

Use only the `drive.file` OAuth scope for this workflow. Do not request `drive.metadata.readonly`, `drive.readonly`, or full Drive access merely to show the shared project folder or accept a local file. Do not browse the member's personal Google Drive.

A selected local file is transferred only as part of the explicit submission action and follows the existing document lifecycle, including the configured review destination and project permissions. The original local file remains under the user's control; ALSO does not silently synchronise or scan neighbouring files.

Data minimisation applies to the submitted document as well: retain only metadata required by the document register, audit trail, security and lifecycle operations. Never collect unrelated device or personal Drive metadata.
## 16. Owner-controlled membership authority and Drive sharing (2026-12-30)

**CURRENT DECISION — supersedes the earlier B3/B12 implementation permissions wherever they allow an Admin to change an existing member's role or execute project-folder sharing.**

1. **Invitations remain delegated.** The Project Owner and Project Administrators may invite new people. An Administrator may add one existing contact at a time with an allowed non-owner initial role. An accepted email invitation joins the member with the role recorded in that invitation.
2. **Only the Project Owner may change an existing member's project role or remove another member.** Admin, Contributor, Member and Viewer cannot promote, demote, reassign or remove another member. Members may still leave the project themselves under the existing self-leave rule.
3. **Only the Project Owner may write the project Drive access records and execute the queued Google Drive permission changes.** Admins may view the access state and pending queue, but cannot provision, downgrade or revoke another member's Drive permissions through ALSO.
4. **Project membership and Drive access are independent states.** Acceptance activates project membership; it does not prove that Google Drive sharing has succeeded. A member's Drive access is active only after the Owner's app has applied and verified the corresponding permission.
5. **Owner-invited members use the same verification.** Acceptance queues the role-based Drive permission automatically. If the Owner's app is already open and connected, it can apply the queue; otherwise the queue remains pending until the Owner reconnects/opens ALSO and authorises the operation. There is no server-side use of the Owner's Google OAuth token on Firebase Spark, so the app must not claim instant Drive access while the Owner is offline.
6. **Notifications and visibility.** The Owner must be alerted to unresolved access, and the member must be able to request Owner action. The warning is not cleared by reading or dismissing a notification; it is cleared only when the permission is verified or the request is explicitly resolved.

**Security enforcement:** Firestore rules are authoritative. Client-side guards and hidden buttons are usability measures only. Existing Google Drive folder structure, Google Drive file scope, account matching, document lifecycle, and the privacy boundary between the Owner's project folder and each member's personal Drive remain unchanged.

**Implementation status (2026-12-30):** Owner-only security enforcement, Owner-only role/removal controls in Project Members, non-Owner access requests, persistent workspace and Owner-inbox warnings, and membership-triggered Drive queue refresh are implemented on `feature/owner-controlled-project-access`. The warning remains until the stored Drive permission matches the member's current email and role. The latest GitHub Actions emulator regression run is pending; this branch is not approved for merge until it passes. App-owned email notification delivery remains unimplemented and requires a separately authorised backend sender. No production deployment is authorised by this ADR entry.
