# ALSO Document Storage API Contract and Acceptance Criteria

**Status:** Proposed implementation contract  
**Related:** [Architecture](FEDERATED_DOCUMENT_STORAGE_ARCHITECTURE.md) · [Data Model](FEDERATED_DOCUMENT_STORAGE_DATA_MODEL.md)

## 1. API boundary

The first backend may be a Cloudflare Worker with a provider adapter. It must validate Firebase ID tokens and enforce current project permissions before every operation. Runtime/package choices are implementation details; the security contract is mandatory.

All endpoints require HTTPS and a Firebase ID token in the Authorization header. Verify token signature, issuer, audience, expiry, and verified-account policy. Never trust a UID, role, project membership, storage-location ID, or object key supplied by the browser without independently resolving it.

## 2. Initial endpoints

### POST /v1/projects/{projectId}/documents/upload-intents

Request:

```json
{
  "folderId": null,
  "title": "Structural Drawing",
  "fileName": "S-101-Foundation.pdf",
  "mediaType": "application/pdf",
  "sizeBytes": 2481000
}
```

Response:

```json
{
  "uploadSessionId": "opaque-id",
  "documentId": "opaque-id",
  "revisionId": "opaque-id",
  "upload": {
    "method": "PUT",
    "url": "short-lived-provider-authorized-url",
    "headers": {
      "Content-Type": "application/pdf"
    },
    "expiresAt": "ISO-8601 timestamp"
  }
}
```

The URL and headers are transient credentials. Do not persist them in Firestore, local storage, analytics, logs, or error telemetry. The server selects the storage location and generates the object key.

### POST /v1/upload-sessions/{uploadSessionId}/finalize

Request:

```json
{
  "etag": "provider-response-etag-if-applicable"
}
```

The backend performs provider-side object verification. A browser-supplied ETag is advisory only and never proof of integrity. On success, return document ID, revision ID, verified byte count, and final status. On failure, keep the document non-available and record a safe error state.

### POST /v1/projects/{projectId}/documents/{documentId}/revisions/{revisionId}/download-intent

Response:

```json
{
  "url": "short-lived-provider-authorized-url",
  "expiresAt": "ISO-8601 timestamp",
  "fileName": "S-101-Foundation.pdf",
  "mediaType": "application/pdf"
}
```

Verify the requested revision belongs to the document and project and is in a downloadable state.

### GET /v1/projects/{projectId}/documents

Returns only the metadata projection readable by the current user. Pagination must be cursor-based. Do not return provider credentials or signed URLs.

### POST /v1/projects/{projectId}/documents/{documentId}/rename

Rename changes display metadata only. It must not change the provider object key.

### POST /v1/projects/{projectId}/documents/{documentId}/move

Move changes folder relationship after validating that the destination folder belongs to the same project and is not deleted.

Deletion, restore, storage reassignment, and organization BYOS administration are deferred until the first upload/download vertical slice is secure.

## 3. Provider adapter contract

The application domain depends on a small provider-neutral interface, not R2-specific SDK calls.

Conceptual operations:

- `createUploadAuthorization(objectKey, constraints, expiry)`
- `inspectObject(objectKey)`
- `createDownloadAuthorization(objectKey, responseHeaders, expiry)`
- `deleteObject(objectKey)`
- `healthCheck()`

The adapter must not decide application permissions. Authorization belongs to the document service before provider methods are called.

R2 is the first implementation. S3-compatible adapters may implement the same interface later. Provider-specific metadata must not leak into the core document model unless stored in an explicitly namespaced optional map.

## 4. Error contract

Return stable machine-readable codes and safe messages:

- `UNAUTHENTICATED` — missing or invalid token.
- `EMAIL_NOT_VERIFIED` — account fails existing verified-user policy.
- `PROJECT_NOT_FOUND` — project does not exist.
- `PROJECT_ACCESS_DENIED` — user is not a project member.
- `DOCUMENT_PERMISSION_DENIED` — role cannot perform operation.
- `STORAGE_NOT_CONFIGURED` — no active storage assignment.
- `FILE_TOO_LARGE` — size exceeds configured limit.
- `MEDIA_TYPE_NOT_ALLOWED` — type rejected by policy.
- `QUOTA_EXCEEDED` — storage quota exceeded.
- `UPLOAD_SESSION_EXPIRED` — session is no longer valid.
- `OBJECT_VERIFICATION_FAILED` — provider-side verification failed.
- `DOCUMENT_NOT_AVAILABLE` — revision is not downloadable.
- `PROVIDER_UNAVAILABLE` — storage provider is unavailable.

Do not return raw provider errors, credentials, signed URLs, or stack traces to clients.

## 5. Security acceptance criteria

- [ ] Invalid, expired, wrong-audience, or wrong-issuer Firebase tokens are rejected.
- [ ] A non-member cannot create an upload intent or obtain a download URL.
- [ ] A viewer cannot upload or create a revision.
- [ ] A user cannot change projectId, documentId, revisionId, storageLocationId, or objectKey to access another project.
- [ ] A client cannot mark an upload as finalized by writing Firestore directly.
- [ ] Signed upload authorization is limited to one opaque object key and short expiry.
- [ ] Signed download authorization is limited to one object and short expiry.
- [ ] CORS permits only configured ALSO origins; CORS is not authentication.
- [ ] Filename, title, folder labels, and media type are validated and safely rendered.
- [ ] File size and quota are enforced by the backend, not only the browser.
- [ ] Provider credentials never appear in client bundles, Firestore, source control, or logs.
- [ ] Storage assignment is resolved server-side and cannot be overridden by request payload.
- [ ] Failed/expired uploads cannot appear as available documents.
- [ ] Reconciliation identifies stale sessions and orphaned objects without deleting active data.

## 6. Functional acceptance criteria for first vertical slice

- [ ] An authorized project member can open Documents and see server-backed metadata.
- [ ] An authorized uploader can select a file and initiate an upload.
- [ ] File bytes transfer directly from browser to R2 using temporary authorization.
- [ ] Finalization verifies the object and only then publishes the revision.
- [ ] A project member with read permission can request and download an available revision.
- [ ] Uploading to an existing logical document creates a new revision and does not overwrite old bytes.
- [ ] Refreshing or signing in on another device shows the same document registry.
- [ ] A failed upload remains visibly failed/pending and can be safely retried or expired.
- [ ] Existing authentication, project portfolio, membership, chat, invitation, and report flows continue to work.

## 7. Test strategy

Use Firebase Emulator Suite for Firestore rules and metadata lifecycle tests. Use a non-production R2 bucket for integration tests. Include:

- authorization matrix by role;
- cross-project ID substitution attempts;
- expired upload and download authorization;
- provider timeout and retry;
- incorrect size and content-type;
- duplicate finalize requests (idempotency);
- orphan object reconciliation;
- revision ordering and current-revision pointer;
- soft-delete and retention checks;
- mobile browser upload and download behavior.

No production deployment should occur until the security and functional acceptance criteria for the implemented scope pass.
