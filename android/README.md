# ALSO Project Assistant for Android

A **Trusted Web Activity (TWA)**: an Android app with no code of its own that opens the live web app
https://also-project-assistance.web.app full screen in Chrome. Every web release is in the app at once; there is
nothing to rebuild for web changes.

| Item | Value |
|---|---|
| Package id | `com.alsoengineers.projectassistant` (also in `../well-known/assetlinks.json`; never change it once on Google Play) |
| Opens | `https://also-project-assistance.web.app/project-management.html?source=android` (`app/src/main/res/values/strings.xml`) |
| Library | Android Browser Helper (`com.google.androidbrowserhelper`), `LauncherActivity` |
| No TWA browser on the device | Opens in a Custom Tab (`FALLBACK_STRATEGY = customtabs`) |
| minSdk / targetSdk | 23 (Android 6.0) / 35 |
| Icon, colours | Web app icons unchanged (`assets/icons/`), status and navigation bar `#0B2346`, splash on white (same as `manifest.webmanifest`) |

## Run it on a tablet

1. Android Studio: **File > Open**, choose this `android` folder (not the repository root). Gradle syncs by itself;
   the Gradle wrapper is included.
2. Plug in the tablet (USB debugging on), pick it in the device list, press **Run**.

If Android Studio offers to upgrade the Android Gradle Plugin, either answer works.

## Address bar and the signing fingerprint

Chrome hides its address bar only when the SHA-256 fingerprint of the key that signed the APK is listed in
`https://also-project-assistance.web.app/.well-known/assetlinks.json` (source: `../well-known/assetlinks.json`,
served by the rewrite in `../firebase.json`, because Firebase Hosting skips folders that start with a dot).

- The list starts empty, so builds from Android Studio show a thin address bar at the top. Everything else works.
- Each debug build prints its fingerprint at the end of the Build output (`ALSO signing fingerprint ...`) and writes
  it to `app/build/also-signing-fingerprint.txt`. That key belongs to one computer (`~/.android/debug.keystore`).
- For Google Play: with Play App Signing, Google holds the real key; Play Console shows its SHA-256 under
  *Test and release > App integrity*. That value goes in the list (and the upload key's, if wanted).
- To add a fingerprint: add the `AA:BB:...` string to `sha256_cert_fingerprints` in `../well-known/assetlinks.json`
  and merge. Chrome re-checks on the next app start (may take a few minutes to a day to drop its old answer).

Signing keys never go in this repository (`.gitignore` blocks `*.jks`, `*.keystore`, `*.p12`, `*.pem`).

## How the web app knows it runs in this app

The app opens ALSO with `?source=android` (and Chrome sends the referrer `android-app://com.alsoengineers.projectassistant/`).
`assets/js/also-pwa.js` remembers that for this app window only (`sessionStorage` key `also.androidApp`), and then:

- Google sign-in (`index.html`) uses the same-window redirect, as in the installed web app.
- Google Drive connect (`assets/js/also-drive.js`) goes through `drive-return.html` and Firebase's `/__/auth/handler`,
  which is already allowed on ALSO's Google client (PR #70), so no Google Cloud setup is needed.
- The "Install app" button stays hidden.

Ordinary Chrome tabs are never marked and keep the pop-up sign-in.

## Checks

- `node tests/android-app.test.mjs`: app and web side point at each other, Hosting rules, no keys, the app window flag.
- `.github/workflows/android-build.yml`: builds the debug APK on every pull request that touches `android/`.
