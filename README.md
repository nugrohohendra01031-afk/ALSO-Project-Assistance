# ALSO Project Assistance

This repository contains the isolated web application for ALSO Project Assistance.

## Pages
- `index.html` — landing and sign-in interface
- `project-management.html` — project management workspace
- `project-workspace-prototype.html` — project workspace

## Deployment

Production static hosting is provided by **Netlify**, connected to this GitHub repository.

- Netlify configuration: `netlify.toml`
- Publish directory: repository root (`.`)
- Build command: none required for the current static HTML application
- Production deployments should be triggered by pushes to the connected production branch in Netlify.

GitHub is the source-control and collaboration system; it is not the production web host.

## Application status

The current application is a front-end prototype. Authentication, shared persistence, live messaging, server-side file storage, and meeting integrations are not yet connected to production services.

The source engineering platform remains in a separate private repository. Only selected web application files are maintained here.
