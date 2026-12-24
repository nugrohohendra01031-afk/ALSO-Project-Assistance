# Repository-wide contributor instructions

## Before you start (every task, every agent)

Claude, ChatGPT/Codex and any other contributor work on this repo in turns. Before you change anything:

1. Read `docs/ALSO_FOUNDATIONAL_FRAMEWORK.md` first as the highest ALSO-specific authority, then `docs/ALSO_WEB_DEVELOPMENT_GOVERNING_PRINCIPLES.md` for website work, this file, `docs/AGENT_HANDOFF_LOG.md` (current state and latest entries), and `docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md`.
2. Run `git log --oneline -20 origin/main` and look at the open pull requests, so you know what the other agent did since your last session.
3. Work on a branch and open a PR. Do not push straight to `main`: a merge to `main` deploys live, and it waits for the owner's explicit yes.
4. In the same PR as your change, add an entry at the top of the Log in `docs/AGENT_HANDOFF_LOG.md` and update its "Current state" section if anything there changed.
5. If users will notice the change in the app, add a What's new entry at the top of `announcements.json` in the same PR (owner, 2026-12-25: every upgrade is explained to all users). Plain words, English technical terms, `items` and `items_id` as short lines.

## Commit messages

- **Subject:** short, imperative, starting with the area: `app:`, `website:`, `rules:`, `docs:` or `ci:`. Example: `website: remove full stop after the contact email`.
- **Body:** what changed, why, how it was checked, and what is live after merge.
- No vague subjects such as "update", "fix", "changes" or "wip".

## P0 priority: preserve production and deliver the professional ALSO Engineers domain

Before starting any task, read:

1. `PRIORITY_ROADMAP_PROFESSIONAL_DOMAIN_RELEASE.md`
2. `docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md`
3. `README.md`
4. The relevant deployment and authentication documentation under `docs/`

The ALSO Foundational Framework is the highest ALSO-specific authority for organizational identity, purpose, independence, support, operations, and guiding principles. The ALSO Web Development Governing Principles translate that foundation into mandatory website direction. The release roadmap remains the production-safety contract, and the brand identity and UI design standard remains the mandatory visual contract. These operational documents must be applied consistently with the foundational framework.

### Mandatory rules

- Follow **PRESERVE → INSPECT → MAP → MODIFY → VERIFY**.
- Keep every website page, feature, public statement, and implementation consistent with `docs/ALSO_FOUNDATIONAL_FRAMEWORK.md` and `docs/ALSO_WEB_DEVELOPMENT_GOVERNING_PRINCIPLES.md`. Do not silently alter the six owner-approved definitions.
- Follow the canonical ALSO brand identity and UI design standard for every new or modified page, feature, component, document, icon, and user-facing description.
- Keep the shared identity blue-led; use the approved white/cool-grey light theme and charcoal/slate dark theme; use champagne gold only as a restrained decorative accent (approximately five percent of visual emphasis).
- Treat light and dark themes as equally supported. Never remove, disable, or regress either theme or the theme switcher while changing the other.
- Reuse semantic design tokens and approved brand assets. Do not introduce an unrelated local palette or alter the official logo without explicit approval.
- Verify visual changes in both themes, responsive layouts, keyboard/focus states, and relevant accessibility states.
- The highest-priority delivery objective is the professional corporate website at **https://alsoengineers.com**, integrated without breaking the existing ALSO Project Assistant application.
- Protect the current production baseline, authentication, Firestore data/security, existing routes, and deep links.
- Never treat a preview URL, draft PR, successful build, or vendor subdomain as the finished public deliverable.
- Never merge, promote, overwrite production, change DNS/nameservers, alter OAuth configuration, or modify Firebase data/security settings without the required explicit approval described in the roadmap.
- Use the smallest reversible change and an isolated branch/preview for testing.
- Do not invent business claims, contact details, portfolio references, provider configuration, or test results.
- Do not imply ALSO Engineers is affiliated with, endorsed by, or partnered with any infrastructure vendor.
- Do not shift avoidable technical work to the user. Investigate authorised tools and access paths first; if access is genuinely unavailable, report the precise blocker and minimum required approval.
- Update the roadmap with verified progress. Never mark a task complete without evidence.

If another instruction conflicts with the production-safety rules in the roadmap or the brand rules in the design standard, stop and resolve the conflict before making a production-impacting or brand-level change.
