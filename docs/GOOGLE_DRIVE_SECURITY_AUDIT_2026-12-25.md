# Google Drive Security and Policy Audit — 2026-12-25

**Status: IN PROGRESS — NOT CLEARED FOR RELEASE**

This is an interim source-code and CI review of branch `feat/project-folder-sources-workspace`, head `a10d52a4e902f2cf5a399d796a1a093dd11fab8b`. It is not a Google OAuth verification result, a penetration test, or a complete audit of Google Cloud configuration.

## Verified findings

### 1. OAuth scope
- The browser token flow in `assets/js/also-drive.js` requests `https://www.googleapis.com/auth/drive.file`.
- The installed-app redirect flow in `assets/js/also-drive-return.js` requests the same scope through Firebase's Google provider.
- Google classifies `drive.file` as a non-sensitive scope that grants access to files created by the app or explicitly opened/shared with it through the Picker or app file picker.
- No broader Drive scope was identified in these two inspected OAuth paths. This is not yet a repository-wide proof that no other auth path requests broader scopes.

### 2. REMEDIATION COMMITTED — access token removed from tokeninfo URL; CI pending
- At the initial reviewed head, `drive-return.html` called `https://oauth2.googleapis.com/tokeninfo?access_token=` plus the bearer token. This was a confirmed URL-exposure risk.
- On 2026-12-25, commits `f66adbb170f2ca56dfd69e211213334188adfaa1` and `fd3b0397323c61cb903f23ad7a42ac9ce81cc47a` removed that call and added a regression assertion that the redirect flow does not call tokeninfo or put a bearer token in a URL.
- The return logic now checks `oauthScope` in Firebase's OAuth token response when available; Drive API requests remain subject to Google's server-side scope and file authorisation checks. When Firebase omits `oauthScope`, the app does not claim independent scope verification; the Google API is the enforcement point.
- CI run `51749702246` was pending at the time of this report. This remediation is **not yet verified by a passing CI run or real-device OAuth test**.

### 3. Public Picker API key — configuration not verified
- `assets/js/also-drive-config.js` contains a Google Picker API key in browser source.
- Browser-side Picker keys are expected to be visible to clients; security depends on effective website and API restrictions.
- Required external verification: confirm website restrictions include only intended app origins (plus Google's documented Picker iframe origin where required), and API restrictions limit the key to the APIs actually used. Repository source cannot establish these Cloud Console settings.
- If the key has ever been unrestricted or exposed outside intended use, rotate it after restrictions are configured and test the deployed app.

### 4. Drive file access boundary
- `assets/js/also-drive.js` uses Drive REST v3 calls for folder lookup/listing, metadata, permissions, upload, copy, move, rename and download.
- Folder listing is scoped by a supplied parent folder ID; the project layer contains ancestry checks and Picker confirmation logic.
- The app's intended project-folder boundary is not equivalent to permission to enumerate every descendant under `drive.file`. Real Google-account tests are required for each role and shared-folder case.
- The current automated fake-Drive tests do not prove Google's actual OAuth file authorisation or inherited permission behaviour.

### 5. Token handling
- The browser token flow stores the short-lived access token in `sessionStorage`; no Drive refresh token is intended.
- The redirect flow also stores the token in `sessionStorage`, then signs out its separate Firebase Auth instance.
- This review has not yet traced every token-bearing request, browser extension/service-worker interaction, crash report, analytics path, or every Firebase Auth side effect. Treat token lifecycle and account-linking behaviour as OPEN pending full review.

## CI state at reviewed head

Commit: `a10d52a4e902f2cf5a399d796a1a093dd11fab8b`

- Firebase Hosting workflow: job succeeded, but the actual Hosting deployment step was **skipped** for this pull request.
- Firebase emulator regression workflow: **failed**.
  - `tests/drive-project.test.mjs:134` calls the removed `pickPersonalDriveFileForRegister()` method.
  - `tests/document-shared-workflow.test.mjs:116` expects the old `#ocdaFile` control on the Documents page; it is absent after the UI move.
- Do not restore the general personal-Drive picker or old Documents upload control to make these tests pass. Update tests to assert the current privacy-preserving product boundary and current Folders workflow.

## Not yet verified — release blockers

- Complete repository-wide audit of all OAuth scopes, auth clients, redirect flows, API calls, token storage, token logging, and Firebase account linking.
- Google Cloud Console: OAuth consent-screen state, publishing status, authorised domains, client origins and redirect URIs, API enablement, Picker key restrictions, and verification status.
- Current Google rejection notice and exact requested remediation. No cause of a Google rejection is established by this source review.
- Real Google-account permission tests for Owner, Admin, Contributor, Member and Viewer; shared folders; inaccessible descendants; revoked access; expired tokens; and explicit local submissions.
- Security regression tests for no broad Drive scope, no general personal-Drive listing, no hidden uploads/sharing, no bearer token in URLs/logs, and no token persistence beyond intended session.
- Public privacy policy and terms must be reviewed against actual data flows and approved by the owner.

## Decision

**NOT CLEARED. The token-in-URL remediation is committed but awaits CI and device verification. Keep P0 issue #100 open. Do not merge or deploy PR #99 or any Drive-related change until all blockers are resolved, evidence is recorded, and the owner explicitly approves.**
