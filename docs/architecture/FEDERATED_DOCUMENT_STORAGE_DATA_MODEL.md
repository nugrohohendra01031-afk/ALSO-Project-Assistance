# ALSO Document Registry — Firestore Data Model

**Status:** Proposed schema contract  
**Related:** [Federated Document Storage Architecture](FEDERATED_DOCUMENT_STORAGE_ARCHITECTURE.md)

This defines the logical Firestore shape for the first document-storage implementation. It is a design contract, not a deployed schema. Keep collection and field names consistent across backend code, security rules, indexes, and tests.

## 1. Design principles

- Keep existing `projects/{projectId}`, membership roles, Authentication, chat, contacts, invitations, and reports intact.
- Use stable, opaque IDs for storage locations, folders, documents, revisions, and upload sessions.
- Store metadata and provider-neutral object locators in Firestore, never file bytes.
- Never store signed URLs, access keys, secret keys, or plaintext provider credentials in Firestore.
- Keep revision records immutable after finalization except for controlled lifecycle metadata.
- Treat project membership as the primary authorization scope.

## 2. Proposed collections

### 2.1 Organizations

`organizations/{organizationId}`

| Field | Type | Purpose |
|---|---|---|
| name | string | Display name |
| ownerUid | string | Responsible ALSO account |
| memberUids | array<string> | Organization membership |
| defaultStorageLocationId | string | Default storage assignment |
| status | string | active / suspended |
| createdAt, updatedAt | timestamp | Audit timestamps |

Organization membership and project membership are distinct. Project membership does not automatically grant access to all organization resources.

### 2.2 Storage locations

`storageLocations/{storageLocationId}`

| Field | Type | Purpose |
|---|---|---|
| organizationId | string or null | Owning organization; null for ALSO-managed |
| provider | string | also-r2 / s3-compatible / customer-gateway |
| displayName | string | UI label |
| ownership | string | also-managed / organization-managed |
| credentialRef | string or null | Reference to backend secret store; never the secret |
| providerConfig | map | Non-secret configuration only |
| status | string | pending / active / degraded / suspended |
| createdAt, updatedAt | timestamp | Audit timestamps |

Only trusted backend services may create or modify provider configuration. Browser clients must not read secret references or provider internals unless a deliberate safe projection is exposed.

### 2.3 Project storage assignment

The existing project document may gain:

`projects/{projectId}.storageLocationId`

Resolution order: explicit project assignment; otherwise owning organization's default; otherwise configured ALSO-managed default. Assignment changes require a privileged operation and audit event.

### 2.4 Document folders

`projects/{projectId}/documentFolders/{folderId}`

| Field | Type | Purpose |
|---|---|---|
| name | string | Folder display name |
| parentFolderId | string or null | Parent folder; null means project root |
| pathLabel | string | Optional display-only denormalized path |
| createdBy | string | Creator UID |
| createdAt, updatedAt | timestamp | Audit timestamps |
| deletedAt | timestamp or null | Soft deletion |

Folder hierarchy must be validated server-side. Reject self-parenting and cycles. Never authorize using a client-provided path string.

### 2.5 Logical documents

`projects/{projectId}/documents/{documentId}`

| Field | Type | Purpose |
|---|---|---|
| title | string | User-visible title |
| originalFileName | string | Original filename, display only |
| folderId | string or null | Parent folder |
| storageLocationId | string | Resolved storage location |
| currentRevisionId | string or null | Current available revision |
| status | string | pending / available / quarantined / deleted |
| createdBy | string | Creator UID |
| createdAt, updatedAt | timestamp | Audit timestamps |
| deletedAt | timestamp or null | Soft-delete timestamp |

Titles and filenames are untrusted display values and must be escaped in the UI.

### 2.6 Immutable revisions

`projects/{projectId}/documents/{documentId}/revisions/{revisionId}`

| Field | Type | Purpose |
|---|---|---|
| revisionNumber | integer | Monotonic display revision |
| originalFileName | string | Filename for this revision |
| mediaType | string | Server-validated media type |
| sizeBytes | integer | Verified byte count |
| checksumAlgorithm | string | e.g. SHA-256 when available |
| checksum | string | Verified checksum |
| provider | string | Provider adapter key |
| objectKey | string | Opaque provider object key |
| storageLocationId | string | Physical storage assignment |
| status | string | pending / available / quarantined / failed |
| uploadedBy | string | Uploader UID |
| createdAt | timestamp | Revision creation time |
| finalizedAt | timestamp or null | Provider verification time |

The backend alone writes authoritative provider, object-key, checksum, byte-size, status, and finalization fields. Browser clients must not update these fields directly.

### 2.7 Upload sessions

`uploadSessions/{uploadSessionId}`

| Field | Type | Purpose |
|---|---|---|
| projectId, documentId, revisionId | string | Target record references |
| storageLocationId | string | Resolved provider location |
| objectKey | string | Reserved opaque object key |
| initiatedBy | string | Firebase UID |
| expectedSizeBytes | integer | Client declaration, later verified |
| expectedMediaType | string | Client declaration, later validated |
| status | string | initiated / uploading / finalizing / completed / failed / expired |
| expiresAt | timestamp | Authorization/session expiry |
| createdAt, updatedAt | timestamp | Lifecycle timestamps |

Upload sessions are backend-owned. Do not expose session secrets or signed URLs in readable Firestore documents.

### 2.8 Audit events

`projects/{projectId}/documentEvents/{eventId}`

| Field | Type | Purpose |
|---|---|---|
| documentId | string | Affected document |
| revisionId | string or null | Affected revision |
| actorUid | string | Actor |
| action | string | upload_initiated / upload_finalized / download_authorized / renamed / moved / soft_deleted / restored |
| occurredAt | timestamp | Event time |
| details | map | Minimal non-secret details |

Audit events are append-only through trusted backend operations. Never record signed URLs, credentials, authorization headers, or file contents.

## 3. Client-readable versus backend-owned data

The browser may read a safe document/folder projection for projects in which the user is a member. All writes that affect storage state pass through the trusted backend.

| Operation | Browser direct Firestore write | Trusted backend |
|---|---:|---:|
| List authorized documents | Read only | Optional API projection |
| Create upload session | No | Yes |
| Set object key/provider | No | Yes |
| Mark revision available | No | Yes |
| Create revision | No | Yes |
| Request download | No direct provider access | Yes |
| Rename/move document | No (initial implementation) | Yes |
| Soft-delete/restore | No | Yes |
| Change storage assignment | No | Yes |
| Append audit event | No | Yes |

## 4. Firestore security-rule requirements

Rules must be added only after emulator tests exist. Intended policy:

- Project members may read document and folder metadata within their project, subject to future document-level restrictions.
- Viewers are read-only.
- Members may upload only if the product permission policy explicitly allows it.
- Only owner/admin may change project storage assignment or administer organization storage.
- Browser clients cannot write authoritative revision storage fields, upload-session state, provider configuration, or audit events.
- No public reads or writes.
- No client listing of storage credentials or secret references.
- Every rule verifies membership against the existing project membership model.

Do not ship permissive wildcard rules. Firestore rules are not filters; query patterns must satisfy authorization predicates.

## 5. Index and query considerations

Likely initial queries:

- Project folders ordered by name.
- Project documents filtered by folder and ordered by updatedAt.
- Document revisions ordered by revisionNumber descending.
- Document events filtered by documentId and ordered by occurredAt descending.

Add only indexes required by actual query shapes and emulator tests. Avoid broad collection-group queries until needed.

## 6. Retention and deletion

Soft deletion changes metadata state and writes an audit event. It does not immediately delete the object. Physical deletion requires a separate retention/purge job verifying:

- document is soft-deleted;
- retention period has elapsed;
- no legal hold or project policy blocks deletion;
- no active upload/finalization references the object;
- object key belongs to the expected storage location.

The first release must not implement irreversible deletion from the browser.
