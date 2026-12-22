# ALSO Engineers website: hosting, domain and DNS plan

Status: prepared 2026-12-22, not applied. Nothing below has been changed on any live service.

## Architecture (decision proposed in PR #32)

| Piece | Where | Changes? |
|---|---|---|
| Project Assistant app | Firebase project `also-project-assistance`, Hosting site `also-project-assistance`, https://also-project-assistance.web.app | No. Same files, routes, sign-in and data. Root `firebase.json` only gains ignore entries. |
| ALSO Engineers website | Same Firebase project, its own Hosting site `alsoengineers` (free, Spark plan), source in `website/` | New |
| alsoengineers.com | Registrar and DNS: Hostinger | DNS records for the website only; mail records kept |

Why a second Hosting site and not the app's site:

- On the app's site `/` is `index.html`, the sign-in page. Firebase serves that file before any rewrite, so the
  rewrite of `/` in the first version of PR #32 never took effect (checked on the Hosting emulator).
- Making `/` the corporate page on the app's site would move the sign-in page and change where existing
  bookmarks and invite links (built from the app's own address in `assets/js/also-data.js`) land.
- The app's sign-in uses its own address as the Firebase auth domain only on `*.web.app` / `*.firebaseapp.com`
  (`assets/js/also-firebase.js`). Serving the app on alsoengineers.com would need auth-domain, authorised-domain
  and Google OAuth changes. The website has no sign-in, so it needs none of them.

Routes on the website: `/`, `/about`, `/services`, `/portfolio`, `/contact`, `/project-assistant`;
`/login` redirects (302) to https://also-project-assistance.web.app/ ; `/project-management.html` and
`/project-workspace-prototype.html` redirect to the same pages on the app, query string kept.
A 302 is used so `/login` can later point at another app address without browsers keeping an old permanent redirect.

## alsoengineers.com today (read-only lookup from GitHub Actions, 2026-12-22 10:44 UTC)

```
Registrar:  HOSTINGER operations, UAB (created 2026-12-20, expires 2027-12-20, clientTransferProhibited)
NS:         pixel.dns-parking.com, byte.dns-parking.com   (Hostinger DNS)
A    @      2.57.91.91                                     (Hostinger)
CNAME www   alsoengineers.com
MX   @      5 mx1.hostinger.com, 10 mx2.hostinger.com      (KEEP)
TXT  @      "v=spf1 include:_spf.mail.hostinger.com ~all"  (KEEP)
AAAA, CAA, _dmarc, _acme-challenge: none
```

DKIM records were not listed (their selector names are not known from outside). Leave every `_domainkey`
record as it is.

## Release steps, in order

1. **Merge PR #32** (release approval). The `ALSO Engineers website` workflow then:
   - creates the Hosting site `alsoengineers` if it does not exist (name was free on 2026-12-22: `alsoengineers.web.app` answered "Site Not Found"),
   - publishes `website/public` to it (live at https://alsoengineers.web.app),
   - registers `alsoengineers.com` and `www.alsoengineers.com` (redirecting to `alsoengineers.com`) on that site
     and prints the exact DNS records Firebase asks for in the run summary.
   The app's own workflow republishes the app unchanged.
   If the domain step reports a permission error, do the same in the Firebase console:
   Hosting > site `alsoengineers` > Add custom domain > `alsoengineers.com`; then again for
   `www.alsoengineers.com` with "Redirect to alsoengineers.com" ticked.
2. **Change DNS at Hostinger** (hPanel > Domains > alsoengineers.com > DNS / Nameservers > DNS records).
   Use the values printed by Firebase; expected shape:

   | Action | Type | Name | Value | TTL |
   |---|---|---|---|---|
   | Add | TXT | `@` | value Firebase prints (e.g. `hosting-site=alsoengineers`) | 3600 |
   | Edit | A | `@` | from `2.57.91.91` to the IP Firebase prints | 3600 |
   | Delete | CNAME | `www` | `alsoengineers.com` | |
   | Add | record Firebase prints for `www` | `www` | value Firebase prints | 3600 |
   | Add (only if printed) | TXT or CNAME | `_acme-challenge` | value Firebase prints | 3600 |

   Do not touch MX, the SPF TXT, `_domainkey` or any other mail record. Do not change nameservers.
   Remove any other A or AAAA record on `@` or `www` that points elsewhere, or Firebase cannot issue the certificate.
3. **Wait for Firebase** to show the domain as Connected and the certificate as active (usually a few hours,
   up to 24). Re-run the workflow (Actions > ALSO Engineers website > Run workflow) to print the current state.
4. **Verify** on the real domain: every route over HTTPS, `www` redirects to the apex, `/login` opens the app,
   sign-in on the app, mail still delivered to the domain's mailboxes.

## Rollback

- Website content: revert the merge commit on `main`; the workflow republishes the previous files. Or Firebase
  console > Hosting > site `alsoengineers` > Release history > Roll back.
- Domain: at Hostinger set `A @` back to `2.57.91.91` and `CNAME www` back to `alsoengineers.com`; remove the
  Firebase TXT records. Mail records were never changed.
- App: unaffected by all of the above. Its last known-good release before this work is
  `sites/also-project-assistance/versions/3892f8a30bfe574c` (commit 987e77b, deployed 2026-12-22 10:29 UTC);
  roll back in Firebase console > Hosting > site `also-project-assistance` > Release history if ever needed.

## Not needed for this release

- Firebase Authentication authorised domains and Google OAuth redirect URIs: unchanged, because the app keeps its
  address. Needed only if the app later moves to an address such as `app.alsoengineers.com`.
- Any paid plan: no paid service is added. Multiple Hosting sites (up to 36 per project) and custom domains are
  expected to work on the free Spark plan; if Firebase refuses either, the workflow stops with its error and nothing
  live changes.
