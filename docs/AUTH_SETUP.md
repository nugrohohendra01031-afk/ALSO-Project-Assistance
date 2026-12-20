# Sign-in setup: email, Google and Microsoft (Supabase Auth)

The page code starts each sign-in, but the settings below live in three dashboards and
must agree with each other. Replace `YOUR-SITE` with the address the app is served from:
`https://YOUR-SITE.netlify.app` (Netlify), `https://YOUR-SITE.vercel.app` (Vercel),
`https://YOUR-SITE.pages.dev` (Cloudflare Pages) or your own domain. Use one main address; list the others as extra redirect URLs.

- Supabase project: `cvddqabxukdrstmddpte`
- Supabase callback URL (Google and Microsoft must both know this one, exactly):
  `https://cvddqabxukdrstmddpte.supabase.co/auth/v1/callback`

## 1. Supabase dashboard (supabase.com/dashboard > project cvddqabxukdrstmddpte)

1. **Authentication > URL Configuration**
   - **Site URL**: your main address, e.g. `https://YOUR-SITE.netlify.app`
     (if it is still `http://localhost:3000`, every sign-in ends on a page that does not load)
   - **Redirect URLs**, add one line per address the app runs on:
     - `https://YOUR-SITE.netlify.app/**`
     - `https://YOUR-SITE.pages.dev/**` (only if you also use Cloudflare Pages)
     - `https://*-nugrohohendra01031-6970.vercel.app/**` (Vercel preview links, one per branch)
     - `http://localhost:8000/**` (local testing with `python -m http.server 8000`)
2. **Authentication > Sign In / Providers > Email**: Enable. Keep **Confirm email** on for
   production. For a first test you can turn it off so sign-up logs in straight away.
3. **Authentication > Emails > SMTP Settings**: Supabase's built-in mail only sends to the
   project's own team members and only a few per hour. For real users, turn on
   **custom SMTP** (Resend, Brevo, Gmail SMTP, etc.). Without it, other people never get the
   confirmation or reset email.

## 2. Google (console.cloud.google.com)

1. Select or create a project for ALSO.
2. **Google Auth Platform > Branding** (older UI: APIs & Services > OAuth consent screen):
   app name, support email, developer email. Save.
3. **Audience**: User type **External**. While the status is **Testing**, only accounts under
   **Test users** can sign in. Add every account you test with, or press **Publish app**.
4. **Clients > Create client** (older UI: Credentials > Create credentials > OAuth client ID):
   - Application type: **Web application**
   - Authorized JavaScript origins: `https://YOUR-SITE.netlify.app` (and any other address)
   - Authorized redirect URIs: `https://cvddqabxukdrstmddpte.supabase.co/auth/v1/callback`
5. Copy the **Client ID** and **Client secret**.
6. Supabase > **Authentication > Sign In / Providers > Google**: Enable, paste both, Save.

## 3. Microsoft (portal.azure.com > Microsoft Entra ID)

1. **App registrations > New registration**
   - Name: `ALSO Project Assistant`
   - Supported account types: **Accounts in any organizational directory and personal
     Microsoft accounts**
   - Redirect URI: platform **Web**, `https://cvddqabxukdrstmddpte.supabase.co/auth/v1/callback`
2. **Overview**: copy the **Application (client) ID**.
3. **Certificates & secrets > New client secret**: copy the secret **Value** (not the Secret ID).
   Note its expiry date; sign-in stops working when it expires.
4. **API permissions**: make sure Microsoft Graph delegated `email`, `openid`, `profile` are
   listed (add them if not).
5. Supabase > **Authentication > Sign In / Providers > Azure**: Enable, paste the client ID and
   the secret Value. Leave **Azure Tenant URL** empty so both personal and work accounts work.

## 4. How to test

Open the site from its web address (not the file from disk), then try, in order: Sign up with
email, the confirmation email, Sign in, Forgot password, Google, Microsoft.
When something fails, the login card shows the reason in red. What the common ones mean:

| Message or symptom | Fix |
|---|---|
| `Unsupported provider: provider is not enabled` | Enable that provider (1.2, 2.6 or 3.5) |
| Google page `Error 400: redirect_uri_mismatch` | 2.4, redirect URI |
| Microsoft page `AADSTS50011` (redirect URI mismatch) | 3.1, redirect URI |
| Microsoft page `AADSTS700016` / `AADSTS50020` | 3.1, supported account types |
| Google page `Access blocked` / `403: access_denied` | 2.3, add a test user or publish |
| After signing in you land on `localhost:3000` or another site | 1.1, Site URL and Redirect URLs |
| `Unable to exchange external code` | Client secret wrong or expired: paste it again in Supabase |
| `Error getting user email from external provider` | 3.4, email permission (Microsoft) |
| Sign-up says created, but no email arrives | 1.3, custom SMTP |
| `Email link is invalid or has expired` | Request a new link; open it in the same browser |
| `Database error saving new user` | A trigger on `auth.users` failed; check Supabase > Logs > Auth |
