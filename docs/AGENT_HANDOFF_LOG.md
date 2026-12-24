# Agent hand-off log

Shared record for every contributor (Claude, ChatGPT/Codex, people). **Read this before you start any work**, and add an entry in the same PR as every change you make. Newest entry first. Times are Jakarta (UTC+7).

## Entry format

```
### YYYY-MM-DD HH:MM — <agent> — <PR #, or "direct to main">
- Changed: what changed, in plain words (area: app / website / rules / docs / CI)
- Live: what is live after merge (or "nothing, docs only")
- Decided: any rule or decision from the owner (quote the owner where possible)
- Open: what is still open or comes next
```

---

## Current state (keep this section up to date)

- **App (ALSO Project Assistant):** paused for the soft launch since 2026-12-22 21:47. Only team accounts get in; data kept. Switch: `assets/js/also-maintenance.js` and `firestore.rules` (see `docs/MAINTENANCE.md`). Reopen only when the owner says so.
- **Website:** live at https://alsoengineers.com (Firebase Hosting site `alsoengineers`, source `website/`, workflow `website-hosting.yml`).
- **Standards wording control:** public references to ISO 19650 must use the owner-approved qualified wording (“informed by the principles and guidance”); never claim or imply certification, accreditation, endorsement or formal conformity assessment. No “ISO compliant” claim. English and Indonesian wording must remain equivalent. Owner review is required before any standards-related claim is merged or published.
- **Colour standard:** `docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md`: 80% neutral, 15% ALSO blue `#176B9A`, up to 5% champagne gold `#C6A76A`. New colours go into the standard first.
- **Merging:** a merge to `main` deploys live (app and website). Merge only after the owner's explicit yes.
- **Hosting/backend:** Firebase only (Auth, Firestore, Hosting). Free Spark plan, so no Cloud Functions or Storage. No Supabase, Vercel or Netlify.
- **Notifications when the app is closed:** Firebase Cloud Messaging + a Google Apps Script web app under the owner's Google account (`apps-script/push-sender`), owner's choice 2026-12-24 ("Build with Apps Script"; Google only, no Blaze, no outside providers). Dormant until the owner pastes the two values in `assets/js/also-push-config.js` (setup: `docs/PUSH_NOTIFICATIONS_SETUP.md`). Never put the service account key in the repository.
- **Preview links:** the app's Hosting workflow (`firebase-hosting.yml`) no longer creates Firebase preview channels for pull requests once PR #54 is merged; PRs only run checks, and only a merge to `main` deploys to https://also-project-assistance.web.app. Do not add preview URLs or other hostnames (owner rule).
- **Architecture:** `docs/architecture/ADR-0001-COMPUTATIONAL-TECHNOLOGY-STRATEGY.md` (TypeScript primary; Rust→WASM preferred for new performance-critical modules; C++ where a mature library justifies it; Python for scripts). Measure before moving any feature off JavaScript.

### Open PRs (as of 2026-12-23 08:25)

| PR | By | What it does | State |
|---|---|---|---|
| #43 | OpenAI | Lets two development accounts use the app during the pause (`firestore.rules`) | Merges cleanly; waits for the owner |
| #40 | OpenAI | App light theme and shared brand system | Conflicts with `main`; main already has a light/dark theme from later direct commits, so it looks out of date |
| #34 | Claude | Roadmap note for the alsoengineers.com release | Docs only; merges cleanly |
| #30 | OpenAI | Federated document storage plan + Cloud Functions/R2 code | Checks failing; Functions need the paid Blaze plan |
| #8 | OpenAI | Invitations via Resend + Cloud Functions | Conflicts; replaced by Firebase-only in-app invites |
| #7 | OpenAI | Sign-in wording | Conflicts with `main` |
| #1 | OpenAI | Supabase foundation | Conflicts; Supabase dropped. Do not merge |

---

## Log

### 2026-12-24 20:30 — Claude — PR (installed app: Drive connects with no Google Cloud setup; replaces PR #69)
- Changed (app): connecting Google Drive in the installed app showed Google's "Error 400: redirect_uri_mismatch" (owner's Android phone; a teammate on Windows). Cause, checked against Google directly: since PR #64 the installed app sent Google `https://also-project-assistance.web.app/drive-return.html` as its return address, and that address is not on the OAuth client (Google answers `redirect_uri_mismatch` for it; it accepts `/__/auth/handler` on web.app and firebaseapp.com). Fix, with nothing to set up: (1) from PR #69, the installed app on a computer uses Google's pop-up like a browser tab; (2) the installed app on a phone or tablet still goes to Google in the same window through `drive-return.html`, but that page now asks Firebase for the Google sign-in with the `drive.file` scope (`signInWithRedirect`), so Google returns through Firebase's own, already allowed `/__/auth/handler`. Firebase hands over Google's 1-hour Drive token; it is checked for the Drive permission (Google's tokeninfo), kept for that window only (same place as the pop-up's), and the page goes back to the project and carries on. The page uses a separate Firebase sign-in ("also-drive", this window only) and signs it out at once, so the person's ALSO sign-in never changes. Logic in the new `assets/js/also-drive-return.js`.
- Checked: Firebase's own sign-in address for this request (accounts:createAuthUri) uses the same client and `redirect_uri=https://also-project-assistance.web.app/__/auth/handler` with the Drive scope, and Google answers it with its sign-in page, not an error. Not checked: a real sign-in on an Android installed app (no Android device here).
- Side effect: Firebase Authentication records the Google account used for Drive (as with "Sign in with Google"). If that Gmail already has an ALSO account, Firebase adds Google to it; nothing else changes.
- Owner step: none. The `drive-return.html` redirect URI is no longer needed (docs/GOOGLE_DRIVE_SETUP.md 4d updated).
- Tests: drive-client 39, drive-return 20 (rewritten for the new page), drive-project 76, signin-popup 11.
- Open: owner to try Connect Google Drive in the installed app on his phone after merge.

### 2026-12-24 17:40 — Claude — PR (notifications when ALSO is closed, via Google Apps Script)
- Changed (app): new `assets/js/also-push.js` + `assets/js/also-push-config.js` (empty). After a tap on the bell's "Turn on notifications", the device gets its Firebase Cloud Messaging address (VAPID key, ALSO's own `sw.js`) and is recorded in `pushDevices/{uid}/devices/{deviceId}`; the bell then offers "Send a test" and "Turn off"; signing out removes the device first (`beforeSignOutHooks` in `also-firebase.js`). `also-data.js` hands every inbox write (chat, @mention, document update, access request) to `inboxWriteHooks`; also-push tells the sender which items (ids only) with the sender's ID token. `sw.js` shows the notification and opens only ALSO pages on a tap (still caches nothing). The open tab skips its own pop-up when closed-app notifications are on.
- Changed (sender): `apps-script/push-sender/Code.gs` + `appsscript.json`: verifies the Firebase ID token itself (RS256, Google's securetoken keys, aud/iss/exp), reads each named inbox item with a service account and sends only items written by that caller in the last 10 minutes, unread, not sent before; FCM HTTP v1 to the recipient's newest 10 devices, title in the device's language, link kept inside the app; 30 calls/min per person. Service account key only in Script Properties.
- Changed (rules): `pushDevices/{uid}/devices/{deviceId}`: only the owner reads/writes; fields token, lang, platform, updatedAt (server time); maintenance pause applies.
- Changed (hosting): `apps-script/**` not served.
- Tests: new push-sender 47, push-client 41, push-rules 17 (emulator); inbox 28 (+4 hook checks); workspace-chat-page 31 (stub for the new import); firestore-rules 71, maintenance 16, chat-rules 34, drive-rules 55, document-register 36, inbox-ui-pwa 35, drive-documents-page 50, document-review-workflow 97, document-shared-workflow 54, maintenance-notice 13, drive-client 36, drive-project 76, signin-popup 11, drive-return 10: all pass locally.
- Live after merge: rules for device records; the app code is dormant (settings empty), so nothing changes for users until the owner's setup.
- Owner steps (once): `docs/PUSH_NOTIFICATIONS_SETUP.md` (VAPID key, service account with Firebase Cloud Messaging API Admin + Cloud Datastore Viewer, Apps Script project + Script Property, deploy as web app, paste both values).
- Open: real-device test on the tablet and Elfaza's phone after setup; PR #67's document discussion gets closed-app notifications automatically if it writes inbox items through `notifyDocumentUpdate`/`notifyProjectPost`.

### 2026-12-24 17:30 — Claude — PR (document review: smooth viewing, light page previews kept in the browser, document discussion, print with revision notes)
- Builds on PR #66 (pinch zoom and panels): this branch contains #66's two commits; merging this PR also lands #66.
- Changed (app, review workspace speed): measured cause of the lag: PDF.js drew every page on the screen's own thread, drew all thumbnails (up to 80 pages) right after opening, which also held up zoom and page changes behind them, started a new PDF engine worker for every document, and kept nothing it had drawn. Now: pages, the zoom detail layer, thumbnails and pages drawn ahead are drawn in PDF.js 6.5's renderer worker (OffscreenCanvas; main-thread drawing remains the fallback); one engine worker is shared by every document and starts in the background when Documents opens; thumbnails are drawn only when they scroll into view, one at a time, and only while no finger, pen stroke or page drawing is busy; the next and previous page are drawn ahead at fit width; the last 4 drawn pages are kept in memory (18 M px cap), so going back to a page is instant; a pinch that starts while the last zoom is still being drawn continues from what is on screen; pen strokes update once per screen frame and grow point by point (with the browser's in-between points).
- Changed (light page previews, owner's idea): each page seen at fit width is saved as a screen-size WebP picture, thumbnails as PNG, in a separate browser database (`ALSO_REVIEW_CACHE`, about 200 MB, oldest removed first). Reopening shows that picture at once, then the sharp page replaces it. At high zoom only the visible part is drawn sharp (detail layer from #66). Markup coordinates stay normalized to the original page. The file in Drive and the original on the device are never changed; removing a document removes its pictures.
- Changed (document discussion, owner: "Don't let the chat on this working space disappearing. That how we record the revision."): the Discussion tab no longer goes empty ("Select a markup") when no markup is selected: it shows the whole review conversation of the document, oldest first (document comments and every markup comment with its markup reference, author, role, time in WIB). A comment with no markup selected is a document comment; selecting a markup narrows to its thread, "All discussion" goes back. Undo never removes a comment. Shared documents: each document comment is its own Firestore record (`projects/{p}/documents/{d}/discussion/{msgId}`, never edited, no member deletes; removed with the document), and comments by others (document and markup) appear while the document is open (live listeners), no reopening.
- Changed (rules): `firestore.rules` adds the `discussion` match (read: who can see the document; create: Owner/Admin/Contributor/Member who can see it, as themselves, server time, fixed fields, 4 000 characters; no update; delete Owner/Admin or the registering person). Published to Firestore by the hosting workflow on merge.
- Changed (chat stays, owner 17:08: "All chat must stay lived on this chat panel"): selecting a markup no longer narrows the panel to that markup's thread. The whole discussion always stays; the selected markup's comments are marked, its status/delete controls show in the header, and new comments go to it ("Comment on the document" clears it).
- Changed (reply to one message, as in WhatsApp): swipe a message to the left on a touch screen, or press Reply (shown on hover with a mouse). The reply goes where the original is (its markup or the document), shows the quoted message (author, first words) above it, and tapping the quote scrolls to the original and flashes it. Rules: discussion records accept an optional `replyTo` map {id, authorName, text ≤ 200}. Printed REVISION NOTES show "Reply to No. N (author): …" above the reply.
- Changed (print): header button "Print with revision notes": every page at print resolution with its markups (numbered), then REVISION NOTES pages: document, revision, project, printed time (WIB) and by whom; the whole discussion (No., date and time WIB, author and role, reference, comment); the markup list. Uses the browser's print (Save as PDF works). Recorded in Activity.
- Tests: new `tests/review-performance-browser.test.mjs` (CI, real Chromium, numbers for this PR and main); `document-review-workflow` 122 (25 new: discussion, replies by button and swipe, quote jump, print, reload); `document-register` on the emulators 47 (11 new: replies with quote, malformed quote refused, live discussion, viewer read-only, no writing as someone else, no made-up time, no edit, no member delete, removed with the document); Stage A contract updated; all jsdom suites pass. Rust/C++ assessment with measurements added to ADR-0001 (keep PDF.js).
- Live after merge: for team accounts while the pause stays on.
- Open: owner to try on his tablet; numbers from CI in the PR.

### 2026-12-24 16:25 — Claude — PR (document review: pinch zoom on the drawing only; panels can be hidden and pinned)
- Changed (app, review workspace): owner's tablet test (browser tab and installed app): a two-finger pinch on the PDF zoomed the whole screen (tool rail, comment panel, everything) instead of the drawing. Cause: the review screen let the browser zoom the page (`touch-action: pinch-zoom` on the drawing overlay, normal viewport scaling) and the drawing had no pinch handling of its own. Now the review screen allows the browser to scroll only (`touch-action: pan-x pan-y`, iOS gesture events stopped), and the drawing area takes two-finger gestures itself (touch events, whatever tool is selected): pinch zooms the drawing around the point between the fingers (50 to 800 % of fit width), moving both fingers pans it. While the fingers move the frame is scaled with a CSS transform; when they lift the page is drawn again at the new zoom into a fresh canvas and swapped in (no blank flash). The page canvas is capped at 12 M pixels; past that a second canvas draws only the visible part at full sharpness. A second finger cancels the stroke being drawn, and tap tools (pin, text, eraser, line/area points) act when a single finger lifts, so the first finger of a pinch places nothing. Ctrl + wheel zooms the drawing on a computer. Zoom buttons zoom around the middle. The page is centred with auto margins (a zoomed page can be scrolled to every edge), and "fit to width" works for A1/A0 sheets (the 25 % floor is now 5 %).
- Changed (layout): the tool rail, the sheet list and the comment control are separate side areas. Each can be shown/hidden from the review header and has a pin: pinned = beside the drawing, unpinned = floating over the drawing's edge so the drawing keeps the full width. New "Drawing only" button hides the header and every panel (and uses full screen where the browser allows); one "Panels" button brings them back. Choices are remembered on the device (`also.review.layout`). Wide screens start with everything pinned; tablet portrait starts with the sheet list and comments unpinned and closed. Phone keeps the bottom tool row.
- Tests: new `tests/review-touch-browser.test.mjs` (real Chromium, touch screen, tablet landscape browser tab + tablet portrait installed app + phone, real pinch/drag through the browser input pipeline, multi-page A1/A3/A4 PDF): 51 checks; on the old code it shows the screen zoomed 5x and the drawing unchanged. Added to the review job in `firebase-emulator-tests.yml`. Updated two expectations in `document-review-workflow` (97) and the Stage A contract (canvas transform name). All jsdom suites pass.
- Live after merge: the new zoom and panels in the review workspace for team accounts (pause still on).
- Open: owner to try on his tablet. The bar with ✕ and the address at the top of his installed-app screenshot is Chrome's own; "Drawing only" hides it with full screen.


### 2026-12-24 21:40 — Claude — PR #72 (submissions visible to Owner, Admins and Contributors; ISO 19650 status codes in file names)
- Changed (app): a real test showed an Admin getting "No documents" in Google's window when opening a submission. Submissions' 02 SHARED is now shared view-only with the Owner, Admins and Contributors (ADR-0002 B10), re-checked whenever the submitter opens ALSO with Drive connected; Contributors may open others' submissions before publishing; Drive connected with a different Google account than the ALSO account is refused with a switch-account card (files are shared with the ALSO email, so another account sees nothing).
- Changed (app, same PR): ISO 19650 status codes in file names (ADR-0002 B11): S3_ on submit, S4-<Admin initials>_ when an Admin reviews (moved to the Owner's new 02 REVIEWED), A1_ on the Owner's approval (03 PUBLISHED); legend in Documents. Rules: `reviewedFileId`/`reviewedLink`, written only by the Admin's review.
- Changed (app, same PR): no Request access for Admins or Contributors (ADR-0002 B12); opening a document reads ALSO's own shared files directly, Google's picker only for files ALSO can't see.
- Tests: drive-project 93, drive-documents-page 56, drive-client 40, drive-rules 57.
- Open: the exact cause on Elfaza's laptop is not confirmed (likely the Drive account differs from her ALSO account, or the sharing to her had not happened yet); both are covered. Submissions still stay in the submitter's Drive (B7); the owner asked about the Owner's "unreviewed" folder.

### 2026-12-24 15:10 — Claude — PR (third team account for review during the pause)
- Changed (rules): the maintenance team list in `firestore.rules` gets a third account (the owner's teammate who reviews the app), listed by SHA-256 like the others. The owner added the same address as a Google OAuth test user.
- Live after merge: that account can sign in and use the app during the pause; everyone else still sees the notice.
- Open: nothing.

### 2026-12-24 15:20 — Claude — PR #64 (installed app: Drive connect in the same window; Google window never opened after a wait)
- Changed (app): first real phone test (Chrome, installed app): connecting Drive showed "pop-up blocked" and then Google's "Required parameter is missing: response_type" (Error 400). Causes: the workspace never pre-loaded Google's sign-in code, so the tap was used up by the wait and Chrome blocked the window (Chrome re-opens it without its details); and in the installed app Google's pop-up loses its way. Fixes: Google's code loads with the page; if it is still loading, or a window is blocked, or the step came from choosing a file, ALSO shows its own "Continue" button and opens Google from that tap, then carries on (chosen file kept). In the installed app ALSO goes to Google in the same window and comes back through the new `drive-return.html` (checks the request, keeps the 1-hour drive.file token for that window only, clears the address, returns to the project and carries on: folder setup, file list, folder health). Firebase sign-in in the installed app stays a same-window redirect; in a browser tab it is a pop-up first.
- Owner step (once): Google Cloud > Clients > Web client (auto created by Google Service) > Authorized redirect URIs > add `https://also-project-assistance.web.app/drive-return.html` (docs/GOOGLE_DRIVE_SETUP.md 4d).
- Tests: drive-client 36, new drive-return 10, drive-documents-page 50, signin-popup 11.
- Open: confirm on Elfaza's phone in the installed app and in Huawei Browser.

### 2026-12-24 14:55 — Claude — PR (sign-in pop-up first)
- Changed (app, sign-in page): Google and Microsoft sign-in now open a pop-up first; the same-tab redirect is only the fallback when a pop-up can't open. Reason: on 2026-12-24 a team account on an Android browser got Firebase's "Unable to process request due to a missing initial state" page after the redirect came back (the browser lost the redirect's sessionStorage step). authDomain was already the same site, so this is the browser losing storage, not a domain setting. The "missing initial state" error also gets a plain message.
- Tests: new `tests/signin-popup.test.mjs` (10), added to the emulator workflow's no-emulator step.
- Live after merge: sign-in for team accounts (pause still on). No Google Cloud change needed (same /__/auth/handler).
- Open: confirm on Elfaza's phone; if her browser also blocks pop-ups the old redirect still runs.

### 2026-12-24 14:10 — Claude — PR #63 (Drive folders under ALSO / ALSO PROJECT ASSISTANT, ALSO's own file list, Picker test fix)
- Changed (app): every ALSO Drive folder now lives in My Drive / ALSO / ALSO PROJECT ASSISTANT (owner's project folder and each person's submissions folder); folders the first build left loose move in by themselves when Drive is next connected. "Choose from your submissions folder" shows ALSO's own list (Submit on a 01 WIP file moves it to 02 SHARED); Google's picker is only the fallback "Find it in Google Drive", grid view, sized to the screen, no Upload tab. ADR-0002 B8, B9.
- Changed (tests): `drive-client` no longer assumes an empty Picker key (the owner pasted it on main, 7af3f39); new checks in drive-client (31), drive-project (76), drive-documents-page (42).
- Live after merge: the new folder layout and file list for team accounts (pause still on). Not yet tried in a real browser.
- Decided: owner's words in ADR-0002 B8 and B9.
- Open: Owner Return; Member vs Viewer; privacy policy page + publishing the consent screen before reopening; real test with Elfaza.

### 2026-12-24 05:13 — ChatGPT — PR #62 (ALSO foundational governance for website)
- Changed (docs): added `docs/ALSO_FOUNDATIONAL_FRAMEWORK.md` with the six owner-approved definitions. Definition 05 retains the expanded wording about global and regional learning and respect for Indonesia’s diverse cultures, values, and heritage.
- Changed (website governance): added `docs/ALSO_WEB_DEVELOPMENT_GOVERNING_PRINCIPLES.md`, establishing the foundational framework as the highest ALSO-specific authority for website identity and content.
- Changed (contributor instructions): updated `AGENTS.md` so contributors must read and follow the foundational framework and website governing principles before work.
- Live: nothing. Documentation-only PR; no website or application code, Firebase configuration, data, security rules, hosting, DNS, or production deployment changed.
- Decided (owner): the six definitions were reviewed and locked in the conversation; Definition 05 must retain its expanded cultural and heritage wording.
- Open: owner review and explicit approval before merging PR #62. A merge to `main` can deploy to production.
 
### 2026-12-24 05:20 — Claude — PR #60 (Drive project folders, submissions and approval; same PR as the plan)
- Changed (app): Documents uses Google Drive. Owner: one "Connect Google Drive" tap (Google's Allow screen, once); ALSO creates "ALSO - <project>" with `03 PUBLISHED` and `04 ARCHIVE` and shares it by role (Admin = Editor; Contributor, Member, Viewer = Viewer). Creating a project asks Drive from the same tap, so the folder appears by itself. Submitting (Contributor, Admin, Owner): "Upload from this device" or "Pick from your submissions folder"; the file stays in the submitter's own Drive ("ALSO - <project> - SUBMISSIONS", `02 SHARED`, view-only for the Owner and Admins). Admin: "Reviewed: pass to Owner" (no reject). Owner: "Approve" copies the file into `03 PUBLISHED` of the Owner's Drive (Owner owns the official copy); approving without the Admin review asks first and is recorded. A superseded published revision moves to `04 ARCHIVE`. Each row shows its ISO 19650 stage and the trail submitted → reviewed → approved. Members open a document once it is published. Request access (view/edit) → owner's bell → Approve/Decline in Folder health. Folder health: folder state, people and their Drive access, people with access outside the project, requests, files and their owners, Check all files, new folder if deleted. ISO 19650 note at the top of Documents.
- Changed (roles/rules): new role `contributor`. Register: Owner, Admin, Contributor; with a project folder every entry names its Drive file. New `projects/{pid}/drive/{config,access}`, `accessRequests/{uid}`, `submitFolders/{uid}`. Document status rules: `shared` → `reviewed` (Admin only) → `published` (Owner only, names the official copy, `reviewSkipped` when straight from shared) → `archived`; `returned` refused for now.
- New files: `assets/js/also-drive-config.js` (Client ID, empty Picker key), `assets/js/also-drive.js` (Google calls), `assets/js/also-drive-project.js` (logic), `assets/js/also-drive-ui.js` (screens).
- Tests: new `drive-client` 24, `drive-project` 63, `drive-documents-page` 37 (real page), `drive-rules` 55 (emulator); `document-register` 36 (role decision), `workspace-chat-page` 31 (loads the new modules); rules 71, maintenance 16, chat rules 34, chat-two-accounts 14, invite 7, presence 9, inbox 24, document-shared-workflow 54, document-review-workflow 97, maintenance notice 13, inbox UI 35, palette and Stage A contract: all pass.
- Live after merge: the Drive flow for team accounts (pause still on). "Pick from …" needs the Picker key pasted into `assets/js/also-drive-config.js` (uploads work without it). Consent screen in Testing: only listed test users can connect Drive.
- Decided: ADR-0002 §0 (B1–B7) and §12.
- Open: Owner Return; Member kept or merged into Viewer; privacy policy page + publishing the consent screen before reopening; real-browser check with Google.

### 2026-12-24 00:55 — Claude — draft PR (Drive project folders plan, docs only)
- Changed (docs): new `docs/architecture/ADR-0002-GOOGLE-DRIVE-PROJECT-FOLDERS.md` (plan: owner-created project folder in the owner's Google Drive, role sharing Viewer/Editor, Picker limited to the folder with a parent check, Request access, folder health; scope `drive.file` only; client side, Spark plan) and `docs/GOOGLE_DRIVE_SETUP.md` (one-time Google Cloud steps for the owner).
- Live: nothing, docs only.
- Decided: owner rules quoted in ADR-0002 §1 ("For regular member, they can only have acces to view", "our system must directing them to create a shared folder in their g drive", "Rule that prefent the user to selecting file outside the shared folder", "the project owner have full control and full responsibility for the document and folder health").
- Decided (D1): "Owner and Admin only" register documents; Members ask for edit access.
- Open: owner to do the setup and send the OAuth Client ID and Picker key; decisions D2–D4 in ADR-0002 §10; PR #59 merged; building waits for the setup and the owner's go.
### 2026-12-24 05:15 — Claude — PR #61 (Indonesian ISO 19650 text keeps technical terms in English)
- Changed (website, language): the Indonesian ISO 19650 strings in `site-i18n.js` keep technical terms in English: heading "Information management ISO 19650"; "document management", "BIM coordination", "information management" and "built asset" stay English inside the Indonesian sentences. English text unchanged.
- Decided (owner, 2026-12-24): "for all of the technical thing like information management, it should not be translated ... It can losing its meaning."
- Open: owner still to pick between "follow ISO 19650" and the current "informed by the principles and guidance of the ISO 19650 series" wording before merge.

### 2026-12-24 01:43 — ChatGPT — PR #61 (corrected ISO 19650 website wording)
- Changed (website): replaced the homepage and Services-page statements that said the document/BIM workflows “follow ISO 19650”. The revised wording says ALSO's approach is informed by the principles and guidance of the ISO 19650 series, with relevant practices applied according to each project's scope, requirements and agreed information management arrangements.
- Changed (website): added a text-only external link to the official ISO Building Information Modelling (BIM) overview page at the end of the explanatory copy. The link is blue and underlined; no ISO logo or ISO publication content is reproduced.
- Changed (language): added matching Indonesian translations for the Services heading, both descriptions and the link text. The language switch translates the link label without changing its destination.
- Safeguard (owner requirement): do not state or imply ISO certification, accreditation, endorsement or formal conformity assessment. Do not use “ISO certified”, “ISO accredited”, “ISO endorsed” or “ISO compliant”. Use the approved qualified wording only; any future standards-related marketing claim requires the owner's review and approval. Keep English and Indonesian claims equivalent.
- Live: nothing deployed. PR #61 remains open for owner review. No production URL, canonical domain, hosting configuration or production deployment was changed.
- Verification: fetched the updated files from the PR branch; confirmed the former “follow ISO 19650” claims are absent, both pages contain the official ISO link, the link styling is present, and the Indonesian strings are present. A visual browser review has not yet been performed.
- Open: owner to review the wording and the PR before any merge or live deployment.

### 2026-12-24 00:05 — Claude — PR (same register for every member; Download then Open; revisions; project folder link)
- Cause found: the owner tapped a teammate's chat link and the register was empty. Her document was registered before PR #58 (or in a tab opened before it), so it stayed only on her device; the shared register had no entry, and the page showed only a short-lived toast.
- Changed (app): documents still only on this device (this project, registered by this account) go into the shared register by themselves when the register loads (visible to Owner, Admin and Members; markups included; tried once per visit). Registering without a file link asks first. Rows: Download from the link, then Open (fingerprint check); the registrant of an entry without a link gets Add file link. A chat link to a document not in the register now leaves a notice on the register page with Check again; a Refresh button reloads the register. New revision: anyone who may add documents registers an updated file with their own Drive link; the new entry names the one it replaces (`supersedes`), the older one stays with its own link and markups and shows "Superseded by Rev. X"; the same file is refused. Project folder link (`projects/{pid}.folderLink`): set by the owner (or an Admin), shown to every member; a link that asks for access tells the member to ask the project owner. A mention on a document that is still device-only offers to share it first, and the chat message says when it isn't shared. A tab left open across a release offers a Reload when it comes back into view (version.json, at most every 5 minutes).
- Changed (app, same PR, owner's later asks): guided project folder setup for the owner (after creating a project, and once per visit while a project has none): suggested name "ALSO - <project>", Open Google Drive, steps, paste a Google Drive folder link, Skip for now with a reminder on Documents. Only the owner sets it in the app. File links must be Google Drive or Google Docs file links; a folder link or another site is refused; the project folder is shown beside every link field ("Save the file in the project folder first"). Request access on the folder and on rows without a copy: opens the Drive link and puts a request in the owner's bell (who, which file or the folder, Viewer for Members and Viewers, Editor for Admins); the app never grants Drive access.
- Changed (rules): `documents/{docId}` accepts an optional `supersedes` id; `managerUpdate` checks `folderLink` is https or empty; inbox kind `request` (channel `documents`, sent by an Admin, Member or Viewer, only to the project owner).
- Not enforceable yet: keeping files inside the project folder needs a Drive sign-in (Google Picker limited to the folder, parent check) and belongs with the Drive API step / document manager. Attachments from the document manager will follow the same rule (a reference to the registered revision and its Drive link, never an upload); the review workspace's Attach to chat already posts only a link.
- Tests: document-shared-workflow 54 (auto-share, link prompt, folder setup, Drive-only file links, new revision, member Download/Open, Request access); document-register 34 (revision reference, folder link rules); document review workflow 97; workspace chat page 31; inbox 24 (access requests); rules 71; maintenance 16; chat rules 34; chat-two-accounts 14; presence 9; invite 7; contract and palette tests.
- Decided (owner): "the registered document list must be same in all user windows"; members get "a button to download the files from the files link"; "anyone who update the document will automatically replace the active link"; "the project owner is the one who share the link"; "All what happen in the drive is the project owner responsibilty"; "Everyone with specific role must able to request for access. For regular member, they can only have acces to view"; "before they landed a new folder, our system must directing them to create a shared folder in their g drive"; "Rule that prefent the user to selecting file outside the shared folder". Folder creation by the app and mirroring belong to the future Drive step / document manager.
- Open: not looked at in a real browser; a member still taps Download once and picks the file once per revision (a browser can't fetch a Drive file without a Google sign-in).

### 2026-12-23 22:20 — Claude — PR #58 (same PR as Stage B; owner: one merge)
- Changed (app): one bell for everything on both app pages. Each person now has an inbox (`inbox/{uid}/items`): posting in a project chat puts one item per channel in every other member's bell, an @mention (chat or markup) puts its own item with the link to the markup, and registering or commenting on a shared document notifies the roles that can see it. The bell lists items from all projects with a project filter and "ALSO notices" (from `announcements.json`: software updates, terms and policy), Mark all as read, and opens the right project and channel or markup. Opening a channel marks its item read. The fake sample notifications are gone. "Turn on notifications" asks the browser for permission only after a click and remembers "Not now"; while an ALSO tab is open, new items show a system pop-up. Install app button (Chrome/Edge/Android prompt, iPhone/iPad steps), manifest, icons from the ALSO logo (colours unchanged), and a service worker that caches nothing.
- Changed (data/rules): `assets/js/also-data.js` (watchInbox, notifyProjectPost, notifyDocumentUpdate, markInboxRead); new `assets/js/also-inbox.js`, `assets/js/also-pwa.js`, `sw.js`, `manifest.webmanifest`, `announcements.json`, `assets/icons/`; `firestore.rules` new `inbox/{uid}/items/{id}`; `firebase.json` no-cache headers for `sw.js` and the manifest.
- Tests: new `tests/inbox.test.mjs` (19, emulator, real rules) and `tests/inbox-ui-pwa.test.mjs` (35, bell list, pop-ups, install); `workspace-chat-page` now 31 (the page's own Send writes the inbox item through the rules; opening a channel marks it read; read budget with the inbox listener); rules 71, maintenance 16, chat rules 34, chat-two-accounts 14, presence 9, invite 7, document-register 28, document review workflow 97, maintenance notice 13, shared workflow 27, contract and palette tests: all pass.
- Decided: owner asked for the bell to reach other accounts, browser notification permission ("since we can do transactional email yet"), one bell for "everything ... including software update. term and policy update", and installing from the browser ("that would be great").
- Also: editing `firebase.json` runs the website workflow on this PR. Its QA step failed on the partners heading, which stays English in both languages by the owner's choice (PR #51); `tests/website-screenshots.mjs` now accepts it. That workflow also made its usual 7-day website preview channel (`website-pr-58`, expires 2026-12-30).
- Open: pop-ups only while an ALSO tab is open; push while the app is fully closed needs a server (not approved). Notice read marks are per device. Not looked at in a real browser.

### 2026-12-23 21:20 — Claude — PR (shared document register, Stage B)
- Changed (app): the document register is now shared with project members by role. Registering a file stores only a small register entry online (title, revision, SHA-256 fingerprint, optional https file link, who may see it: Owner and Admin only / + Members / + Viewers); the file stays on the registrant's device. Markups, comments, scales, page order and recent activity are shared per document. A member who opens a chat mention link (or Open in the register) without the file is asked once for their own copy; the app accepts it only if the fingerprint matches, keeps it on that device, then opens at the marked page with the markup selected. Documents registered before this update show "Only on this device" with "Share with project" (sends the entry and its existing markups). The chat post now shows the real registrant name. Mentioning someone whose role can't see the document shows a warning. Viewers read only. The old demo Owner/Member view toggle and local access requests are gone from the register.
- Changed (data/rules): `assets/js/also-data.js` (listDocuments, registerDocument, updateDocumentSharing, removeDocument, loadDocumentReview, saveMarkup with merge of simultaneous comments, deleteMarkup, saveReviewState); `firestore.rules` new `projects/{pid}/documents/{docId}` with `markups/{id}` and `state/review`.
- Traffic: register read once per visit, markups once per open, only changed markups written. No Storage, no Functions, Spark plan.
- Tests: new `tests/document-register.test.mjs` (28, emulator, real rules) and `tests/document-shared-workflow.test.mjs` (27, real page across separate devices); document review workflow 97/97; rules 71/71, maintenance 16/16, chat rules 34/34, chat-two-accounts 14/14, presence 9/9, invite 7/7, workspace chat page 28/28; contract test updated for Stage B.
- Decided: owner asked for a mentioned member to land on the marked page from the chat; "do it". File transport: owner picked "File on each device".
- Open: no live updates while two people have a document open (reopen to see new comments); Google Drive auto-fetch and reordered-PDF export not built. Not looked at in a real browser.

### 2026-12-23 20:15 — Claude — PR #57 (maintenance notice names the refused address; team address corrected)
- Changed (app): when an account is refused during the pause, the red notice now shows the address that was refused (only to that person, after sign-out; shown as text, never as page code) and says if Google/Firebase reports it unconfirmed. A "Use a different Google account" button opens Google's account picker. English and Indonesian.
- Why: the owner's teammate still saw the refusal after PR #56. The rules are live and pass for the listed address on the emulator (exact case-insensitive match; Gmail dots count), so the account she signs in with most likely carries a different address. This shows which one.
- Tests: new `tests/maintenance-notice.test.mjs` (13 checks) in the document-review-workflow CI job; maintenance-switch 16/16; contract and palette tests.
- Rules: PR #56 added a mistyped address (two letters swapped). This PR replaces that hash with the hash of the address the owner typed at 20:10 Jakarta, so the team list is the owner's main Gmail plus that teammate only.
- Live: after the owner's Merge.

### 2026-12-23 19:35 — Claude — PR (maintenance team: second account)
- Changed (rules): added one SHA-256 hash to `maintenanceTeam()` in `firestore.rules`, so a second team account can use the app during the soft-launch pause. The address is not written in the repository (public repo); the owner named it in the main chat.
- Live: after the owner's Merge (the Hosting workflow publishes the rules). That account must sign in with a confirmed email.
- Decided: owner, asked whether to add the account: "Ok. i am relying on you. Add Elfaza".
- Open: OpenAI PR #43 also edits this list; whichever merges second needs its list merged by hand.

### 2026-12-23 19:45 — Claude — PR #55 (same PR as the chat mentions; owner: one merge)
- Changed (app): review workspace rebuilt to the owner's sketch. Full screen. Left top: document switcher and page list (thumbnails, drag a page or use the arrows to reorder; the order is saved with the review, the original PDF is untouched). Left bottom: one toolbox of ALSO icon buttons (tooltip and aria-label in English/Indonesian): Select, Comment pin, Pen, Revision cloud, Arrow, Highlight, Text, Calibrate, Length, Polyline, Area, Eraser, Undo, Redo, Delete, Cloud outline/filled, page and zoom. Middle: the page. Right: Comment control (Thread, Markups on this page, Activity), folds away; slides over the page below 1100 px. Top right: page-list and comment toggles, Full screen, Attach to chat, Save, Close.
- Changed (tools): Undo/Redo cover every change (create, erase, delete, reply, status, cloud style, scale, page order); Delete key and Ctrl/⌘+Z, Ctrl+Y. Scale calibration per page (line over a known dimension, real length such as 6 m or 6000 mm), then Length, Polyline and Area in real units, kept at every zoom. Revision cloud has a leader arrow to a callout showing its first comment, and an outline or filled style. Activity record: who did what with the exact time (created, replied, mentioned, posted to chat, status, deleted, style, scale, page moved, undo/redo, attached). Attach to chat posts the document card and a link to #general. Overlapping page renders are now cancelled instead of failing.
- Storage: the `reviews` record now also holds `scales`, `pageOrder` and `log`. Still local to one browser; no Firestore change, rules unchanged.
- Checked: `tests/document-review-workflow.test.mjs` 97/97 (adds toolbox, undo/redo, eraser, delete key, calibration, length/polyline/area values, cloud leader/style, page reorder + undo, attach, activity record, save/reload, tablet portrait/landscape and phone widths); `workspace-chat-page` 28/28 on the emulators; contract and palette tests.
- Open: not yet looked at in a real browser (none available in the test environment). Exporting a reordered PDF as a new file, and shared markups in Firestore, are next.

### 2026-12-23 18:50 — Claude — PR (markup @mentions to project chat)
- Changed (app): a document markup comment that @mentions project members now posts a message in the project chat (#general) as the commenter, through the chat's own send path (`window.alsoChat.postReviewMention` → `D.sendChatMessage`), so the chat's existing mention highlight, unread counters and bell work for it. The message names the document title and file, revision, page, markup type and number, status, who registered the document and when, the comment author and the comment text, plus a link (`?project=…&review=<documentId>&markup=<markupId>`) that opens the review workspace at that markup. Comments show "Posted in #general". Viewers can't post (chat rules), so they get a message instead.
- Rules: unchanged; it uses the plain chat message shape already allowed in #general. No PDF bytes or markups go to Firestore.
- Live: after the owner's Merge. While the soft-launch pause is on, only team accounts can sign in, so teammates see these posts once the app reopens or they are added to the team list.
- Decided: owner: mention-to-chat is the top priority; "just like a regular chat. We already built that."
- Open: the link opens the full markup only on the device that made it, because Stage A keeps markups in that browser. Next step proposed: shared markup metadata in Firestore. Then the owner's list: undo/redo and eraser, one floating toolbox with full-screen document and a page-thumbnail panel (no permanent discussion panel), scale calibration with length and area, cloud leader with outline or filled style.

### 2026-12-23 17:50 — Claude — PR #54 (continues OpenAI's Stage A work, handed over by the owner)
- Changed (app): fixed the document review workspace so it really works. PDF pages never drew in a browser (the page passed a 4-number canvas transform; canvases need 6), so every PDF showed "PDF preview failed". Switched PDF.js 6.5.438 to its legacy build (the modern build needs the newest browsers) and passed it the font, character-map and image-decoder folders. Markups and discussions now live in their own IndexedDB store (`reviews`, keyed by documentId, DB version 3); the stored original file is no longer rewritten on every autosave, and markups saved by the earlier PR build are moved once. Closing (including ✕) or switching documents within the 450 ms autosave delay no longer drops the last edit, and ✕ no longer leaves other dialogs at review width. Select mode lets a finger scroll and pinch the page on a tablet; drawing tools take the pointer. Revision cloud is now scalloped, arrows have heads, text notes are visible. Registering a file saves it first (as before PR #54) and opens review only for PDFs and images. Review labels follow the Indonesian setting. Remove also deletes a document's review notes.
- Changed (tests/CI): new `tests/document-review-workflow.test.mjs` (42 checks: real 3-page PDFs, every tool, threads, mentions, status, zoom/fit, page navigation, save/close/reopen after reload, tablet width, Indonesian, data move from the earlier build, remove) as its own Node 22 CI job; contract test updated. Removed the one-off PR #54 cleanup step from `firebase-hosting.yml` (its run on 2026-12-23 10:11 UTC removed the pr-54 preview channel and verified the Auth allowlist entry was gone).
- Changed (docs): `docs/architecture/ADR-0001-COMPUTATIONAL-TECHNOLOGY-STRATEGY.md`.
- Live: nothing until the owner says Merge. After merge, only team accounts can reach the app while the soft-launch pause stays on.
- Decided: owner: Rust and C++ are part of ALSO's computational strategy, used only after a measured need. Owner (via main chat): "I'm hand over it the task to you".
- Open: visual check in a real browser on desktop and tablet, both themes (no browser was available in the test environment). The older unused sample-drawing editors (`opendocument`, `openDocumentEditor`) are unreachable and left untouched. Next stages: scale calibration with length and area; shared review metadata in Firestore; markup @mentions posted into the existing project chat.

### 2026-12-23 — OpenAI — PR #54
- Changed: established the document-collaboration product foundation and added Stage A to the workspace: PDF page rendering/navigation, page-anchored comment pins and markups, per-markup discussion threads, project-member selection for structured @mentions, thread status, and local IndexedDB persistence (app/docs/CI).
- Live: not deployed; isolated PR branch only. Existing authentication, project chat, Firestore rules, maintenance switch and hosting configuration are unchanged.
- Decided: owner narrowed current development scope to Bluebeam-inspired document review with contextual discussion; scheduling and unrelated project-management expansion are excluded.
- Constraint: Stage A remains single-browser/local-only. It does not send real notifications or share document bytes/threads with other users. Shared storage and multi-user collaboration require a separately approved backend path.
- Open: automated contract test and browser QA in both themes and responsive layouts; then plan shared storage, shared markup metadata, and notification delivery.
### 2026-12-23 14:10 — OpenAI — PR #53
- Changed: mapped the project portfolio hero, category panels, active view control and category dropdown to the canonical light-theme tokens. Their page-level CSS had hard-coded dark surfaces, which bypassed the shared theme switch (app).
- Live: not yet; isolated branch and PR only. Production remains unchanged pending owner approval.
- Decided: preserve both themes; light mode must use white/cool-grey surfaces and readable dark text.
- Open: verify the portfolio screen in both themes and review remaining hard-coded dark component colours before merge.

### 2026-12-23 08:27 — Claude — PR #51
- Changed: the website footer heading stays "OUR SUPPORTING PARTNERS" on the Indonesian page too; its entry was removed from the Indonesian dictionary in `website/public/site-i18n.js` (website).
- Live: yes, after merge.
- Decided: owner: "OUR SUPPORTING PARTNERS for both language". Do not translate this heading.
- Open: none.

### 2026-12-23 08:25 — Claude — PR #50
- Changed: added this hand-off log, a "Before you start" section and a commit message rule in `AGENTS.md`, and `CLAUDE.md` pointing to them (docs). `CLAUDE.md` added to the Hosting ignore list in `firebase.json` so it is not published on the app site.
- Live: nothing, docs only.
- Decided: owner: both agents "must write a clear commit that must always being read every both of you want to start something".
- Open: `docs/INVITATION_EMAIL_SETUP.md` still describes a Supabase Edge Function and is out of date.

### 2026-12-23 08:14–08:17 — OpenAI — PRs #47, #48, #49
- Changed: website button hover contrast in both themes and website dark theme aligned to the colour standard (`website/public/site-theme.css`, website); app dark theme set to the standard palette (`assets/css/also-app-theme.css`, app) with a palette test.
- Live: yes. Each PR was merged within a minute of being opened.
- Open: none recorded.

### 2026-12-23 08:08 — Claude — PR #46
- Changed: removed the full stop after info@alsoengineers.com on the website home page (website).
- Live: yes, deployed 08:08.
- Open: none.

### 2026-12-23 03:08–05:23 — OpenAI — direct to main
- Changed: added `docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md` and the brand rules in `AGENTS.md` (docs); light/dark theme switcher and light theme for the app; Project Assistant feature gallery on the website (app, website).
- Live: yes (pushed to `main`).
- Note: these went straight to `main` with no PR. From now on, use a PR and add an entry here.

### 2026-12-22 21:47 — Claude — PR #37
- Changed: temporary maintenance pause for the app (app, rules, website).
- Live: yes. App paused.
- Decided: owner: "Not deletion. Just temporary shut down."
- Open: reopen when the owner says "reopen".
