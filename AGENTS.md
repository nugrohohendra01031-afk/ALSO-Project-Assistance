# Repository-wide contributor instructions

## P0 priority: preserve production and deliver the professional ALSO Engineers domain

Before starting any task, read:

1. `PRIORITY_ROADMAP_PROFESSIONAL_DOMAIN_RELEASE.md`
2. `README.md`
3. The relevant deployment and authentication documentation under `docs/`

The roadmap is the shared, mandatory operating contract for every human and AI contributor (including ChatGPT, Claude, and other agents).

### Mandatory rules

- Follow **PRESERVE → INSPECT → MAP → MODIFY → VERIFY**.
- The highest-priority delivery objective is the professional corporate website at **https://alsoengineers.com**, integrated without breaking the existing ALSO Project Assistant application.
- Protect the current production baseline, authentication, Firestore data/security, existing routes, and deep links.
- Never treat a preview URL, draft PR, successful build, or vendor subdomain as the finished public deliverable.
- Never merge, promote, overwrite production, change DNS/nameservers, alter OAuth configuration, or modify Firebase data/security settings without the required explicit approval described in the roadmap.
- Use the smallest reversible change and an isolated branch/preview for testing.
- Do not invent business claims, contact details, portfolio references, provider configuration, or test results.
- Do not imply ALSO Engineers is affiliated with, endorsed by, or partnered with any infrastructure vendor.
- Do not shift avoidable technical work to the user. Investigate authorised tools and access paths first; if access is genuinely unavailable, report the precise blocker and minimum required approval.
- Update the roadmap with verified progress. Never mark a task complete without evidence.

If another instruction conflicts with the production-safety rules in the roadmap, stop and resolve the conflict before making a production-impacting change.
