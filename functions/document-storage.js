const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const {getFirestore, FieldValue} = require("firebase-admin/firestore");
const {randomUUID} = require("node:crypto");
const {S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand} = require("@aws-sdk/client-s3");
const {getSignedUrl} = require("@aws-sdk/s3-request-presigner");

const R2_ACCOUNT_ID = defineSecret("R2_ACCOUNT_ID");
const R2_ACCESS_KEY_ID = defineSecret("R2_ACCESS_KEY_ID");
const R2_SECRET_ACCESS_KEY = defineSecret("R2_SECRET_ACCESS_KEY");
const R2_BUCKET_NAME = "also-project-documents";
const REGION = "asia-southeast2";
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "application/pdf", "image/jpeg", "image/png", "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/msword", "application/vnd.ms-excel", "application/vnd.ms-powerpoint"
]);

function storageClient() {
  return new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID.value()}.r2.cloudflarestorage.com`,
    credentials: {accessKeyId: R2_ACCESS_KEY_ID.value(), secretAccessKey: R2_SECRET_ACCESS_KEY.value()}
  });
}

function requireVerifiedUser(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to access project documents.");
  if (request.auth.token.email_verified !== true) {
    throw new HttpsError("failed-precondition", "Verify your email before accessing project documents.");
  }
  return request.auth.uid;
}

async function projectAccess(projectId, uid, write = false) {
  if (!projectId || typeof projectId !== "string" || projectId.length > 128) {
    throw new HttpsError("invalid-argument", "Invalid project.");
  }
  const db = getFirestore();
  const snap = await db.doc(`projects/${projectId}`).get();
  if (!snap.exists) throw new HttpsError("not-found", "Project not found.");
  const project = snap.data();
  const role = project.roles?.[uid] || "";
  if (!project.memberUids?.includes(uid) || !["owner", "admin", "member", "viewer"].includes(role)) {
    throw new HttpsError("permission-denied", "You are not a member of this project.");
  }
  if (write && !["owner", "admin", "member"].includes(role)) {
    throw new HttpsError("permission-denied", "Your project role cannot upload documents.");
  }
  return {db, role};
}

const secrets = [R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY];

exports.createDocumentUploadIntent = onCall({region: REGION, secrets, cors: true}, async request => {
  const uid = requireVerifiedUser(request);
  const projectId = String(request.data?.projectId || "");
  const fileName = String(request.data?.fileName || "").trim();
  const mediaType = String(request.data?.mediaType || "").toLowerCase();
  const sizeBytes = Number(request.data?.sizeBytes);
  if (!fileName || fileName.length > 240 || /[\\/\u0000-\u001f]/.test(fileName)) {
    throw new HttpsError("invalid-argument", "Invalid file name.");
  }
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > MAX_FILE_BYTES) {
    throw new HttpsError("invalid-argument", "File must be between 1 byte and 25 MB.");
  }
  if (!ALLOWED_TYPES.has(mediaType)) throw new HttpsError("invalid-argument", "This file type is not supported.");
  const {db} = await projectAccess(projectId, uid, true);
  const documentId = randomUUID();
  const revisionId = randomUUID();
  const sessionId = randomUUID();
  const objectKey = `projects/${projectId}/documents/${documentId}/revisions/${revisionId}/${randomUUID()}`;
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const sessionRef = db.doc(`projects/${projectId}/uploadSessions/${sessionId}`);
  await sessionRef.create({
    uid, projectId, documentId, revisionId, objectKey, fileName, mediaType, sizeBytes,
    status: "pending", expiresAt: new Date(expiresAt), createdAt: FieldValue.serverTimestamp()
  });
  const uploadUrl = await getSignedUrl(storageClient(), new PutObjectCommand({
    Bucket: R2_BUCKET_NAME, Key: objectKey, ContentType: mediaType
  }), {expiresIn: 600});
  return {sessionId, documentId, revisionId, uploadUrl, method: "PUT",
    headers: {"Content-Type": mediaType}, expiresAt: new Date(expiresAt).toISOString()};
});

exports.finalizeDocumentUpload = onCall({region: REGION, secrets, cors: true}, async request => {
  const uid = requireVerifiedUser(request);
  const projectId = String(request.data?.projectId || "");
  const sessionId = String(request.data?.sessionId || "");
  if (!sessionId) throw new HttpsError("invalid-argument", "Upload session is required.");
  const {db} = await projectAccess(projectId, uid, true);
  const sessionRef = db.doc(`projects/${projectId}/uploadSessions/${sessionId}`);
  const sessionSnap = await sessionRef.get();
  if (!sessionSnap.exists) throw new HttpsError("not-found", "Upload session not found.");
  const session = sessionSnap.data();
  if (session.uid !== uid) throw new HttpsError("permission-denied", "This upload session belongs to another user.");
  if (session.status === "complete") return {ok: true, documentId: session.documentId, revisionId: session.revisionId};
  if (session.status !== "pending" || session.expiresAt.toMillis() < Date.now()) {
    throw new HttpsError("deadline-exceeded", "Upload session has expired.");
  }

  let head;
  try {
    head = await storageClient().send(new HeadObjectCommand({Bucket: R2_BUCKET_NAME, Key: session.objectKey}));
  } catch (error) {
    throw new HttpsError("failed-precondition", "Uploaded file could not be verified in storage.");
  }
  if (Number(head.ContentLength) !== session.sizeBytes || head.ContentType !== session.mediaType) {
    await sessionRef.update({status: "rejected", updatedAt: FieldValue.serverTimestamp()});
    throw new HttpsError("failed-precondition", "Uploaded file does not match the declared size or type.");
  }

  const docRef = db.doc(`projects/${projectId}/documents/${session.documentId}`);
  const revisionRef = docRef.collection("revisions").doc(session.revisionId);
  const privateStorageRef = db.doc(`projects/${projectId}/documentStorage/${session.revisionId}`);
  await db.runTransaction(async tx => {
    const freshSession = await tx.get(sessionRef);
    if (!freshSession.exists) throw new HttpsError("not-found", "Upload session not found.");
    const current = freshSession.data();
    if (current.uid !== uid) throw new HttpsError("permission-denied", "This upload session belongs to another user.");
    if (current.status === "complete") return;
    if (current.status !== "pending" || current.expiresAt.toMillis() < Date.now()) {
      throw new HttpsError("aborted", "Upload session is no longer active.");
    }
    tx.create(docRef, {
      fileName: current.fileName, mediaType: current.mediaType, sizeBytes: current.sizeBytes,
      currentRevisionId: current.revisionId, status: "available", createdBy: uid,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(revisionRef, {
      fileName: current.fileName, mediaType: current.mediaType, sizeBytes: current.sizeBytes,
      status: "available", createdBy: uid, createdAt: FieldValue.serverTimestamp()
    });
    tx.create(privateStorageRef, {objectKey: current.objectKey, createdAt: FieldValue.serverTimestamp()});
    tx.update(sessionRef, {status: "complete", completedAt: FieldValue.serverTimestamp()});
  });
  return {ok: true, documentId: session.documentId, revisionId: session.revisionId};
});

exports.createDocumentDownloadIntent = onCall({region: REGION, secrets, cors: true}, async request => {
  const uid = requireVerifiedUser(request);
  const projectId = String(request.data?.projectId || "");
  const documentId = String(request.data?.documentId || "");
  const revisionId = String(request.data?.revisionId || "");
  if (!documentId || !revisionId) throw new HttpsError("invalid-argument", "Document and revision are required.");
  const {db} = await projectAccess(projectId, uid, false);
  const revisionRef = db.doc(`projects/${projectId}/documents/${documentId}/revisions/${revisionId}`);
  const privateStorageRef = db.doc(`projects/${projectId}/documentStorage/${revisionId}`);
  const [revisionSnap, storageSnap] = await Promise.all([revisionRef.get(), privateStorageRef.get()]);
  if (!revisionSnap.exists || revisionSnap.data().status !== "available" || !storageSnap.exists) {
    throw new HttpsError("not-found", "Document revision is not available.");
  }
  const revision = revisionSnap.data();
  const url = await getSignedUrl(storageClient(), new GetObjectCommand({
    Bucket: R2_BUCKET_NAME, Key: storageSnap.data().objectKey,
    ResponseContentType: revision.mediaType,
    ResponseContentDisposition: `attachment; filename="${String(revision.fileName).replace(/["\\r\\n]/g, "_")}"`
  }), {expiresIn: 300});
  return {url, fileName: revision.fileName, mediaType: revision.mediaType,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString()};
});
