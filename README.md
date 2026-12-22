# ALSO Project Assistant

> **P0 release priority:** All contributors must read the [professional domain and safe website release roadmap](PRIORITY_ROADMAP_PROFESSIONAL_DOMAIN_RELEASE.md), the [canonical ALSO Brand Identity & UI Design Standard](docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md), and [AGENTS.md](AGENTS.md) before making changes. Production stability and brand consistency are mandatory.

## Brand and design system

The canonical visual identity is **professional, confident, sophisticated, and understated**.

- Blue is the primary brand and interaction colour.
- Light theme: white and cool-grey surfaces with blue-led typography and controls.
- Dark theme: charcoal and slate surfaces with appropriately adapted blue accents.
- Champagne gold is a restrained decorative accent only, targeted at approximately five percent of visual emphasis. It must never compete with blue or become a primary text, button, or background colour.
- Both themes and the theme switcher must remain fully functional.
- Every new feature, page, component, and user-facing description must follow the canonical [Brand Identity & UI Design Standard](docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md).

The standard defines the shared colour tokens, component and typography rules, accessibility requirements, brand-asset protections, and the mandatory **PRESERVE → INSPECT → MAP → MODIFY → VERIFY** workflow. Do not introduce a separate palette or visual language for an individual feature.

## Pages
- `index.html` — landing and sign-in interface
- `project-management.html` — project portfolio (all projects)
- `project-workspace-prototype.html` — project workspace

## Deployment

Production hosting is **Firebase Hosting** only: https://also-project-assistance.web.app

- Firebase project: `also-project-assistance` (`.firebaserc`, `firebase.json`)
- Every merge into `main` is published by `.github/workflows/firebase-hosting.yml`
- One-time setup of the deploy key: `docs/DEPLOY.md`
- Sign-in setup (Firebase Authentication): `docs/AUTH_SETUP.md`

GitHub is the source-control and collaboration system. No other host is used.

## Application status

Sign-in runs on Firebase Authentication. Projects, contacts, project members (Owner, Admin, Member, Viewer) and email invitations are stored in Cloud Firestore (`firestore.rules`, `assets/js/also-data.js`). Chat, documents, schedules and reports inside a project are still prototype screens with sample data; live messaging, file storage and meeting integrations are not connected yet.

The source engineering platform remains in a separate private repository. Only selected web application files are maintained here.
