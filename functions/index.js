const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret, defineString} = require("firebase-functions/params");
const {initializeApp} = require("firebase-admin/app");
const {getFirestore, FieldValue} = require("firebase-admin/firestore");
const {createHash, randomBytes} = require("node:crypto");

initializeApp();
const db = getFirestore();
const RESEND_API_KEY = defineSecret("RESEND_API_KEY");
const MAIL_FROM = defineString("ALSO_MAIL_FROM", {default: "ALSO Engineering Platform <invitations@alsoengineering.com>"});
const APP_BASE_URL = defineString("ALSO_APP_BASE_URL", {default: "https://also-project-assistance.web.app"});

const normalise = value => String(value || "").trim().toLowerCase();
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[ch]));
const digest = value => createHash("sha256").update(value).digest("hex");

function invitationEmail({registered, recipient, projectName, inviter, role, appUrl}) {
  const name = escapeHtml(recipient);
  const project = escapeHtml(projectName || "proyek ALSO");
  const sender = escapeHtml(inviter || "Tim proyek");
  const roleText = escapeHtml(role);
  const title = registered ? "Undangan Kolaborasi Proyek – ALSO Engineering Platform" : "Anda Diundang Bergabung – ALSO Engineering Platform";
  const heading = registered ? "Anda diundang berkolaborasi" : "Anda mendapat undangan proyek";
  const intro = registered
    ? `<p>${sender} mengundang Anda untuk bergabung dalam proyek <strong>${project}</strong> sebagai <strong>${roleText}</strong>.</p><p>Masuk ke ALSO untuk meninjau undangan, lalu pilih terima atau tolak.</p>`
    : `<p>${sender} mengundang Anda untuk bergabung dalam proyek <strong>${project}</strong> sebagai <strong>${roleText}</strong>.</p><p>Buat akun ALSO menggunakan alamat email ini. Setelah email Anda terverifikasi, undangan akan tersedia di kotak notifikasi sehingga Anda dapat menerima atau menolaknya.</p>`;
  const cta = registered ? "Buka Undangan" : "Daftar Sekarang";
  return {
    subject: title,
    html: `<!doctype html><html lang="id"><body style="margin:0;background:#f3f6fa;font-family:Arial,sans-serif;color:#172333"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px"><tr><td align="center"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #e3e9f0;border-radius:12px"><tr><td style="padding:32px"><div style="font-size:13px;font-weight:bold;letter-spacing:1px;color:#0879f9">ALSO ENGINEERING PLATFORM</div><h1 style="font-size:24px;margin:24px 0 16px">${heading}</h1><p>Halo ${name},</p>${intro}<p style="margin:28px 0"><a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#0879f9;color:#fff;text-decoration:none;padding:13px 22px;border-radius:7px;font-weight:bold">${cta}</a></p><p style="font-size:12px;color:#667587">Jika tombol tidak berfungsi, buka: <a href="${escapeHtml(appUrl)}">${escapeHtml(appUrl)}</a></p><p style="margin-top:28px">Salam,<br><strong>ALSO Engineering Platform</strong></p></td></tr></table></td></tr></table></body></html>`,
    text: `Halo ${recipient},\n\n${inviter || "Tim proyek"} mengundang Anda ke proyek ${projectName} sebagai ${role}. ${registered ? "Masuk ke ALSO untuk menerima atau menolak undangan." : "Daftar ke ALSO menggunakan email ini, verifikasi alamat email, lalu buka kotak notifikasi untuk menerima atau menolak undangan."}\n\n${appUrl}\n\nALSO Engineering Platform`,
  };
}

exports.sendProjectInvitation = onCall({region: "asia-southeast2", secrets: [RESEND_API_KEY], cors: true}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Silakan masuk kembali ke ALSO.");
  const actorEmail = normalise(request.auth.token.email);
  if (!request.auth.token.email_verified || !actorEmail) {
    throw new HttpsError("failed-precondition", "Verifikasi email akun Anda sebelum mengundang anggota.");
  }

  const projectId = String(request.data?.projectId || "").trim();
  const email = normalise(request.data?.email);
  const role = String(request.data?.role || "member");
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) throw new HttpsError("invalid-argument", "Alamat email undangan tidak valid.");
  if (email === actorEmail) throw new HttpsError("invalid-argument", "Anda tidak dapat mengundang email sendiri.");
  if (!projectId || projectId.length > 128) throw new HttpsError("invalid-argument", "Proyek tidak valid.");
  if (!["admin", "member", "viewer"].includes(role)) throw new HttpsError("invalid-argument", "Peran undangan tidak valid.");

  const projectRef = db.doc(`projects/${projectId}`);
  const projectSnap = await projectRef.get();
  if (!projectSnap.exists) throw new HttpsError("not-found", "Proyek tidak ditemukan.");
  const project = projectSnap.data();
  if (!["owner", "admin"].includes(project.roles?.[request.auth.uid])) {
    throw new HttpsError("permission-denied", "Hanya Owner dan Admin yang dapat mengundang anggota.");
  }
  if (Object.entries(project.memberInfo || {}).some(([uid, info]) =>
    uid !== request.auth.uid && normalise(info?.email) === email)) {
    throw new HttpsError("already-exists", "Email tersebut sudah menjadi anggota proyek.");
  }

  const inviteRef = projectRef.collection("invites").doc(email);
  const token = randomBytes(32).toString("base64url");
  const registeredSnap = await db.doc(`userEmails/${email}`).get();
  const registered = registeredSnap.exists;
  const appUrl = new URL("project-management.html", APP_BASE_URL.value().replace(/\\/$/, "") + "/").toString();
  const inviteData = {
    email, role, projectId, projectName: project.name || "",
    invitedBy: request.auth.uid,
    invitedByName: request.auth.token.name || actorEmail,
    createdAt: FieldValue.serverTimestamp(),
    tokenHash: digest(token),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    emailStatus: "pending",
  };
  await inviteRef.set(inviteData);

  try {
    const message = invitationEmail({
      registered, recipient: email, projectName: project.name,
      inviter: request.auth.token.name || actorEmail, role, appUrl,
    });
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {"Authorization": `Bearer ${RESEND_API_KEY.value()}`, "Content-Type": "application/json"},
      body: JSON.stringify({from: MAIL_FROM.value(), to: [email], subject: message.subject, html: message.html, text: message.text}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || `Email provider returned HTTP ${response.status}`);
    await inviteRef.update({emailStatus: "sent", emailProviderId: result.id || null, emailSentAt: FieldValue.serverTimestamp()});
    return {ok: true, registered, emailStatus: "sent"};
  } catch (error) {
    await inviteRef.update({emailStatus: "failed", emailError: String(error.message || error).slice(0, 500)});
    console.error("ALSO invitation email delivery failed", {projectId, email, error: String(error.message || error)});
    throw new HttpsError("unavailable", "Undangan tersimpan, tetapi email belum berhasil dikirim. Silakan coba lagi atau hubungi administrator.");
  }
});
