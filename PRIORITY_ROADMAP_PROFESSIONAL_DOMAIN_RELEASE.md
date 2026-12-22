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

- [ ] Confirm the current `main` commit SHA.
- [ ] Confirm the active Firebase project, Hosting site/channel, and current production URL.
- [ ] Confirm the latest successful production deployment and its source commit.
- [ ] Record current Firebase Hosting configuration, rewrites, headers, and ignored files.
- [ ] Record current authentication providers, authorised domains, OAuth redirect URIs, and auth-domain selection logic.
- [ ] Identify critical application routes and data/security dependencies.
- [ ] Confirm a practical rollback procedure and who can execute it.

**Gate:** No public-site release work may change production until the baseline and rollback path are documented.

### Phase 1 — Inspect and isolate the corporate website (P0)

- [ ] Review every changed file in PR #32 against current `main`.
- [ ] Confirm that the public pages do not overwrite or replace `index.html`, workspace pages, application JavaScript, Firebase configuration, Firestore rules, indexes, or data.
- [ ] Inspect all relative asset paths, navigation links, mobile navigation behavior, forms, and page metadata.
- [ ] Verify official logo usage on every public page.
- [ ] Identify and resolve all placeholder content, unverified claims, missing contact destinations, and unapproved portfolio references.
- [ ] Keep public-site changes isolated from application code unless a separately reviewed integration change is essential.

**Gate:** Every proposed changed file has a documented purpose and has been reviewed for impact on the existing application.

### Phase 2 — Build and test without touching production (P0)

- [ ] Deploy to an isolated preview/staging environment using the approved hosting architecture.
- [ ] Test all public routes and navigation on desktop and mobile.
- [ ] Test the official logo and all images/assets for successful loading.
- [ ] Test responsive layout, keyboard access, readable contrast, and basic accessibility.
- [ ] Test contact links/forms end-to-end; no dead or invented destinations.
- [ ] Test `/login`, email/password sign-in, sign-up, password reset, Google sign-in, and Microsoft sign-in where configured.
- [ ] Test authenticated return to the existing project workspace.
- [ ] Test existing deep links and direct navigation to application pages.
- [ ] Confirm no console errors, missing assets, broken routes, or unintended redirects.
- [ ] Run relevant repository tests and Firebase emulator/security regression tests.

**Gate:** All critical checks pass. Any failed or untested critical check blocks release and must be reported.

### Phase 3 — Domain and infrastructure readiness (P0)

- [ ] Confirm the registrar/DNS authority for `alsoengineers.com` and inspect existing DNS records before proposing changes.
- [ ] Confirm the approved production hosting target and its ability to serve both public routes and the existing application.
- [ ] Prefer the established, stable production architecture unless a documented technical reason and explicit approval justify a migration.
- [ ] Do not introduce a new hosting vendor, platform dependency, paid service, or vendor affiliation by assumption.
- [ ] Prepare the exact DNS record changes required by the selected host, including impact, TTL, verification method, and rollback values.
- [ ] Preserve existing mail-related DNS records (MX, SPF, DKIM, DMARC and any verification records). Never replace a zone wholesale.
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
