import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";

const PROJECT_ID = "also-project-assistance";
const FIREBASE_API = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const MAIL_FROM = Deno.env.get("ALSO_MAIL_FROM") || "ALSO Engineering Platform <invitations@alsoengineering.com>";
const APP_BASE_URL = Deno.env.get("ALSO_APP_BASE_URL") || "https://also-project-assistance.web.app";
const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
// The handler verifies Firebase ID tokens itself and enforces an explicit
// origin allow-list below. It does not use cookies or credentialed requests.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]!));
const val = (f: any) => f?.stringValue ?? "";
const mapVal = (f: any) => f?.mapValue?.fields ?? {};

async function firestoreGet(path: string, token: string) {
  const r = await fetch(`${FIREBASE_API}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Firestore read failed (${r.status})`);
  return await r.json();
}
async function firestorePatch(path: string, fields: Record<string, unknown>, token: string) {
  const r = await fetch(`${FIREBASE_API}/${path}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
  if (!r.ok) throw new Error(`Firestore write failed (${r.status}): ${(await r.text()).slice(0, 300)}`);
}
function invitationEmail({ registered, recipient, projectName, inviter, role, appUrl }: any) {
  const title = registered ? "Undangan Kolaborasi Proyek – ALSO Engineering Platform" : "Anda Diundang Bergabung – ALSO Engineering Platform";
  const heading = registered ? "Anda diundang berkolaborasi" : "Anda mendapat undangan proyek";
  const intro = registered
    ? `<p>${esc(inviter)} mengundang Anda untuk bergabung dalam proyek <strong>${esc(projectName)}</strong> sebagai <strong>${esc(role)}</strong>.</p><p>Masuk ke ALSO untuk meninjau undangan, lalu pilih terima atau tolak.</p>`
    : `<p>${esc(inviter)} mengundang Anda untuk bergabung dalam proyek <strong>${esc(projectName)}</strong> sebagai <strong>${esc(role)}</strong>.</p><p>Buat akun ALSO menggunakan alamat email ini. Setelah email Anda terverifikasi, undangan akan tersedia di kotak notifikasi sehingga Anda dapat menerima atau menolaknya.</p>`;
  const cta = registered ? "Buka Undangan" : "Daftar Sekarang";
  return {
    subject: title,
    html: `<!doctype html><html lang="id"><body style="margin:0;background:#f3f6fa;font-family:Arial,sans-serif;color:#172333"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px"><tr><td align="center"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #e3e9f0;border-radius:12px"><tr><td style="padding:32px"><div style="font-size:13px;font-weight:bold;letter-spacing:1px;color:#0879f9">ALSO ENGINEERING PLATFORM</div><h1 style="font-size:24px;margin:24px 0 16px">${heading}</h1><p>Halo ${esc(recipient)},</p>${intro}<p style="margin:28px 0"><a href="${esc(appUrl)}" style="display:inline-block;background:#0879f9;color:#fff;text-decoration:none;padding:13px 22px;border-radius:7px;font-weight:bold">${cta}</a></p><p style="font-size:12px;color:#667587">Jika tombol tidak berfungsi, buka: <a href="${esc(appUrl)}">${esc(appUrl)}</a></p><p style="margin-top:28px">Salam,<br><strong>ALSO Engineering Platform</strong></p></td></tr></table></td></tr></table></body></html>`,
    text: `Halo ${recipient},\n\n${inviter} mengundang Anda ke proyek ${projectName} sebagai ${role}. ${registered ? "Masuk ke ALSO untuk menerima atau menolak undangan." : "Daftar ke ALSO menggunakan email ini, verifikasi alamat email, lalu buka kotak notifikasi untuk menerima atau menolak undangan."}\n\n${appUrl}\n\nALSO Engineering Platform`,
  };
}

// Contact invitation for someone who has no ALSO account yet. The invitation record lets the app
// create the contact request automatically once they sign up with this address and confirm it.
function contactEmail({ recipient, inviter, inviterEmail, appUrl }: any) {
  return {
    subject: "Undangan Kontak – ALSO Engineering Platform",
    html: `<!doctype html><html lang="id"><body style="margin:0;background:#f3f6fa;font-family:Arial,sans-serif;color:#172333"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px"><tr><td align="center"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #e3e9f0;border-radius:12px"><tr><td style="padding:32px"><div style="font-size:13px;font-weight:bold;letter-spacing:1px;color:#0879f9">ALSO ENGINEERING PLATFORM</div><h1 style="font-size:24px;margin:24px 0 16px">Anda diundang menjadi kontak</h1><p>Halo ${esc(recipient)},</p><p>${esc(inviter)} (${esc(inviterEmail)}) ingin menambahkan Anda sebagai kontak di ALSO Project Assistant.</p><p>Buat akun ALSO menggunakan alamat email ini dan verifikasi alamat email Anda. Setelah itu, permintaan kontak akan muncul di halaman Kontak sehingga Anda dapat menerima atau menolaknya.</p><p style="margin:28px 0"><a href="${esc(appUrl)}" style="display:inline-block;background:#0879f9;color:#fff;text-decoration:none;padding:13px 22px;border-radius:7px;font-weight:bold">Daftar Sekarang</a></p><p style="font-size:12px;color:#667587">Jika tombol tidak berfungsi, buka: <a href="${esc(appUrl)}">${esc(appUrl)}</a></p><p style="margin-top:28px">Salam,<br><strong>ALSO Engineering Platform</strong></p></td></tr></table></td></tr></table></body></html>`,
    text: `Halo ${recipient},\n\n${inviter} (${inviterEmail}) ingin menambahkan Anda sebagai kontak di ALSO Project Assistant. Daftar ke ALSO menggunakan email ini, verifikasi alamat email, lalu buka halaman Kontak untuk menerima atau menolak permintaan.\n\n${appUrl}\n\nALSO Engineering Platform`,
  };
}
async function sendContactInvitation(body: any, actor: { uid: string; actorEmail: string; inviter: string }, token: string) {
  const email = norm(body?.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Alamat email undangan tidak valid." }, 400);
  if (email === actor.actorEmail) return json({ error: "Anda tidak dapat mengundang email sendiri." }, 400);
  // An existing account gets the contact request inside the app instead of an email.
  if (await firestoreGet(`userEmails/${encodeURIComponent(email)}`, token)) {
    return json({ error: "Email ini sudah memiliki akun ALSO. Kirim permintaan kontak dari halaman Kontak." }, 409);
  }
  const invitePath = `appInvites/${encodeURIComponent(email)}`;
  const inviteFields = {
    email: { stringValue: email }, invitedBy: { stringValue: actor.uid }, inviterName: { stringValue: actor.inviter },
    inviterEmail: { stringValue: actor.actorEmail }, createdAt: { timestampValue: new Date().toISOString() },
  };
  await firestorePatch(invitePath, inviteFields, token);
  if (!RESEND_API_KEY) return json({ error: "Invitation saved, but email delivery is not configured. Add RESEND_API_KEY to the Supabase Edge Function secrets." }, 503);
  const appUrl = new URL("index.html", APP_BASE_URL.replace(/\/$/, "") + "/").toString();
  const message = contactEmail({ recipient: email, inviter: actor.inviter, inviterEmail: actor.actorEmail, appUrl });
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: MAIL_FROM, to: [email], subject: message.subject, html: message.html, text: message.text }),
  });
  if (!response.ok) return json({ error: "Undangan tersimpan, tetapi email belum berhasil dikirim. Silakan coba lagi." }, 502);
  const result = await response.json().catch(() => ({}));
  return json({ ok: true, registered: false, emailStatus: "sent", emailProviderId: result.id || "" });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const origin = req.headers.get("origin") || "";
  if (origin && origin !== "https://also-project-assistance.web.app" && origin !== "https://alsoengineering.com" && origin !== "https://www.alsoengineering.com") {
    return json({ error: "Origin not allowed." }, 403);
  }
  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sign in again to ALSO." }, 401);
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    });
    const uid = String(payload.sub || "");
    const actorEmail = norm(payload.email);
    if (!uid || payload.email_verified !== true || !actorEmail) return json({ error: "Verify your email before inviting members." }, 403);

    const body = await req.json();
    if (body?.type === "contact") return await sendContactInvitation(body, { uid, actorEmail, inviter: String(payload.name || actorEmail) }, token);
    const projectId = String(body?.projectId || "").trim();
    const email = norm(body?.email);
    const role = String(body?.role || "member");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Alamat email undangan tidak valid." }, 400);
    if (email === actorEmail) return json({ error: "Anda tidak dapat mengundang email sendiri." }, 400);
    if (!projectId || projectId.length > 128) return json({ error: "Proyek tidak valid." }, 400);
    if (!["admin", "member", "viewer"].includes(role)) return json({ error: "Peran undangan tidak valid." }, 400);

    const projectDoc = await firestoreGet(`projects/${encodeURIComponent(projectId)}`, token);
    if (!projectDoc) return json({ error: "Proyek tidak ditemukan." }, 404);
    const fields = projectDoc.fields || {};
    const roles = mapVal(fields.roles);
    if (!["owner", "admin"].includes(val(roles[uid]))) return json({ error: "Hanya Owner dan Admin yang dapat mengundang anggota." }, 403);
    const members = mapVal(fields.memberInfo);
    if (Object.entries(members).some(([memberUid, info]: [string, any]) => memberUid !== uid && norm(val(mapVal(info)[ "email" ])) === email)) {
      return json({ error: "Email tersebut sudah menjadi anggota proyek." }, 409);
    }
    const registeredDoc = await firestoreGet(`userEmails/${encodeURIComponent(email)}`, token);
    const registered = !!registeredDoc;
    const projectName = val(fields.name);
    const inviter = String(payload.name || actorEmail);
    const invitePath = `projects/${encodeURIComponent(projectId)}/invites/${encodeURIComponent(email)}`;
    const inviteFields = {
      email: { stringValue: email }, role: { stringValue: role }, projectId: { stringValue: projectId },
      projectName: { stringValue: projectName }, invitedBy: { stringValue: uid }, invitedByName: { stringValue: inviter },
      createdAt: { timestampValue: new Date().toISOString() }, emailStatus: { stringValue: "pending" },
    };
    await firestorePatch(invitePath, inviteFields, token);

    if (!RESEND_API_KEY) {
      await firestorePatch(invitePath, { ...inviteFields, emailStatus: { stringValue: "failed" }, emailError: { stringValue: "RESEND_API_KEY is not configured." } }, token);
      return json({ error: "Invitation saved, but email delivery is not configured. Add RESEND_API_KEY to the Supabase Edge Function secrets." }, 503);
    }
    const appUrl = new URL("project-management.html", APP_BASE_URL.replace(/\/$/, "") + "/").toString();
    const message = invitationEmail({ registered, recipient: email, projectName, inviter, role, appUrl });
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: MAIL_FROM, to: [email], subject: message.subject, html: message.html, text: message.text }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      await firestorePatch(invitePath, { ...inviteFields, emailStatus: { stringValue: "failed" }, emailError: { stringValue: String(result.message || `Email provider HTTP ${response.status}`).slice(0, 500) } }, token);
      return json({ error: "Undangan tersimpan, tetapi email belum berhasil dikirim. Silakan coba lagi." }, 502);
    }
    await firestorePatch(invitePath, { ...inviteFields, emailStatus: { stringValue: "sent" }, emailProviderId: { stringValue: result.id || "" }, emailSentAt: { timestampValue: new Date().toISOString() } }, token);
    return json({ ok: true, registered, emailStatus: "sent" });
  } catch (error) {
    console.error("ALSO invitation delivery failed", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected invitation error." }, 500);
  }
});
