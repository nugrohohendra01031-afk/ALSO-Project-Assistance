# P0 — ALSO Engineers Professional Domain & Safe Website Release Roadmap

**Status:** ACTIVE — highest-priority release objective  
**Priority:** P0 — foundational; takes precedence over non-critical feature work  
**Owner:** Shared responsibility of every human and AI contributor working in this repository  
**Canonical public address:** https://alsoengineers.com  
**Production application baseline:** Firebase Hosting project `also-project-assistance`  
**Source of truth:** the default branch (`main`) and the verified production deployment

---

## 1. Mission

Deliver a professional, stable public website for **ALSO Engineers** at the permanent canonical address:

**https://alsoengineers.com**

The public website must coexist with the existing ALSO Project Assistant application without damaging, replacing, weakening, or interrupting any working production capability.

This is a delivery commitment, not permission to take shortcuts. A temporary preview URL, a successful build, a draft pull request, or a hosting-provider subdomain is **not** completion.

## 2. Non-negotiable operating principles

Every contributor — human or AI, including ChatGPT, Claude, and future agents — MUST follow these rules before changing this project.

1. **PRESERVE → INSPECT → MAP → MODIFY → VERIFY.** Never skip a stage.
2. **Production stability comes first.** Do not break a working page, authentication flow, database, security rule, user session, project record, or existing deep link to deliver a new page.
3. **Inspect before acting.** Read the current default branch, deployment configuration, relevant workflows, Firebase configuration, authentication setup, and current production behavior. Do not rely on old summaries or assumptions.
4. **Smallest valid change.** Prefer isolated, reversible changes. Do not refactor unrelated systems while delivering the public website.
5. **No unapproved production changes.** Never merge, promote, overwrite production, change DNS/nameservers, modify OAuth settings, or alter Firebase security/data configuration without an explicit approved release step.
6. **No fabricated readiness.** Report what was actually tested, what passed, what failed, and what remains unknown. A green build alone does not prove a safe release.
7. **No temporary URL as the final deliverable.** Preview URLs are internal QA tools only. The public deliverable is the canonical ALSO Engineers domain.
8. **No user hand-off of avoidable technical work.** Contributors should use authorised repository, hosting, domain, and deployment integrations where available. Do not ask the user to perform technical steps merely because the current agent has not investigated available access paths. If a required permission is genuinely unavailable, identify the exact blocker and the smallest necessary approval.
9. **Independent identity.** ALSO Engineers is its own brand and organisation. Hosting, cloud, source-control, and other vendors are infrastructure providers only; do not imply affiliation, endorsement, partnership, or ownership.
10. **Rollback must be possible.** Record the known-good production revision and deployment before release. Keep a clear recovery path.

## 3. Known baseline and current state

These are repository facts recorded when this roadmap was created. Re-check them before execution because the repository may change.

- Repository: `nugrohohendra01031-afk/ALSO-Project-Assistance`.
- Production branch baseline previously verified: `d1943b678893117fad11249437f2372e489780db`.
- Production hosting is configured for Firebase Hosting, project `also-project-assistance`; current established public application address: https://also-project-assistance.web.app.
- Existing application entry point: `index.html`.
- Existing authenticated workspace: `project-management.html` and its related application files.
- Authentication and application data rely on Firebase services. Preserve their current configuration and behavior.
- Corporate website work exists in draft PR #32, branch `feat/public-storefront`. It contains six public pages, the official logo asset, stylesheet, and proposed Firebase route rewrites.
- PR #32 is a draft and is not merged. Its preview is not production.
- The existing production application must remain available throughout the work.
- The official logo must be reused from the approved source asset. Do not redraw, approximate, recolor, distort, or replace it without explicit approval.
- The public domain spelling is exactly `alsoengineers.com`. Do not substitute `alsoengineering.com` or another variant.

If any item above conflicts with the live repository or provider state, the live verified state takes precedence. Update this roadmap with the evidence and date; do not silently rewrite history.

## 4. Target public information architecture

The intended canonical routes are:

| Route | Purpose | Release requirement |
|---|---|---|
| `/` | ALSO Engineers corporate homepage | Must load as the public homepage |
| `/about` | Company profile | Accurate, approved company information |
| `/services` | Engineering and construction services | Claims must match actual capabilities |
| `/portfolio` | Selected projects / experience | Publish only verified and approved references |
| `/contact` | Public enquiry channel | Use an approved, tested contact destination |
| `/project-assistant` | Product overview | Describe actual product status and available functions |
| `/login` | Existing Project Assistant sign-in | Must preserve current authentication behavior |

The corporate site and the application may share one domain, but the route design must keep the public website and authenticated application responsibilities explicit. Existing application paths and deep links must continue to work.

## 5. Execution phases and acceptance gates

### Phase 0 — Protect and record the production baseline (P0)

- [x] Confirm the current `main` commit SHA. — 2026-12-22: `987e77b64faff056076c5bd6a5f07caeec19f747` (three docs commits on top of `d1943b6`).
- [x] Confirm the active Firebase project, Hosting site/channel, and current production URL. — project `also-project-assistance`, site `also-project-assistance`, channel `live`, https://also-project-assistance.web.app.
- [x] Confirm the latest successful production deployment and its source commit. — Actions run 51034140302 (2026-12-22 10:29 UTC) from `987e77b`, release `sites/also-project-assistance/versions/3892f8a30bfe574c`.
- [x] Record current Firebase Hosting configuration, rewrites, headers, and ignored files. — `firebase.json` on `main`: public `.`, no rewrites, no redirects, no-cache on `/` and `*.html|json`, immutable `assets/**/*.js|css`; ignore list as in the file. Code files are version-stamped at deploy (`?v=<sha>`).
- [ ] Record current authentication providers, authorised domains, OAuth redirect URIs, and auth-domain selection logic. — partly: code uses email/password and Google (Microsoft documented as later, `docs/AUTH_SETUP.md`); `authDomain` = current host on `*.web.app`/`*.firebaseapp.com`, else `also-project-assistance.firebaseapp.com` (`assets/js/also-firebase.js`). Console settings not readable from the repo; the chosen website design changes none of them.
- [x] Identify critical application routes and data/security dependencies. — `/` and `/index.html` (sign-in), `/project-management.html`, `/project-workspace-prototype.html?project=…`, `assets/js/*`, `assets/css/*`; Firestore rules and indexes deployed by the same workflow. Guarded by `tests/app-routes.test.mjs`.
- [x] Confirm a practical rollback procedure and who can execute it. — see `docs/WEBSITE_DOMAIN_PLAN.md` > Rollback (revert merge on `main`, or Firebase release history; DNS back to the recorded Hostinger values).

**Gate:** No public-site release work may change production until the baseline and rollback path are documented.

### Phase 1 — Inspect and isolate the corporate website (P0)

- [x] Review every changed file in PR #32 against current `main`. — 2026-12-22. Found the `/` rewrite never applies (Firebase serves `index.html` first; confirmed on the Hosting emulator) and would otherwise move the app sign-in. Website moved to its own Hosting site; see `docs/WEBSITE_DOMAIN_PLAN.md`.
- [x] Confirm that the public pages do not overwrite or replace `index.html`, workspace pages, application JavaScript, Firebase configuration, Firestore rules, indexes, or data. — public pages live under `website/`; root `firebase.json` differs from `main` only by three ignore entries; no app file changed.
- [x] Inspect all relative asset paths, navigation links, mobile navigation behavior, forms, and page metadata. — fixed: home logo unsized, home mobile menu always open (inline `display:flex` overrode `hidden`), relative stylesheet links; menus now report `aria-expanded`; 404 page added. No forms exist.
- [x] Verify official logo usage on every public page. — `assets/branding/ALSO_logo.svg` moved byte-identical (sha256 `95a03ac0…26d5`); checked on every page by `tests/website-routes.test.mjs`.
- [ ] Identify and resolve all placeholder content, unverified claims, missing contact destinations, and unapproved portfolio references. — identified. Project Assistant page now lists only released features. Contact destination set 2026-12-22 (info@alsoengineers.com). OPEN for owner: portfolio items (none published), approval of About/Services wording.
- [x] Keep public-site changes isolated from application code unless a separately reviewed integration change is essential. — no application code changed.

**Gate:** Every proposed changed file has a documented purpose and has been reviewed for impact on the existing application.

### Phase 2 — Build and test without touching production (P0)

- [x] Deploy to an isolated preview/staging environment using the approved hosting architecture. — preview channel `website-pr-32` on the app's site (live untouched), via `.github/workflows/website-hosting.yml`, run 51036351244.
- [x] Test all public routes and navigation on desktop and mobile. — 39/39 route and link checks on the deployed preview and on the emulator; screenshots at tablet 1280×800 and 800×1280, phone 390×844, computer 1440×900 without errors or sideways overflow.
- [x] Test the official logo and all images/assets for successful loading. — no failed requests on any page at any size.
- [ ] Test responsive layout, keyboard access, readable contrast, and basic accessibility. — responsive layout checked; focus outlines and `aria-expanded` present. Contrast not measured yet.
- [ ] Test contact links/forms end-to-end; no dead or invented destinations. — 2026-12-22: owner chose info@alsoengineers.com; Contact and home pages link to it (mailto), checked by `tests/website-routes.test.mjs`. Delivery to that mailbox not tested (no test mail sent); the domain's MX points to Hostinger mail.
- [ ] Test `/login`, email/password sign-in, sign-up, password reset, Google sign-in, and Microsoft sign-in where configured. — `/login` redirect to the app verified on the preview. The app and its sign-in code are unchanged by this work; sign-in flows themselves were not re-run.
- [ ] Test authenticated return to the existing project workspace.
- [ ] Test existing deep links and direct navigation to application pages. — app routes checked on the emulator with this branch's `firebase.json` and read-only on the live app (`tests/app-routes.test.mjs`, 7/7).
- [x] Confirm no console errors, missing assets, broken routes, or unintended redirects. — none on the preview (CI screenshot run).
- [x] Run relevant repository tests and Firebase emulator/security regression tests. — `Firebase emulator regression tests` run 51036351074 passed on this branch.

**Gate:** All critical checks pass. Any failed or untested critical check blocks release and must be reported.

### Phase 3 — Domain and infrastructure readiness (P0)

- [x] Confirm the registrar/DNS authority for `alsoengineers.com` and inspect existing DNS records before proposing changes. — Hostinger (registrar and DNS), records recorded in `docs/WEBSITE_DOMAIN_PLAN.md` (2026-12-22). Account access is the owner's.
- [x] Confirm the approved production hosting target and its ability to serve both public routes and the existing application. — proposed: second Firebase Hosting site `alsoengineers` in the same project; app stays on its site. Awaiting owner approval with the release.
- [x] Prefer the established, stable production architecture unless a documented technical reason and explicit approval justify a migration. — same Firebase project and deploy method; no migration.
- [x] Do not introduce a new hosting vendor, platform dependency, paid service, or vendor affiliation by assumption. — none introduced.
- [x] Prepare the exact DNS record changes required by the selected host, including impact, TTL, verification method, and rollback values. — `docs/WEBSITE_DOMAIN_PLAN.md`; Firebase prints the final values when the domain is registered at release.
- [x] Preserve existing mail-related DNS records (MX, SPF, DKIM, DMARC and any verification records). Never replace a zone wholesale. — plan keeps MX, SPF and every `_domainkey` record; only `@` A, `www` and new TXT records change.
- [ ] Add the canonical domain and required subdomains to hosting configuration only after the target is verified.
- [ ] Update Firebase Authentication authorised domains and OAuth redirect configuration only when the final domain/hosting design requires it and after current settings are inspected.
- [ ] Verify HTTPS certificate issuance, apex domain behavior, and `www` redirect/canonicalization.

**Gate:** Domain ownership/control, hosting target, DNS plan, mail-record preservation, authentication compatibility, and rollback are all verified. No DNS change is made on guesswork.

### Phase 4 — Controlled production release (P0)

- [ ] Obtain explicit release approval before merging or promoting production.
- [ ] Deploy the exact reviewed commit; record its SHA and deployment ID.
- [ ] Verify the canonical domain over HTTPS.
- [ ] Run smoke tests on every route in the target information architecture.
- [ ] Verify login, sign-out, password reset, social sign-in, workspace access, and existing deep links.
- [ ] Confirm existing projects, memberships, and data remain intact.
- [ ] Monitor deployment and application errors after release.
- [ ] Keep the previous known-good production revision available for rollback.

**Gate:** Release is complete only after the canonical domain and critical application workflows are independently verified in production.

### Phase 5 — Handover and maintenance (P1)

- [ ] Record final domain, hosting, routing, deployment, and rollback architecture in repository documentation.
- [ ] Record any required provider settings without publishing secrets or tokens.
- [ ] Document who owns domain renewal, DNS, certificates, and production access.
- [ ] Add route and authentication smoke tests to the ongoing release process.
- [ ] Keep this roadmap current; close tasks only with evidence.

## 6. Definition of done

This P0 objective is complete only when **all** conditions below are true:

- [ ] `https://alsoengineers.com` loads the approved professional ALSO Engineers website with a valid HTTPS certificate.
- [ ] The official ALSO logo and approved brand identity are displayed correctly.
- [ ] All approved public routes work on desktop and mobile.
- [ ] Contact and portfolio content is real, approved, and functional.
- [ ] `/login` and the existing Project Assistant application work as before.
- [ ] Existing authentication, user access, project data, Firestore rules, and application deep links remain intact.
- [ ] No production regression remains open.
- [ ] The production commit, hosting target, DNS configuration, and rollback procedure are documented.
- [ ] The final canonical URL has been tested directly; no preview URL is presented as the finished product.

Until every condition is checked, status remains **IN PROGRESS**.

## 7. Required status reporting format

Every contributor must report work using this structure:

- **CURRENT:** verified live state and commit/deployment identifiers.
- **COMPLETED:** changes actually made and verified.
- **OPEN:** remaining tasks, failed tests, missing approvals, or access blockers.
- **RISK:** possible impact on production, authentication, data, DNS, email, or cost.
- **NEXT:** smallest safe next action.
- **ROLLBACK:** exact recovery point and method, or explicitly state if not yet established.

Never use “done”, “deployed”, “connected”, “fixed”, or “ready” unless the relevant result has been verified.

## 8. Contributor start-up instruction

Before modifying any file or provider setting, every contributor MUST:

1. Read this roadmap and the repository-level `AGENTS.md`.
2. Read the current `README.md` and relevant deployment/authentication documentation.
3. Inspect the current default branch and live production deployment rather than assuming this document is still current.
4. State the production baseline and intended scope of change.
5. Preserve existing behavior and use an isolated branch/preview for changes.
6. Update this roadmap when a phase advances, a risk is found, or an acceptance check changes.

**This roadmap is the shared priority contract for all contributors.** No agent or teammate may bypass it because of personal preference, tool limitations, or pressure to ship quickly.

## 9. Progress log

### 2026-12-23 — ChatGPT (ALSO Project Assistant shared theme implementation)

- **CURRENT:** Production `main` baseline remains `b9285c408e82b638e453e54000d121cbb54200dd`. Work is isolated on `feat/also-light-theme-brand-system`, current head `1d69b6e649f0add802bd9218b9af460ea9ecda1a`. Draft PR #40 is open.
- **COMPLETED:** Added shared semantic light/dark theme tokens in `assets/css/also-theme.css`; added an accessible persistent theme switch in `assets/js/also-theme.js`; connected both assets to `index.html`, `project-management.html`, and `project-workspace-prototype.html`. New browser preferences default to the canonical light theme; a saved explicit dark preference remains supported across pages. Added `tests/app-theme.test.mjs` and documented it in `tests/README.md`. Added this progress record. Source-level verification passed 30/30 checks for page wiring, canonical tokens, JavaScript syntax, CSS brace balance, persistence, and accessibility hooks.
- **OPEN:** The Node regression test has not yet been executed in a repository runtime. No GitHub Actions run or Firebase PR preview has been returned by the available run lookup. Rendered visual QA remains outstanding across desktop/tablet/mobile, login, portfolio and project-workspace states, including residual hard-coded colours and keyboard focus.
- **RISK:** Existing pages contain extensive inline and hard-coded styles, so source-level checks do not establish visual completeness or runtime behavior. No production deployment has been made; authentication, Firestore, routes, and Firebase configuration were not intentionally changed.
- **NEXT:** Obtain an executable CI/preview run and inspect the rendered pages in both themes before considering merge. Keep PR #40 unmerged until the visual and functional checks pass.
- **ROLLBACK:** Close PR #40 and discard branch `feat/also-light-theme-brand-system`; `main` and the live Firebase Hosting release remain untouched.

### 2026-12-22 — Claude (PR #32)

- **CURRENT:** `main` = `987e77b`; live app release `sites/also-project-assistance/versions/3892f8a30bfe574c`. alsoengineers.com registered at Hostinger, showing Hostinger's default A record, mail on Hostinger.
- **COMPLETED:** Phase 0 recorded; PR #32 reworked so the website is its own Firebase Hosting site (`website/`, `.github/workflows/website-hosting.yml`); app files untouched; preview channel deployed and checked (39/39 website checks, 7/7 app route checks, emulator regression suite green, no page errors at four screen sizes); DNS plan written (`docs/WEBSITE_DOMAIN_PLAN.md`).
- **OPEN:** ~~owner to provide the contact destination~~ (info@alsoengineers.com, 2026-12-22); decide on portfolio items (or publish without), approve page wording and the second-site architecture, give release approval (merge), then change DNS at Hostinger. Sign-in flows not re-run (app unchanged). Contrast not measured.
- **RISK:** merge creates the Firebase site and publishes alsoengineers.web.app; app untouched. DNS change affects only the website records; mail records kept.
- **NEXT:** owner answers; then merge, read the DNS records the workflow prints, change them at Hostinger, verify on https://alsoengineers.com.
- **ROLLBACK:** see `docs/WEBSITE_DOMAIN_PLAN.md` > Rollback.


## 2026-12-23 — Services page expandable-card improvement

- **CURRENT:** The four service cards on `/services` now include native expandable details using the accessible HTML `details/summary` interaction.
- **CURRENT:** Expanded content lists only the scope already described by the published service summaries; no new certifications, guarantees, or unsupported capabilities have been added.
- **CURRENT:** The action label and expanded details have English/Indonesian translations through the existing site language system.
- **CURRENT:** Styling uses the public site's existing semantic colour variables and includes visible keyboard focus treatment.
- **CURRENT:** Website route regression coverage now checks all four expandable actions and the Indonesian translation strings.
- **OPEN:** Wait for the latest pull-request workflow and Firebase preview; visually verify expand/collapse behavior on mobile and desktop in both themes before treating this change as complete.
- **SAFETY:** Changes are isolated on `feat/also-light-theme-brand-system` / PR #40. No merge or production deployment was performed.


## 2026-12-23 — Dedicated service detail pages

- **APPROVED:** Replace inline expandable service-card content with navigation to dedicated service pages, following the existing Project Assistant information-page pattern.
- **CURRENT:** Four dedicated pages have been added under `/services/`: structural engineering, BIM and digital coordination, estimation and project planning, and construction support.
- **CURRENT:** The services overview cards link to their corresponding dedicated pages. Each detail page contains service overview, typical scope, potential deliverables, working approach, and a service-specific enquiry link.
- **CURRENT:** Shared layout and existing design tokens are reused; page metadata and English/Indonesian language dictionary entries are included.
- **OPEN:** Execute route tests and obtain the isolated Firebase preview with responsive screenshots. Show the preview to the owner for review. Do not merge or publish to the live website without explicit approval.
- **SAFETY:** No production deployment, DNS, Firebase data/security, or application authentication changes were made.
