# Notifications when ALSO is closed: one-time setup

ALSO Project Assistant shows a notification on your phone, tablet or computer when someone messages you, @mentions you, changes a document or asks for file access, **even when the app is closed**. Everything stays on Google and on the free plans:

- **Firebase Cloud Messaging** (free) carries the notification to the device.
- **Google Apps Script** (free, under your own Google account) is the small sender. Firebase's own server option needs the paid Blaze plan; Apps Script does not.
- No other company or service is involved.

How it works: when you post, your app writes the notification into each person's bell (as before) and then tells the sender which items it wrote, with your sign-in token. The sender checks the token with Google's public keys, reads each item from the database, and sends it only if you really wrote it in the last few minutes. So nobody can send fake notifications through it.

Until step 5 is done, the app works exactly as before (pop-ups only while ALSO is open).

Do the steps in this order. Each tap is on its own line. Allow about 20 minutes.

---

## Step 1. Get the web push key (Firebase console)

1. Open https://console.firebase.google.com and sign in with the Google account that owns the project.
2. Tap the project **also-project-assistance**.
3. Tap the **gear icon** next to "Project Overview" (top left), then **Project settings**.
4. Tap the **Cloud Messaging** tab.
5. Check the line **Firebase Cloud Messaging API (V1)**. It should say **Enabled**. If it says Disabled: tap the three dots on that line, tap **Manage API in Google Cloud Console**, tap **Enable**, then come back to this page.
6. Scroll down to **Web configuration**, then **Web Push certificates**.
7. Tap **Generate key pair**. A long text appears under "Key pair".
8. Keep this page open. You paste that text in step 5. (This key is public by design: it only identifies ALSO to the browser.)

## Step 2. Create the sender's Google service account and its key (Google Cloud console)

The sender needs its own Google account to read the notification items and send them. It gets only two permissions: send notifications, and read the database.

1. Open https://console.cloud.google.com and sign in with the same Google account.
2. At the top, tap the project picker and choose **also-project-assistance**.
3. Tap the menu **☰** (top left), then **IAM & Admin**, then **Service Accounts**.
4. Tap **+ Create service account**.
5. Service account name: `also-push-sender`. Tap **Create and continue**.
6. Tap **Select a role**, type `Firebase Cloud Messaging API Admin`, and tap it.
7. Tap **+ Add another role**, type `Cloud Datastore Viewer`, and tap it.
8. Tap **Continue**, then **Done**.
9. In the list, tap the new account **also-push-sender@also-project-assistance.iam.gserviceaccount.com**.
10. Tap the **Keys** tab.
11. Tap **Add key**, then **Create new key**, choose **JSON**, tap **Create**.
12. A file downloads (its name starts with `also-project-assistance-`). This file is a password for the sender: keep it only on your own computer, never send it to anyone (Claude and ChatGPT included), and never put it in the repository. You paste its contents in step 3.

If Google says "Service account key creation is disabled", tell Claude the exact message; there is another way.

## Step 3. Create the sender in Google Apps Script

1. Open https://script.google.com with the same Google account.
2. Tap **New project**.
3. Tap the title **Untitled project** (top left), type `ALSO push sender`, tap **Rename**.
4. In the repository, open `apps-script/push-sender/Code.gs` and tap **Raw** (or the copy button) to copy all of it:
   https://github.com/nugrohohendra01031-afk/ALSO-Project-Assistance/blob/main/apps-script/push-sender/Code.gs
5. Back in Apps Script, in the file **Code.gs**, select everything and delete it, then paste. Tap the **Save** icon.
6. Tap **Project Settings** (gear icon on the left).
7. Tick **Show "appsscript.json" manifest file in editor**.
8. Tap **Editor** (the `< >` icon on the left), then the file **appsscript.json**. Select everything, delete it, and paste the contents of `apps-script/push-sender/appsscript.json` from the repository:
   https://github.com/nugrohohendra01031-afk/ALSO-Project-Assistance/blob/main/apps-script/push-sender/appsscript.json
   Tap **Save**.
9. Tap **Project Settings** again and scroll down to **Script Properties**. Tap **Add script property**.
10. Property: `SERVICE_ACCOUNT_KEY`
11. Value: open the file you downloaded in step 2 with Notepad (right-click, Open with, Notepad), press Ctrl+A, Ctrl+C, and paste it into the Value box.
12. Tap **Save script properties**. You can now delete the downloaded file, or keep it somewhere private.

## Step 4. Check it and put it online

1. Tap **Editor**. In the bar above the code, open the function list (it shows `doGet` or `myFunction`) and choose **checkSetup**.
2. Tap **Run**.
3. Google asks for permission the first time: tap **Review permissions**, choose your account, tap **Advanced**, tap **Go to ALSO push sender (unsafe)**, then **Allow**. ("Unsafe" only means Google has not reviewed your own script. It asks only to "connect to an external service", which is how it talks to Firebase.)
4. At the bottom, the log should say **Google accepted the key. Setup looks right.** If it says something else, send Claude the log text (not the key).
5. Tap **Deploy** (top right), then **New deployment**.
6. Tap the gear next to "Select type" and choose **Web app**.
7. Description: `ALSO push sender`.
8. Execute as: **Me**.
9. Who has access: **Anyone**. (The sender checks every request's sign-in itself, so this is safe.)
10. Tap **Deploy**. If asked for permission again, allow it the same way as in point 3.
11. Copy the **Web app URL**. It starts with `https://script.google.com/macros/s/` and ends with `/exec`.
12. Open that URL in your browser. It should say **ALSO push sender is running.**

## Step 5. Paste the two values into the app

1. Open https://github.com/nugrohohendra01031-afk/ALSO-Project-Assistance/blob/main/assets/js/also-push-config.js
2. Tap the **pencil** (Edit).
3. Between the quotes after `vapidKey:` paste the key from step 1 (point 7).
4. Between the quotes after `senderUrl:` paste the Web app URL from step 4 (point 11).
5. Tap **Commit changes**, then **Commit changes** again. The live app updates in about 2 minutes.

## Step 6. Turn it on and test

1. On your tablet, open the installed ALSO app (or the site in Chrome).
2. Tap the **bell**. Tap **Turn on notifications**, then **Allow** in the browser's question.
3. The bell now says "Notifications are on for this device". Tap **Send a test**. A notification should appear within a few seconds.
4. Close the app. Ask Elfaza to write you a chat message or @mention you. The notification arrives on your tablet; tapping it opens that project's chat or the marked-up document.

Each device (tablet, phone, laptop browser) is turned on once, from its own bell. Signing out turns it off for that device.

---

## Later: when the sender's code changes

1. Copy the new `Code.gs` from the repository into the Apps Script editor as in step 3, points 4 and 5, and tap **Save**.
2. Tap **Deploy**, then **Manage deployments**.
3. Tap the **pencil** on the existing deployment, set **Version** to **New version**, and tap **Deploy**.

The Web app URL stays the same, so the app needs no change.

## Limits and good to know

- Free Apps Script allows about 20,000 outside requests a day. One notification uses a few, so a team of dozens is far inside it. Each person can trigger at most 30 sends a minute.
- A notification can arrive a few seconds late (Apps Script starts up on each call).
- Works in Chrome and Edge on Android and Windows (installed app or tab), and in Firefox. iPhone and iPad: only after "Add to Home Screen" (iOS 16.4 or newer). Phones without Google services (for example newer Huawei phones) may not get notifications when ALSO is closed; they still see the bell.
- If "Turn on notifications" says it could not turn them on: in Google Cloud, open **APIs & Services > Credentials**, tap the **Browser key (auto created by Firebase)**. If it has **API restrictions**, make sure **Firebase Installations API** and **FCM Registration API** are in the list.
- To stop all closed-app notifications at once: in Apps Script tap **Deploy > Manage deployments > Archive**. The app keeps working with the bell only.

## Where things are

| What | Where |
|---|---|
| Sender code | `apps-script/push-sender/Code.gs`, `apps-script/push-sender/appsscript.json` |
| App side | `assets/js/also-push.js`, settings `assets/js/also-push-config.js` |
| Showing the notification, opening the page | `sw.js` |
| Device records and their rules | `pushDevices/{uid}/devices/{deviceId}` in `firestore.rules` |
| Tests | `tests/push-sender.test.mjs`, `tests/push-client.test.mjs`, `tests/push-rules.test.mjs`, `tests/inbox.test.mjs` |
