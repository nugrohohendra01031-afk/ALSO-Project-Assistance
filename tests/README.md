# Database rules test

`firestore-rules.test.mjs` checks `firestore.rules` against the Firestore emulator
(contacts, projects, roles, invitations: 51 checks).

```
npm i --no-save firebase-tools@13 firebase@10 @firebase/rules-unit-testing@3
npx firebase emulators:exec --only firestore --project demo-also "node tests/firestore-rules.test.mjs"
```
