# Google sign-in setup (Supabase Auth)

The code only starts the sign-in. Google sign-in works only when the three settings
below agree. Replace `YOUR-SITE.netlify.app` with the real Netlify address
(Netlify > Site configuration > Domain management).

Supabase project: `cvddqabxukdrstmddpte`
Supabase callback URL (the one Google must know): `https://cvddqabxukdrstmddpte.supabase.co/auth/v1/callback`

## 1. Google Cloud Console (console.cloud.google.com)

1. Select or create a project for ALSO.
2. **Google Auth Platform > Branding** (older UI: APIs & Services > OAuth consent screen):
   app name, user support email, developer contact email. Save.
3. **Audience**: User type **External**.
   While the publishing status is **Testing**, only the Google accounts listed under
   **Test users** can sign in. Add every account you test with, or press **Publish app**.
4. **Clients > Create client** (older UI: Credentials > Create credentials > OAuth client ID):
   - Application type: **Web application**
   - Authorized JavaScript origins: `https://YOUR-SITE.netlify.app`
   - Authorized redirect URIs: `https://cvddqabxukdrstmddpte.supabase.co/auth/v1/callback`
     (exactly this, not the Netlify address)
5. Copy the **Client ID** and **Client secret**.

## 2. Supabase dashboard (supabase.com/dashboard, project cvddqabxukdrstmddpte)

1. **Authentication > Sign In / Providers > Google**: turn on **Enable Sign in with Google**,
   paste the Client ID and Client secret from step 1.5, Save.
2. **Authentication > URL Configuration**:
   - **Site URL**: `https://YOUR-SITE.netlify.app`
     (if this is still `http://localhost:3000`, Google sign-in ends on a page that does not load)
   - **Redirect URLs**, add:
     - `https://YOUR-SITE.netlify.app/**`
     - `http://localhost:8000/**` (only for local testing with `python -m http.server 8000`)

## 3. How to test

Open `https://YOUR-SITE.netlify.app` (not the file from disk, and not an old GitHub Pages
copy), press **Continue with Google**, pick the account, accept. You should come back to the
site and see the notice screen with your Google name.

If it fails, the login card now shows the reason in red. What the common ones mean:

| Message or symptom | Fix |
|---|---|
| `Unsupported provider: provider is not enabled` | Supabase step 2.1 |
| Google page: `Error 400: redirect_uri_mismatch` | Google step 1.4, redirect URI |
| Google page: `Access blocked` / `403: access_denied` | Google step 1.3, add a test user or publish |
| After Google you land on `localhost:3000` or another site | Supabase step 2.2, Site URL and Redirect URLs |
| `Unable to exchange external code` | Client secret wrong or reset: paste it again in Supabase step 2.1 |
| `Database error saving new user` | A trigger on `auth.users` failed; check Supabase > Logs > Auth |
