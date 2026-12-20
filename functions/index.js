const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();

const db = getFirestore();
const RESEND_API_KEY = defineSecret("RESEND_API_KEY");
const RESEND_FROM_EMAIL = defineSecret("RESEND_FROM_EMAIL");
const REGION = "asia-southeast2";
const APP_URL = "https://also-project-assistance.web.app";

function requireVerifiedUser(request) {
  const user = request.auth;
  if (!user) throw new HttpsError("unauthenticated", "Sign in to continue.");
  if (user.token.email_verified !== true || !user.token.email) {
    throw new HttpsError("failed-precondition", "Verify your email address before continuing.");
  }
  return {
    uid: user.uid,
    email: String(user.token.email).trim().toLowerCase(),
    name: String(user.token.name || user.token.email.split("@")[0]).trim().slice(0, 80)
  };
}

function cleanEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new HttpsError("invalid-argument", "Enter a valid email address.");
  }
  return email;
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

async function sendInvitationEmail({ email, projectName, inviterName, role }) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY.value()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: RESEND_FROM_EMAIL.value(),
      to: [email],
      subject: `You're invited to join ${projectName} on ALSO`,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#17212b;max-width:560px;margin:auto">
        <h2>You're invited to ALSO Project Assistant</h2>
        <p><strong>${escapeHtml(inviterName)}</strong> invited you to join
        <strong>${escapeHtml(projectName)}</strong> as a ${escapeHtml(role)}.</p>
        <p><strong>If you already have an ALSO account:</strong> sign in using this email address. You will find this invitation in your ALSO account, where you can accept or decline it.</p>
        <p><strong>If you don't have an ALSO account yet:</strong> use the link below to register with this email address. After you verify your email and sign in, this project invitation will be waiting in your ALSO account.</p>
        <p><a href="${APP_URL}/index.html" style="display:inline-block;padding:11px 18px;background:#0879f9;color:white;text-decoration:none;border-radius:6px">Open ALSO / Register</a></p>
        <p>The invitation is assigned to <strong>${escapeHtml(email)}</strong>. Please use this same email address when signing in or registering.</p>
        <p>If you were not expecting this invitation, you can ignore this email.</p>
      </div>`
    })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.message || `Resend request failed (${response.status}).`);
  }
  return result.id || null;
}

exports.createProjectInvitation = onCall(
  { region: REGION, secrets: [RESEND_API_KEY, RESEND_FROM_EMAIL], enforceAppCheck: false },
  async request => {
    const actor = requireVerifiedUser(request);
    const projectId = String(request.data?.projectId || "").trim();
    const email = cleanEmail(request.data?.email);
    const role = String(request.data?.role || "member");
    if (!projectId || projectId.length > 128) {
      throw new HttpsError("invalid-argument", "A valid project is required.");
    }
    if (!["admin", "member", "viewer"].includes(role)) {
      throw new HttpsError("invalid-argument", "That project role cannot be invited.");
    }
    if (email === actor.email) {
      throw new HttpsError("invalid-argument", "You cannot invite your own email address.");
    }

    const projectRef = db.doc(`projects/${projectId}`);
    const inviteRef = projectRef.collection("invites").doc(email);
    const limitRef = db.doc(`inviteLimits/${actor.uid}`);
    const project = await db.runTransaction(async tx => {
      const [snap, limitSnap] = await Promise.all([tx.get(projectRef), tx.get(limitRef)]);
      if (!snap.exists) throw new HttpsError("not-found", "Project not found.");
      const data = snap.data();
      if (!["owner", "admin"].includes(data.roles?.[actor.uid])) {
        throw new HttpsError("permission-denied", "Only a project owner or admin can invite people.");
      }
      if (data.memberUids?.includes(actor.uid) !== true) {
        throw new HttpsError("permission-denied", "You are not an active project member.");
      }
      const now = Date.now();
      const limit = limitSnap.exists ? limitSnap.data() : {};
      const windowStart = Number(limit.windowStart || 0);
      const sentInWindow = Number(limit.sentInWindow || 0);
      const dayKey = new Date(now).toISOString().slice(0, 10);
      const sentToday = limit.dayKey === dayKey ? Number(limit.sentToday || 0) : 0;
      if (now - windowStart < 10 * 60 * 1000 && sentInWindow >= 10) {
        throw new HttpsError("resource-exhausted", "Please wait before sending more invitations.");
      }
      if (sentToday >= 50) {
        throw new HttpsError("resource-exhausted", "The daily invitation limit has been reached.");
      }
      tx.set(limitRef, {
        windowStart: now - windowStart >= 10 * 60 * 1000 ? now : windowStart,
        sentInWindow: now - windowStart >= 10 * 60 * 1000 ? 1 : sentInWindow + 1,
        dayKey, sentToday: sentToday + 1, updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });
      const projectName = String(data.name || "a project").replace(/[\\r\\n\\t]/g, " ").slice(0, 160);
      tx.set(inviteRef, {
        email, role, projectId, projectName,
        invitedBy: actor.uid, invitedByName: actor.name,
        createdAt: FieldValue.serverTimestamp(),
        deliveryStatus: "pending"
      });
      return { name: projectName };
    });

    try {
      const providerId = await sendInvitationEmail({
        email, projectName: project.name, inviterName: actor.name, role
      });
      await inviteRef.update({
        deliveryStatus: "sent",
        deliveryProvider: "resend",
        deliveryId: providerId,
        deliveredAt: FieldValue.serverTimestamp(),
        deliveryError: FieldValue.delete()
      });
      return { invitationCreated: true, emailSent: true };
    } catch (error) {
      await inviteRef.update({
        deliveryStatus: "failed",
        deliveryError: String(error.message || error).slice(0, 500),
        deliveryAttemptedAt: FieldValue.serverTimestamp()
      });
      return { invitationCreated: true, emailSent: false };
    }
  }
);

exports.acceptProjectInvitation = onCall(
  { region: REGION },
  async request => {
    const actor = requireVerifiedUser(request);
    const projectId = String(request.data?.projectId || "").trim();
    if (!projectId || projectId.length > 128) {
      throw new HttpsError("invalid-argument", "A valid project is required.");
    }
    const projectRef = db.doc(`projects/${projectId}`);
    const inviteRef = projectRef.collection("invites").doc(actor.email);

    await db.runTransaction(async tx => {
      const [projectSnap, inviteSnap] = await Promise.all([
        tx.get(projectRef), tx.get(inviteRef)
      ]);
      if (!projectSnap.exists || !inviteSnap.exists) {
        throw new HttpsError("not-found", "This invitation is no longer available.");
      }
      const project = projectSnap.data();
      const invite = inviteSnap.data();
      if (invite.email !== actor.email || invite.projectId !== projectId ||
          !["admin", "member", "viewer"].includes(invite.role)) {
        throw new HttpsError("permission-denied", "This invitation is invalid for this account.");
      }
      if (project.roles?.[actor.uid]) {
        tx.delete(inviteRef);
        return;
      }
      const roles = { ...(project.roles || {}), [actor.uid]: invite.role };
      const memberUids = Array.from(new Set([...(project.memberUids || []), actor.uid]));
      const memberInfo = {
        ...(project.memberInfo || {}),
        [actor.uid]: { name: actor.name, email: actor.email }
      };
      tx.update(projectRef, {
        roles, memberUids, memberInfo,
        updatedAt: FieldValue.serverTimestamp()
      });
      tx.delete(inviteRef);
    });
    return { accepted: true };
  }
);
