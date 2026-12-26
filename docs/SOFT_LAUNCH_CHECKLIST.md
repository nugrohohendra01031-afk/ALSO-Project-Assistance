# ALSO Project Assistant — Soft Launch Checklist

**Owner:** Hendra Nugroho (`alsoengineers.com` / `also-project-assistance.web.app`)  
**Current branch:** `app/soft-launch-reopen` (reopening from `main` `8a48657`, Early Access Soft Launch — Option A)  
**Maintained by:** Antigravity (taking over from Claude's soft-launch plan in `docs/MAINTENANCE.md`, `docs/GOOGLE_DRIVE_SETUP.md`, `docs/PUSH_NOTIFICATIONS_SETUP.md`, and `docs/architecture/ADR-0002-GOOGLE-DRIVE-PROJECT-FOLDERS.md`).

---

## Launch Sequence (Strict Order)

### Step 1 — Publish the Privacy Policy on `alsoengineers.com` (Website PR)
- [x] Author bilingual (`EN` / `ID`) privacy policy at `website/public/privacy.html` (served at `https://alsoengineers.com/privacy`), documenting account data, minimal `drive.file` scope, Google API Limited Use adherence, revocation, and data deletion (`info@alsoengineers.com`).
- [x] Link `/privacy` in the footer of all public website pages and verify with `tests/website-routes.test.mjs`.
- [x] **Owner approval:** Merged into `main` (`8a48657`) and verified live at `https://alsoengineers.com/privacy` (89/89 route checks PASS).

### Step 2 — Publish the Google OAuth Consent Screen (Owner)
- [x] Fixed Authorized domain (`alsoengineers.com`) and saved **Branding** with `https://alsoengineers.com` + `https://alsoengineers.com/privacy`.
- [x] Clicked **Publish app** on **Audience** (`In production`).
- [x] Confirmed in **Verification centre → Data access status**: *"Verification is not required since your app is not requesting any sensitive or restricted scopes."* (No 100-user cap, no unverified-app warning.)
- [ ] *Optional post-launch:* Submit **Brand verification** (Search Console domain check) so Google shows the ALSO logo/name instead of the Firebase domain on the sign-in popup.

### Step 3 — Confirm Soft-Launch Plan Packaging (Owner Decision)
- [x] **Owner selected Option A — Free Early Access:** All features open on Day 1 to attract engineering teams and collect real feedback; Rayon-inspired Pro tier (Quantity Legends, purchasable `.alsosym` Symbol Packs, advanced QTO tools) reserved for a future release.
- [x] **Owner requested matching bilingual Terms of Service:** Added `website/public/terms.html` (`https://alsoengineers.com/terms`) in English & Bahasa Indonesia and linked in every page footer.

### Step 4 — Reopen ALSO Project Assistant & Update `/project-assistant` (`app/soft-launch-reopen`)
- [x] Set `MAINTENANCE.on = false` in `assets/js/also-maintenance.js`.
- [x] Set `maintenanceOn() { return false; }` in `firestore.rules` (verified equal by `tests/maintenance-switch.test.mjs`).
- [x] Updated `website/public/project-assistant.html` (and `website/public/site-i18n.js`): restored live **`Launch web application`** (`/login`) CTA, refreshed Slide 3 (`03 — DOCUMENT CONTROL & REVIEW` → `AVAILABLE NOW`), replaced the maintenance notice with an Early Access launch summary + Privacy/Terms links, preserving owner-approved qualified ISO 19650 wording.
- [x] Added bilingual `website/public/terms.html` (`https://alsoengineers.com/terms`), linked `/terms` in all website footers, and added `/terms` assertions to `tests/website-routes.test.mjs`.
- [x] **Owner approval:** Merged `app/soft-launch-reopen` to `main` (reopening `https://also-project-assistance.web.app`, Firestore rules, and `https://alsoengineers.com` + `/terms`). Ready for fresh non-team account smoke test.

### Step 5 — Optional (Before or Immediately After Soft Launch)
- [ ] **Closed-app Push Notifications:** Complete the free ~20-minute FCM + Google Apps Script setup in `docs/PUSH_NOTIFICATIONS_SETUP.md` and paste `vapidKey` + `senderUrl` into `assets/js/also-push-config.js`.
- [ ] **Portfolio & Website Polish:** Add approved project case studies to `website/public/portfolio.html` when ready (`PRIORITY_ROADMAP_PROFESSIONAL_DOMAIN_RELEASE.md`).
