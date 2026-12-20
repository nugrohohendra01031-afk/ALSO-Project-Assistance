# Publishing to Firebase Hosting

Host: Firebase Hosting only. Live address: https://also-project-assistance.web.app

Every change merged into `main` is published by the GitHub Action
`.github/workflows/firebase-hosting.yml`. It needs one secret, set once:

1. Firebase console > gear icon > **Project settings** > **Service accounts** tab >
   **Generate new private key** > **Generate key**. A `.json` file downloads.
2. GitHub repo > **Settings** > **Secrets and variables** > **Actions** >
   **New repository secret**.
   - Name: `FIREBASE_SERVICE_ACCOUNT`
   - Secret: open the downloaded `.json` file in Notepad, copy everything, paste.
   - **Add secret**. Then delete the downloaded file; it is a password to the project.

If the first run fails with a permission error, give that service account the role
**Firebase Hosting Admin** in Google Cloud console > IAM.

Each pull request also gets a temporary test copy on Firebase (kept 7 days); its address is
posted on the pull request. Sign-in works only on the live address.

To publish again without a code change: GitHub > **Actions** > **Publish to Firebase Hosting** >
**Run workflow**.

## Shared database (Cloud Firestore)

Projects, contacts, members and invitations are stored in Cloud Firestore
(database `(default)`, location `asia-southeast2`). Who may read and change what is set in
`firestore.rules`; the index the app needs is in `firestore.indexes.json`. Both are kept in
this repository and published by the same GitHub Action:

- On a pull request the rules are only checked (`firebase deploy --only firestore --dry-run`).
- On `main` they are published to the real database, before the website.

Do not edit the rules in the Firebase console: the next merge replaces them with the file.
If the publish step fails with a permission error, give the deploy service account the roles
**Firebase Rules Admin** and **Cloud Datastore Index Admin** in Google Cloud console > IAM.

Rules test (needs Java and the Firebase CLI): see `tests/README.md`.
