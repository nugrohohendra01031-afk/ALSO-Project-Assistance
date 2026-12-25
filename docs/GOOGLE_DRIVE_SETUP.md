# One-time Google Cloud setup for Drive project folders

For: the owner (Hendra). Time: about 10–15 minutes, on a computer (easier than the tablet). Cost: free; no billing, no Blaze plan.
Why: ADR-0002 (`docs/architecture/ADR-0002-GOOGLE-DRIVE-PROJECT-FOLDERS.md`). The app needs permission from Google to create the project folder in your Drive, share it, and open Google's file picker.

This changes the app's Google sign-in settings (OAuth). Doing these steps is your approval for that change (roadmap rule 5). Sign-in keeps working the same way: nothing here touches the sign-in redirect settings Firebase uses.

At the end you send me **two values**: the OAuth **Client ID** (step 4) and the **Picker API key** (step 5). Both end up in the app's public code, which is normal for these two; their restrictions protect them.

---

## Step 1: open the right project

1. Open https://console.cloud.google.com on a computer.
2. Sign in with the Google account that owns the Firebase project (your main Gmail).
3. At the top left, next to "Google Cloud", click the project name box.
4. Pick **also-project-assistance**. (Project number 553775068834.)

## Step 2: turn on the Google Drive API

1. Open https://console.cloud.google.com/apis/library/drive.googleapis.com?project=also-project-assistance
2. Click the blue **Enable** button. (If it says **Manage**, it is already on; go to step 3.)

## Step 3: turn on the Google Picker API

1. Open https://console.cloud.google.com/apis/library/picker.googleapis.com?project=also-project-assistance
2. Click **Enable**. (If it says **Manage**, it is already on.)

## Step 4: the permission screen and the Client ID

Open https://console.cloud.google.com/auth/overview?project=also-project-assistance (Google Auth Platform). It already exists, because Google sign-in already works.

**4a. Branding** (left menu)

| Field | Value |
|---|---|
| App name | `ALSO Project Assistant` |
| User support email | your main Gmail (pick from the list) |
| App logo | leave empty for now (a logo makes Google check the brand first) |
| Application home page | `https://also-project-assistance.web.app` |
| Authorized domains | keep what is there; if `also-project-assistance.web.app` is missing, click **Add domain** and type it |
| Developer contact email | your main Gmail |

Click **Save** at the bottom.

**4b. Audience** (left menu)

- User type should say **External**. Leave it.
- Publishing status stays **Testing** for the soft launch (publishing needs a privacy policy page first, ADR-0002 §11). Under **Test users**, add every account that will connect Drive in ALSO (done 2026-12-24: the owner and the teammate).

**4c. Data Access** (left menu)

1. Click **Add or remove scopes**.
2. Add both scopes: `.../auth/drive.file` for explicitly selected/project files, and `.../auth/drive.metadata.readonly` for metadata-only browsing of the signed-in user's own Drive.
3. Click **Update**, then **Save** at the bottom of the page.

IMPORTANT: `drive.metadata.readonly` is a restricted Google OAuth scope. Do not publish ALSO to general users until Google's restricted-scope verification and any required security assessment are complete. This scope does not permit reading or downloading file contents.

**4d. Clients** (left menu)

1. Click **Web client (auto created by Google Service)**.
2. Under **Authorized JavaScript origins**, make sure both of these are listed. Add any that is missing with **+ Add URI**:
   - `https://also-project-assistance.web.app`
   - `https://also-project-assistance.firebaseapp.com`
3. Under **Authorized redirect URIs**, keep the Firebase entries. Nothing to add: the installed app on a phone or tablet returns from Google through Firebase's own `/__/auth/handler` (since 2026-12-24; `drive-return.html` is not needed as a redirect URI). Remove nothing.
4. Click **Save**.
5. At the top right of that page, copy the **Client ID** (ends with `.apps.googleusercontent.com`). Send it to me.

## Step 5: a key for the file picker

1. Open https://console.cloud.google.com/apis/credentials?project=also-project-assistance
2. Click **+ Create credentials** → **API key**. A key appears; click **Edit API key** (or close the box and click the new key's name).
3. **Name:** `ALSO Picker key`
4. **Application restrictions:** choose **Websites**, then **Add** each of these:
   - `https://also-project-assistance.web.app/*`
   - `https://also-project-assistance.firebaseapp.com/*`
5. **API restrictions:** choose **Restrict key**, open the list, tick **Google Picker API** only, click **OK**.
6. Click **Save**.
7. Click **Show key**, copy it, send it to me.

Do not change the existing key named like "Browser key (auto created by Firebase)": the app's sign-in uses it.

---

## When you are done

Send me the Client ID and the Picker key, and say go. I then build Phase 1 (Connect Drive and the project folder) as one PR. Nothing goes live until you say Merge.

If a screen looks different from these steps, send me a screenshot of it and I'll tell you the next click.
