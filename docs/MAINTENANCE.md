# Maintenance pause (temporary shutdown)

One switch closes ALSO Project Assistant to the public without deleting anything.

## While the pause is on
- Visitors to https://also-project-assistance.web.app see a maintenance notice (English / Bahasa Indonesia).
- "Team sign-in" on the notice opens the normal sign-in card. Only team accounts get into the app;
  any other account is signed out again and sees the notice.
- The database rules refuse every read and write from non-team accounts, so the pause really stops
  traffic, not just hides the app.
- Accounts, projects, members, invitations and chat messages are not touched.
- The website page https://alsoengineers.com/project-assistant says the app is under maintenance.

## The switch (two lines, kept equal by a test)
1. `assets/js/also-maintenance.js`: `export const MAINTENANCE = { on: true };`
2. `firestore.rules`: `function maintenanceOn() { return true; }`

`tests/maintenance-switch.test.mjs` fails if the two disagree.

## To reopen
Set both lines to `false`, restore `website/public/project-assistant.html` (two buttons and the
"AVAILABLE NOW" label; revert the maintenance change there), then merge to main. The Action publishes the page code and
the rules together.

## Team accounts
`maintenanceTeam()` in `firestore.rules` lists the SHA-256 of each team member's lower-case email
(the repository is public, so addresses are not written in plain text). The email must be confirmed.
To add someone: `printf '%s' 'name@example.com' | sha256sum` and add the hash to the list.
