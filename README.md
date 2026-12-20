# ALSO Project Assistant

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

The current application is a front-end prototype. Sign-in runs on Firebase Authentication. Shared persistence, live messaging, server-side file storage, and meeting integrations are not yet connected to production services.

The source engineering platform remains in a separate private repository. Only selected web application files are maintained here.
