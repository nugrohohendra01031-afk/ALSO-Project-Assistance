# Agent hand-off log

Shared record for every contributor (Claude, ChatGPT/Codex, people). **Read this before you start any work**, and add an entry in the same PR as every change you make. Newest entry first. Times are Jakarta (UTC+7).

## Entry format

```
### YYYY-MM-DD HH:MM — <agent> — <PR #, or "direct to main">
- Changed: what changed, in plain words (area: app / website / rules / docs / CI)
- Live: what is live after merge (or "nothing, docs only")
- Decided: any rule or decision from the owner (quote the owner where possible)
- Open: what is still open or comes next
```

---

## Current state (keep this section up to date)

- **App (ALSO Project Assistant):** paused for the soft launch since 2026-12-22 21:47. Only team accounts get in; data kept. Switch: `assets/js/also-maintenance.js` and `firestore.rules` (see `docs/MAINTENANCE.md`). Reopen only when the owner says so.
- **Website:** live at https://alsoengineers.com (Firebase Hosting site `alsoengineers`, source `website/`, workflow `website-hosting.yml`).
- **Colour standard:** `docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md`: 80% neutral, 15% ALSO blue `#176B9A`, up to 5% champagne gold `#C6A76A`. New colours go into the standard first.
- **Merging:** a merge to `main` deploys live (app and website). Merge only after the owner's explicit yes.
- **Hosting/backend:** Firebase only (Auth, Firestore, Hosting). Free Spark plan, so no Cloud Functions or Storage. No Supabase, Vercel or Netlify.
- **Preview links:** Firebase preview channels are full (about 50 on the app site, website previews included). Each expires 7 days after its last deploy, so space starts freeing up around 2026-12-27 evening. Until then PR preview jobs fail with "channel quota reached". This is not caused by the PR.

### Open PRs (as of 2026-12-23 08:25)

| PR | By | What it does | State |
|---|---|---|---|
| #43 | OpenAI | Lets two development accounts use the app during the pause (`firestore.rules`) | Merges cleanly; waits for the owner |
| #40 | OpenAI | App light theme and shared brand system | Conflicts with `main`; main already has a light/dark theme from later direct commits, so it looks out of date |
| #34 | Claude | Roadmap note for the alsoengineers.com release | Docs only; merges cleanly |
| #30 | OpenAI | Federated document storage plan + Cloud Functions/R2 code | Checks failing; Functions need the paid Blaze plan |
| #8 | OpenAI | Invitations via Resend + Cloud Functions | Conflicts; replaced by Firebase-only in-app invites |
| #7 | OpenAI | Sign-in wording | Conflicts with `main` |
| #1 | OpenAI | Supabase foundation | Conflicts; Supabase dropped. Do not merge |

---

## Log

### 2026-12-23 — OpenAI — PR pending
- Changed: added the product foundation for ALSO Document Collaboration: PDF-centred review, markup-anchored threads, structured @mentions, notification deep links, revision boundaries and staged delivery (docs).
- Live: nothing; documentation only. No application runtime, authentication, project chat, Firestore rules, hosting or maintenance settings changed.
- Decided: owner narrowed current development scope to Bluebeam-inspired document review with integrated chat; ignore scheduling and other project-management expansion for now. ALSO is a companion, focused on simplification, reliability, ease of use and time saving.
- Constraint: current document editor and register are browser-local; Firebase Spark and the maintenance pause prevent claiming shared document collaboration. PR #30 contains Cloud Functions/R2 code requiring Blaze and is not approved as a shortcut.
- Open: owner review of product foundation, then Stage A local prototype; separately decide shared storage/backend before Stage B/C.

### 2026-12-23 14:10 — OpenAI — PR #53
- Changed: mapped the project portfolio hero, category panels, active view control and category dropdown to the canonical light-theme tokens. Their page-level CSS had hard-coded dark surfaces, which bypassed the shared theme switch (app).
- Live: not yet; isolated branch and PR only. Production remains unchanged pending owner approval.
- Decided: preserve both themes; light mode must use white/cool-grey surfaces and readable dark text.
- Open: verify the portfolio screen in both themes and review remaining hard-coded dark component colours before merge.

### 2026-12-23 08:27 — Claude — PR #51
- Changed: the website footer heading stays "OUR SUPPORTING PARTNERS" on the Indonesian page too; its entry was removed from the Indonesian dictionary in `website/public/site-i18n.js` (website).
- Live: yes, after merge.
- Decided: owner: "OUR SUPPORTING PARTNERS for both language". Do not translate this heading.
- Open: none.

### 2026-12-23 08:25 — Claude — PR #50
- Changed: added this hand-off log, a "Before you start" section and a commit message rule in `AGENTS.md`, and `CLAUDE.md` pointing to them (docs). `CLAUDE.md` added to the Hosting ignore list in `firebase.json` so it is not published on the app site.
- Live: nothing, docs only.
- Decided: owner: both agents "must write a clear commit that must always being read every both of you want to start something".
- Open: `docs/INVITATION_EMAIL_SETUP.md` still describes a Supabase Edge Function and is out of date.

### 2026-12-23 08:14–08:17 — OpenAI — PRs #47, #48, #49
- Changed: website button hover contrast in both themes and website dark theme aligned to the colour standard (`website/public/site-theme.css`, website); app dark theme set to the standard palette (`assets/css/also-app-theme.css`, app) with a palette test.
- Live: yes. Each PR was merged within a minute of being opened.
- Open: none recorded.

### 2026-12-23 08:08 — Claude — PR #46
- Changed: removed the full stop after info@alsoengineers.com on the website home page (website).
- Live: yes, deployed 08:08.
- Open: none.

### 2026-12-23 03:08–05:23 — OpenAI — direct to main
- Changed: added `docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md` and the brand rules in `AGENTS.md` (docs); light/dark theme switcher and light theme for the app; Project Assistant feature gallery on the website (app, website).
- Live: yes (pushed to `main`).
- Note: these went straight to `main` with no PR. From now on, use a PR and add an entry here.

### 2026-12-22 21:47 — Claude — PR #37
- Changed: temporary maintenance pause for the app (app, rules, website).
- Live: yes. App paused.
- Decided: owner: "Not deletion. Just temporary shut down."
- Open: reopen when the owner says "reopen".
