# Sign-in setup: email, Google and Microsoft (Firebase Authentication)

The login page uses Firebase Authentication in the Firebase project
`also-project-assistance`. The code is done; these switches live in the Firebase console.

Live site: `https://also-project-assistance.vercel.app` (Vercel updates it after every
change on `main`). The `also-project-assistance.web.app` copy is old and is not linked to GitHub.

## 1. Turn on Authentication (once)

1. Open https://console.firebase.google.com and pick **also-project-assistance**.
2. Left menu: **Build > Authentication**, then **Get started**.

## 2. Email and password

1. **Sign-in method** tab > **Email/Password** > turn on the first switch > **Save**.
   Firebase sends the confirmation and password-reset emails itself; no mail server needed.

## 3. Google

1. **Sign-in method** tab > **Add new provider** > **Google** > turn on **Enable**.
2. **Project support email**: pick your Gmail address > **Save**.

## 4. Allow the site's address

1. **Settings** tab > **Authorized domains** > **Add domain**.
2. Type `also-project-assistance.vercel.app` > **Add**.
   (`localhost`, `also-project-assistance.web.app` and `also-project-assistance.firebaseapp.com`
   are already in the list.)
3. Optional, to test a Vercel preview before merging, add that preview's address too, e.g.
   `also-project-assistance-git-fix-04ced0-nugrohohendra01031-6970.vercel.app`.

## 5. Microsoft (later, needs a Microsoft Entra app)

1. https://portal.azure.com > **Microsoft Entra ID > App registrations > New registration**
   - Name: `ALSO Project Assistant`
   - Supported account types: **Accounts in any organizational directory and personal
     Microsoft accounts**
   - Redirect URI: platform **Web**, `https://also-project-assistance.firebaseapp.com/__/auth/handler`
2. **Overview**: copy the **Application (client) ID**.
3. **Certificates & secrets > New client secret**: copy the secret **Value** (not the Secret ID).
   Note its expiry date; Microsoft sign-in stops when it expires.
4. Firebase > **Sign-in method > Add new provider > Microsoft** > Enable, paste the client ID and
   the secret Value > **Save**.

## 6. What the login card says when something is missing

| Message on the card | Fix |
|---|---|
| "This sign-in method is not turned on in Firebase yet" | Step 2, 3 or 5 for that button |
| "This web address (...) is not on Firebase's Authorized domains list yet" | Step 4 |
| "Confirm your email first" | Open the confirmation email (check spam), then sign in again |
| "This email already uses another sign-in method" | Sign in with the button used the first time |
| Microsoft page `AADSTS50011` | Step 5.1, redirect URI |
| Microsoft page `AADSTS700016` / `AADSTS50020` | Step 5.1, supported account types |
