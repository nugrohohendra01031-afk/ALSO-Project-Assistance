// ALSO Project Assistant: Google Drive sign-in for the installed app on a phone or tablet (drive-return.html).
//
// Why this page exists: in the installed app Google's pop-up loses its way, so ALSO must go to Google in the same
// window. Google only returns to addresses listed on ALSO's OAuth client. drive-return.html itself is not listed
// (redirect_uri_mismatch, 2026-12-24), and the owner's rule is no setup steps. Firebase's own Google sign-in page,
// <this site>/__/auth/handler, IS listed (it is how "Sign in with Google" works), so this page asks Firebase for the
// Google sign-in with the drive.file scope and takes Google's 1-hour Drive token from the answer.
//
// It uses a SEPARATE Firebase sign-in ("also-drive"), kept only for this window and signed out straight after, so the
// person's ALSO sign-in is never changed, and the Drive account may be any Google account (as with the pop-up).
//
// Steps (one page, two visits):
//   1. also-drive.js saves {back, at, hint, started:false} and opens this page. No answer yet: mark started and go to
//      Google through Firebase (signInWithRedirect).
//   2. Google → /__/auth/handler → back here. Firebase hands over the answer: keep the token (sessionStorage, the same
//      place the pop-up keeps it), sign the separate sign-in out, and go back to the page that asked.
//   Back here with no answer after starting (Google's screen closed): go back with "closed".
//
// Pure logic: every outside thing comes in `e`, so tests run it with stand-ins (tests/drive-return.test.mjs).
export const KEY = "also.drive.redirect";
export const TOKEN = "also.drive.token";
export const RETURNED = "also.drive.returned";
export const SCOPE = "https://www.googleapis.com/auth/drive.file";
const FRESH_MS = 15 * 60 * 1000;

export async function runDriveReturn(e) {
  const read = () => { try { return JSON.parse(e.local.getItem(KEY) || "null") } catch (x) { return null } };
  const forget = () => { try { e.local.removeItem(KEY) } catch (x) {} };
  const saved = read();
  const fresh = !!(saved && saved.at && e.now() - saved.at < FRESH_MS);
  const to = saved && typeof saved.back === "string" && saved.back.indexOf(e.origin + "/") === 0 ? saved.back : e.origin + "/project-management.html";
  const done = text => { try { e.session.setItem(RETURNED, text) } catch (x) {} e.replace(to); return text };
  const stop = text => { e.show(text); return "stopped" };

  let result = null, error = null;
  try { result = await e.getResult() } catch (x) { error = x }

  if (result || error) {
    forget();
    // An answer this window did not ask for (or asked for too long ago): keep nothing.
    if (!fresh || !saved.started) { try { await e.signOut() } catch (x) {} return stop("This Google answer doesn't belong to ALSO's request. Go back to ALSO and try again.") }
    if (error) {
      const code = String((error && error.code) || "");
      return done(/user-cancelled|cancelled-popup|popup-closed/.test(code) ? "not-granted" : "auth");
    }
    const token = e.accessToken(result);
    if (!token) { try { await e.signOut() } catch (x) {} return done("not-granted") }
    // Which permissions Google gave, and for how long (Google may have been asked without the Drive box ticked).
    let info = null; try { info = await e.tokenInfo(token) } catch (x) {}
    if (info && typeof info.scope === "string" && info.scope.split(" ").indexOf(SCOPE) < 0) { try { await e.signOut() } catch (x) {} return done("not-granted") }
    const secs = Number(info && info.expires_in) || Number(result && result._tokenResponse && result._tokenResponse.oauthExpireIn) || 3600;
    const u = (result && result.user) || {};
    const expected = String((saved && saved.hint) || "").trim().toLowerCase();
    const gotEmail = String(u.email || "").trim().toLowerCase();
    // Never keep or attach a Drive token belonging to a different Google account than the signed-in ALSO user.
    if (expected && gotEmail && gotEmail !== expected) {
      try { e.session.removeItem(TOKEN) } catch (x) {}
      try { await e.signOut() } catch (x) {}
      return done("wrong-account");
    }
    const t = { value: token, exp: e.now() + Math.max(60, secs) * 1000 - 30000, email: u.email || "", name: u.displayName || "" };
    try { e.session.setItem(TOKEN, JSON.stringify(t)) } catch (x) {}
    try { await e.signOut() } catch (x) {}
    return done("ok");
  }

  if (!fresh) { forget(); return stop("Nothing to connect here. Go back to ALSO and tap Connect Google Drive again.") }
  if (saved.started) { forget(); return done("closed") }
  try { e.local.setItem(KEY, JSON.stringify({ ...saved, started: true })) } catch (x) {}
  try { await e.startRedirect(saved.hint || "", !!saved.choose) }
  catch (x) { forget(); return done("auth") }
  return "started";
}
