# Sign-in setup: email, Google and Microsoft (Firebase Authentication)

The login page uses Firebase Authentication in the Firebase project
`also-project-assistance`. The code is done; these switches live in the Firebase console.

Live site: `https://also-project-assistance.web.app` (Firebase Hosting, the only host).

## 1. Turn on Authentication (once)

1. Open https://console.firebase.google.com and pick **also-project-assistance**.
2. Left menu: **Build > Authentication**, then **Get started**.

## 2. Email and password

1. **Sign-in method** tab > **Email/Password** > turn on the first switch > **Save**.
   Firebase sends the confirmation and password-reset emails itself; no mail server needed.

## 3. Google

1. **Sign-in method** tab > **Add new provider** > **Google** > turn on **Enable**.
2. **Project support email**: pick your Gmail address > **Save**.

## 3b. Google sign-in return address (once)

The Google and Microsoft buttons open Google's (or Microsoft's) sign-in as a pop-up; only when a pop-up can't open
does the tab go there and come back (same-tab redirect). Both use
`https://also-project-assistance.web.app/__/auth/handler`, so nothing new is needed for the pop-up. Google must know that address:

1. https://console.cloud.google.com > pick project **also-project-assistance**.
2. **APIs & Services > Credentials** > under **OAuth 2.0 Client IDs** open
   **Web client (auto created by Google Service)**.
3. **Authorized redirect URIs > Add URI** > `https://also-project-assistance.web.app/__/auth/handler`
4. **Authorized JavaScript origins > Add URI** > `https://also-project-assistance.web.app`
5. **Save**. It can take a few minutes to apply.

Without it, Google shows `Error 400: redirect_uri_mismatch`.

## 4. Allowed addresses

Nothing to do: `also-project-assistance.web.app`, `also-project-assistance.firebaseapp.com` and
`localhost` are on **Settings > Authorized domains** by default. Add a domain there only if the
site later gets its own domain name.

## 5. Microsoft (later, needs a Microsoft Entra app)

1. https://portal.azure.com > **Microsoft Entra ID > App registrations > New registration**
   - Name: `ALSO Project Assistant`
   - Supported account types: **Accounts in any organizational directory and personal
     Microsoft accounts**
   - Redirect URI: platform **Web**, `https://also-project-assistance.web.app/__/auth/handler`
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
