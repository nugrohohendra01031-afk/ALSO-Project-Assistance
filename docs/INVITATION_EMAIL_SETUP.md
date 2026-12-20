# Project invitation email setup

The project invitation email is sent by the Firebase callable function in `functions/index.js`.
The browser never receives the Resend API key.

## Required one-time setup

1. In Firebase Console, open project `also-project-assistance` and confirm the project is on the **Blaze** plan. Cloud Functions deployment requires a billing-enabled project. This may incur Google Cloud charges; review the current Firebase pricing before enabling it.
2. Create a Resend account and add `alsoengineering.com` as a sending domain.
3. In Resend, copy the exact DNS records it provides for domain verification and email authentication. Add those records at the DNS provider authoritative for `alsoengineering.com`. Do not guess or substitute these values. Wait until Resend reports the domain as verified.
4. In Firebase Console > Build > Functions > Secrets (or using the Firebase CLI), create the secret `RESEND_API_KEY` with the API key from Resend. CLI alternative:
   ```sh
   firebase functions:secrets:set RESEND_API_KEY --project also-project-assistance
   ```
5. Set the sender address to an address allowed by the verified Resend domain. The default is `ALSO Engineering Platform <invitations@alsoengineering.com>`. Override it with the Firebase parameter `ALSO_MAIL_FROM` if the verified sender address differs.
6. Ensure the GitHub Actions service account used by `FIREBASE_SERVICE_ACCOUNT` has permission to deploy Cloud Functions and access Secret Manager, in addition to the existing Firestore/Hosting permissions.

## Deployment

Merge the reviewed pull request into `main`. The existing GitHub Actions workflow deploys the invitation function on pushes to `main`, then publishes the website. The function uses region `asia-southeast2`.

## Invitation behaviour

- A registered recipient receives an Indonesian project collaboration email and is directed to the ALSO project inbox to accept or decline.
- A recipient without an ALSO profile receives a registration invitation. They must register and verify the same email address; the pending invitation then appears in their ALSO invitation inbox.
- The invitation document is retained in Firestore. Delivery status is recorded as `pending`, `sent`, or `failed`.
- If the email provider rejects a send, the callable returns an error to the inviter and records the failure for diagnosis. The invitation remains available in the app.

## Operational verification

Before enabling invitations for general use, send test invitations to:
1. An existing, verified ALSO account.
2. An email address that has no ALSO account.

Check both inboxes (including spam), confirm the Indonesian copy and sender identity, then sign in/register and verify the invitation appears in the recipient's ALSO inbox. A successful Firestore write alone is not proof of email delivery.
