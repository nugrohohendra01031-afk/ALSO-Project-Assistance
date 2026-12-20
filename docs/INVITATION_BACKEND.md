# Trusted project invitations

## Architecture

- Firebase Authentication remains the identity provider.
- Cloud Functions (2nd gen, region `asia-southeast2`) are the trusted boundary for issuing and accepting project invitations.
- Cloud Firestore remains the source of truth for projects, roles, membership and invitation state.
- Resend delivers invitation email. The browser never receives the Resend API key.
- Invitations remain bound to a normalised email address. Acceptance requires a signed-in Firebase user whose verified token email matches that address.

## Required one-time setup

1. Confirm the Firebase project is on the Blaze plan. Cloud Functions deployment requires billing.
2. Verify a sending domain in Resend and create an API key restricted to sending email.
3. Set the two Functions secrets:
   ```sh
   firebase functions:secrets:set RESEND_API_KEY
   firebase functions:secrets:set RESEND_FROM_EMAIL
   ```
   For `RESEND_FROM_EMAIL`, use a verified sender such as `ALSO Project Assistant <notifications@your-verified-domain>`.
4. Deploy Functions:
   ```sh
   firebase deploy --only functions --project also-project-assistance
   ```

## Callable operations

- `createProjectInvitation({ projectId, email, role })`: verifies the caller, checks Owner/Admin membership server-side, writes the invitation and sends the email. It reports separately whether the invitation record was created and whether email delivery succeeded.
- `acceptProjectInvitation({ projectId })`: verifies the caller's email and transactionally adds the caller with the role stored in the invitation, then removes the invitation.

## Operational notes

- A failed email delivery does not erase the invitation. Its document records `deliveryStatus: failed`; an owner/admin can retry by issuing the invitation again.
- Do not put Resend credentials in HTML, JavaScript, GitHub source, or Firestore documents.
- Keep project membership writes behind the callable acceptance operation. Firestore Admin SDK bypasses client security rules, so the function performs its own authorization checks.
- Email delivery is not live until the verified sender and secrets are configured and Functions are deployed.
