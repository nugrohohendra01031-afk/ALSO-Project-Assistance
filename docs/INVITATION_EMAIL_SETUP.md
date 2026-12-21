# Project invitation email setup

Project invitation records and access control remain in Firebase Authentication and Cloud Firestore. The invitation email endpoint runs as a Supabase Edge Function so Firebase Cloud Functions / Cloud Build are not required.

## One-time email setup

1. Verify `alsoengineering.com` as a sending domain in Resend and publish the exact DNS records Resend provides.
2. In Supabase Dashboard, open project `ALSO-Engineering-Development` → Edge Functions → Secrets.
3. Add `RESEND_API_KEY` with the Resend API key.
4. Optionally add `ALSO_MAIL_FROM` if the sender differs from `ALSO Engineering Platform <invitations@alsoengineering.com>`.
5. Optionally add `ALSO_APP_BASE_URL` if the production app URL changes. Default: `https://also-project-assistance.web.app`.

The Resend API key is server-side only and must never be placed in browser code or GitHub source.

## Invitation behaviour

- A verified Firebase user who is a project Owner or Admin can invite an email address.
- The function verifies the Firebase ID token and uses that same token for Firestore REST requests, so the existing Firestore security rules continue to enforce project membership and invitation writes.
- Registered recipients receive an email directing them to the project invitation inbox.
- Unregistered recipients receive a registration invitation; after registering and verifying the same email address, the pending invitation appears in their invitation inbox.
- Delivery state is written to the invitation document as `pending`, `sent`, or `failed`.

## Deployment

- Firebase Hosting and Firestore rules/indexes continue to deploy through GitHub Actions.
- The invitation endpoint deploys to Supabase Edge Functions.
- Firebase Cloud Functions are not used by the application.

## Verification

Test one existing verified ALSO account and one email address with no ALSO account. Check inbox and spam, verify the sender and Indonesian email copy, and confirm that both recipients can accept or decline the invitation in ALSO.

## Contact invitations

- Contacts page, email that already has an ALSO account: the contact request is created inside the app. No email is sent.
- Email with no ALSO account: the app calls the same Edge Function with `{"type":"contact","email":...}`. The function writes `appInvites/{email}` with the inviter's token (Firestore rules check `invitedBy`), then sends the contact email. When that person signs up with the address and confirms it, the app creates the pending contact request from the inviter.

## Updating the Edge Function after a change

The Edge Function is not published by GitHub Actions. After `supabase/functions/send-project-invitation/index.ts` changes:

1. Supabase Dashboard → project `ALSO-Engineering-Development` → **Edge Functions** → **send-project-invitation**.
2. Open the **Code** tab, select all the code, delete it, and paste the whole file from GitHub (`supabase/functions/send-project-invitation/index.ts`, **Raw** view).
3. Press **Deploy**.

(With the Supabase CLI: `supabase functions deploy send-project-invitation --no-verify-jwt`.)
