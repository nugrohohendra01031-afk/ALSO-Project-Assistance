# Database rules tests

Run against the Firebase emulators (needs Java and Node):

```
npm i --no-save firebase-tools@13 firebase@10 @firebase/rules-unit-testing@3 jsdom@24
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore --project demo-also "node tests/firestore-rules.test.mjs"
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore --project demo-also "node tests/chat-rules.test.mjs"
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore,auth --project demo-also "node tests/chat-two-accounts.test.mjs"
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore,auth --project demo-also "node tests/presence-two-accounts.test.mjs"
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore,auth --project demo-also "node tests/invite-two-accounts.test.mjs"
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore,auth --project demo-also "node tests/workspace-chat-page.test.mjs"
```

- `firestore-rules.test.mjs`: contacts, projects, roles, invitations, online status (71 checks).
- `chat-rules.test.mjs`: project chat, who can read, post and delete (34 checks).
- `chat-two-accounts.test.mjs`: the app's own chat code (`assets/js/also-data.js`) with three real
  accounts (Owner, Member, Viewer): live delivery, Viewer can't post, delete, older messages,
  removed member cut off (14 checks). It writes helper copies to `tests/.e2e-tmp/`.
- `presence-two-accounts.test.mjs`: online status with two real accounts: online live, offline when the tab is hidden, "Last seen" labels, nobody sets another person's status (9 checks).
- `invite-two-accounts.test.mjs`: a project invitation by email reaches the second account, shows inviter and role, and after Accept the project appears as shared with them (7 checks).
- `workspace-chat-page.test.mjs`: the real workspace page in jsdom with the data code: chat opens on the newest 30
  messages, unopened channels count unread messages without reading the whole channel, "Show older" reads only the
  next 30 with no gaps, the page has only the Chat, Documents and Overview menus, and each step stays within its read budget (25 checks).
  `counting-firestore.mjs` counts reads the way Firestore bills them.

## Notifications when ALSO is closed (docs/PUSH_NOTIFICATIONS_SETUP.md)

- `push-sender.test.mjs`: the Apps Script sender (`apps-script/push-sender/Code.gs`) in Node with stand-ins for the Apps Script services and a fake Firestore/FCM: real RS256 sign-in tokens (wrong key, project, issuer, expiry, changed content all refused), only real recent unread items written by the caller are sent, never twice, link kept inside the app, both languages, test notification, limits, no key in the code (47 checks). No emulator, no installs.
- `push-client.test.mjs`: `assets/js/also-push.js` (nothing runs while the settings are empty, turn on after a tap, device record, telling the sender, Send a test, Turn off, sign-out, permission taken back), the bell's offer in `also-inbox.js` and `sw.js` (shows the notification, opens only ALSO pages, brings an open ALSO forward) (41 checks). No emulator, no installs.
- `push-rules.test.mjs` (emulator): only you read and write your own device records, exact fields, server time, maintenance pause (17 checks).
- `inbox.test.mjs` also checks that every inbox write is handed to the notification hook with the real item ids.

## Document review on a touch screen (real browser)

- `review-touch-browser.test.mjs`: the real review workspace in Chromium with a touch screen (tablet landscape in a browser tab, tablet portrait as the installed app, phone), real two-finger pinch and drag through the browser's input pipeline, and a multi-page A1/A3/A4 PDF: pinch zooms the drawing only (the screen stays at scale 1), centred between the fingers; two-finger pan; tool rail and header keep their size; pins stay on their spot at every zoom; sharp re-render with a capped canvas and a detail layer; a pinch with a markup tool draws nothing while one finger still draws; panels show/hide, pin/unpin, "Drawing only", remembered on the device. Needs `npm i --no-save playwright@1 pdf-lib@1.17.1 pdfjs-dist@6.5.438` and `npx playwright install chromium` (or `CHROME=/path/to/chrome`). `SHOTS=folder` saves screenshots.
- `review-performance-browser.test.mjs`: speed of the review workspace in Chromium at tablet size with the CPU slowed 4x, on a generated 8-sheet A1 drawing set (~20 000 drawing operations per sheet): open (to the page on screen and to the sharp page), reopen in a new visit, next page and back, a pinch while the document loads, a 120-point pen stroke; prints the numbers. `PAGE=_bench_main.html LABEL=main` measures another copy of the page (CI saves main's copy) for comparison. Checks for this build: page drawn in PDF.js's renderer worker, the stored page picture is shown on reopen, going back to a page is instant. Same dependencies as above.

## Google Drive project folders (ADR-0002)

- `drive-return.test.mjs`: `drive-return.html` (`assets/js/also-drive-return.js`), Drive sign-in for the installed app on a phone or tablet through Firebase's own Google sign-in (no extra Google return address): first visit goes to Google, the answer keeps the token only for this window's own fresh request, checks the Drive permission, signs the separate sign-in out, comes back after a closed Google screen, never goes to another site. No emulator.
- `signin-popup.test.mjs`: the sign-in page's Google/Microsoft buttons open a pop-up first and fall back to the same-tab redirect only when a pop-up can't open (fix for the "missing initial state" page on some phone browsers). No emulator.
- `drive-client.test.mjs`: `assets/js/also-drive.js` against a stand-in for Google (scope drive.file only, folder settings, sharing, uploads, plain error texts, picker at the project folder, empty Picker key message). No emulator.
- `drive-project.test.mjs`: `assets/js/also-drive-project.js` with the in-memory Drive in `fake-drive.mjs`: one-tap folder with ISO 19650 folders, sharing by role, waiting changes applied by the owner or an Admin, no Google account, requests, folder-only picking, uploads, copies, folder health. No emulator.
- `drive-documents-page.test.mjs`: the real workspace page (jsdom) with the fake Drive: owner's one tap, upload into 02 SHARED, refusal outside the folder, Member and Contributor views, Request access, Folder health with Approve, Admin applies waiting sharing, new project gets its folder by itself.
- `drive-rules.test.mjs` (emulator): folder and access records, access requests, register entries naming their Drive file, roles, and the ISO 19650 status rules (only the Owner publishes).
