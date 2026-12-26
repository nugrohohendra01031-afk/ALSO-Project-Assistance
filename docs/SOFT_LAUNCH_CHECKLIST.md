# ALSO Project Assistant — Soft Launch Checklist

**Owner:** Hendra Nugroho (`alsoengineers.com` / `also-project-assistance.web.app`)  
**Current baseline:** `main` (`2b32610`) — Maintenance pause **ON** (4 whitelisted team accounts)  
**Maintained by:** Antigravity (taking over from Claude's soft-launch plan in `docs/MAINTENANCE.md`, `docs/GOOGLE_DRIVE_SETUP.md`, `docs/PUSH_NOTIFICATIONS_SETUP.md`, and `docs/architecture/ADR-0002-GOOGLE-DRIVE-PROJECT-FOLDERS.md`).

---

## Launch Sequence (Strict Order)

### Step 1 — Publish the Privacy Policy on `alsoengineers.com` (Website PR)
- [x] Author bilingual (`EN` / `ID`) privacy policy at `website/public/privacy.html` (served at `https://alsoengineers.com/privacy`), documenting account data, minimal `drive.file` scope, Google API Limited Use adherence, revocation, and data deletion (`info@alsoengineers.com`).
- [x] Link `/privacy` in the footer of all public website pages and verify with `tests/website-routes.test.mjs`.
- [ ] **Owner approval:** Merge `website/privacy-policy-soft-launch` into `main` so `https://alsoengineers.com/privacy` goes live. (Maintenance pause remains **ON**.)

### Step 2 — Publish the Google OAuth Consent Screen (Owner, ~2 minutes)
Required by `ADR-0002 §9 Phase P & §11` so real users outside the 100-user Testing list can sign in and connect Google Drive:
1. Open [Google Auth Platform — Branding](https://console.cloud.google.com/auth/branding?project=also-project-assistance).
2. Confirm:
   - **Application home page:** `https://alsoengineers.com` (or `https://also-project-assistance.web.app`)
   - **Application privacy policy link:** `https://alsoengineers.com/privacy`
   - **Authorized domains:** includes `alsoengineers.com` and `also-project-assistance.web.app`
   - **App logo:** leave empty for soft launch (adding a logo triggers a brand verification wait; can be added after launch).
3. Click **Save**.
4. Open [Google Auth Platform — Audience](https://console.cloud.google.com/auth/audience?project=also-project-assistance) and click **Publish app** (leave **Testing** status). With only sign-in and `drive.file` scopes, Google publishes without a lengthy review.

### Step 3 — Confirm Soft-Launch Plan Packaging (Owner Decision)
Decide which launch mode to ship on Day 1:
- **Option A (Recommended for Soft Launch):** Open all features free during **Early Access / Soft Launch** to attract engineering teams and collect real project feedback, while keeping the Pro-tier feature roadmap ready (Quantity Legends, `.alsosym` Symbol Packs, advanced CAD QTO tools).
- **Option B:** Gate Pro features behind a clean `Pro` plan flag before reopening (team accounts stay Pro; new sign-ups start on Free).

### Step 4 — Reopen ALSO Project Assistant & Update `/project-assistant` (Only on Owner's "Reopen")
1. Set `MAINTENANCE.on = false` in `assets/js/also-maintenance.js`.
2. Set `maintenanceOn() { return false; }` in `firestore.rules` (verified equal by `tests/maintenance-switch.test.mjs`).
3. Update `website/public/project-assistant.html`:
   - Replace `● Under maintenance` with the live **`Launch web application`** (`/login`) CTA.
   - Update the feature cards/slides to accurately describe released capabilities (Project Chat, Google Drive CDE Folders, Document Review & Markups, CAD Vector Snapping & QTO) using the owner-approved qualified ISO 19650 wording ("informed by the principles and guidance").
4. Run full regression suite (app, website, maintenance switch, palette, emulator rules), merge to `main`, and smoke-test sign-up, Google Sign-In, Drive connect, and project creation with a fresh non-team account.

### Step 5 — Optional (Before or Immediately After Soft Launch)
- [ ] **Closed-app Push Notifications:** Complete the free ~20-minute FCM + Google Apps Script setup in `docs/PUSH_NOTIFICATIONS_SETUP.md` and paste `vapidKey` + `senderUrl` into `assets/js/also-push-config.js`.
- [ ] **Portfolio & Website Polish:** Add approved project case studies to `website/public/portfolio.html` when ready (`PRIORITY_ROADMAP_PROFESSIONAL_DOMAIN_RELEASE.md`).
