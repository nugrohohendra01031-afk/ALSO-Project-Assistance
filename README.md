# ALSO Project Assistant

> **P0 release priority:** All contributors must read [the professional domain and safe website release roadmap](PRIORITY_ROADMAP_PROFESSIONAL_DOMAIN_RELEASE.md) and follow the repository-wide rules in [AGENTS.md](AGENTS.md) before making changes. The canonical public domain target is https://alsoengineers.com. Production stability is non-negotiable.

This repository contains the isolated web application for ALSO Project Assistant.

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
