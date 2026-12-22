# Database rules tests

Run against the Firebase emulators (needs Java and Node):

```
npm i --no-save firebase-tools@13 firebase@10 @firebase/rules-unit-testing@3 jsdom@24
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore --project demo-also "node tests/firestore-rules.test.mjs"
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore --project demo-also "node tests/chat-rules.test.mjs"
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore,auth --project demo-also "node tests/chat-two-accounts.test.mjs"
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore,auth --project demo-also "node tests/presence-two-accounts.test.mjs"
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore,auth --project demo-also "node tests/invite-two-accounts.test.mjs"
npx firebase emulators:exec --config tests/firebase.emulators.json --only firestore,auth --project demo-also "node tests/workspace-chat-page.test.mjs"
```

- `firestore-rules.test.mjs`: contacts, projects, roles, invitations, online status (71 checks).
- `chat-rules.test.mjs`: project chat, who can read, post and delete (34 checks).
- `chat-two-accounts.test.mjs`: the app's own chat code (`assets/js/also-data.js`) with three real
  accounts (Owner, Member, Viewer): live delivery, Viewer can't post, delete, older messages,
  removed member cut off (14 checks). It writes helper copies to `tests/.e2e-tmp/`.
- `presence-two-accounts.test.mjs`: online status with two real accounts: online live, offline when the tab is hidden, "Last seen" labels, nobody sets another person's status (9 checks).
- `invite-two-accounts.test.mjs`: a project invitation by email reaches the second account, shows inviter and role, and after Accept the project appears as shared with them (7 checks).
- `workspace-chat-page.test.mjs`: the real workspace page in jsdom with the data code: chat opens on the newest 30
  messages, unopened channels count unread messages without reading the whole channel, "Show older" reads only the
  next 30 with no gaps, the page has only the Chat, Documents and Overview menus, and each step stays within its read budget (25 checks).
  `counting-firestore.mjs` counts reads the way Firestore bills them.

## ALSO Project Assistant visual theme

Run the static theme contract regression check with:

```sh
node tests/app-theme.test.mjs
```

- `app-theme.test.mjs`: confirms all three app entry pages load the shared theme CSS/controller, the canonical light and dark palette tokens are present, and the theme preference is persisted with an accessible switch.
