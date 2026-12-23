# ALSO Federated Document Storage Architecture

**Status:** Proposed architecture baseline (Phase 1)  
**Date:** 2026-12-22  
**Scope:** ALSO Project Assistant web application  
**Decision:** Preserve Firebase as the control plane; introduce a provider-independent document registry and a storage adapter boundary.

## 1. Executive decision

ALSO will separate **document control** from **binary file storage**.

- The control plane owns identity, organizations, project membership, document metadata, revision history, permissions, audit events, storage-provider configuration references, and lifecycle state.
- A storage provider owns the physical bytes.
- The browser never receives storage-provider credentials.
- All upload and download authorization is issued by a trusted backend after verifying the user's Firebase identity and current project permissions.
- A document has a stable ALSO document ID independent of its bucket, provider, object key, or physical location.

The first managed provider is planned to be **Cloudflare R2**, accessed through a backend adapter. R2 is an implementation choice, not a dependency of the document domain model. Future adapters may support other S3-compatible services and customer-controlled storage.

## 2. Existing application baseline inspected

The current repository uses:

- Firebase Authentication for sign-in.
- Cloud Firestore for project, contact, membership, chat, invitation, and report data.
- Firebase Hosting for the static web application.
- `assets/js/also-data.js` as the shared Firestore data module.
- `firestore.rules` as the existing authorization boundary.
- `project-workspace-prototype.html` as the current workspace UI.

The current workspace's document area is a prototype. Its local IndexedDB document store is browser-local and does not upload the original file to a server. The existing Firestore rules do not yet define a production document registry or storage authorization model.

**Preservation constraint:** Do not replace Firebase Authentication, migrate existing project/chat data, or rewrite the project workspace as part of the first storage milestone.

## 3. Logical architecture

```text
ALSO Web Client
  | Firebase ID token
  v
ALSO Document API / Storage Gateway (trusted backend)
  |-- Verify Firebase identity
  |-- Resolve project membership and role
  |-- Check document policy, quota and storage assignment
  |-- Create upload/download authorization
  |-- Verify uploaded object before finalizing metadata
  |
  +---- Firestore control plane
  |       organizations / projects / memberships
  |       storageLocations / documentFolders
  |       documents / documentRevisions
  |       documentEvents / uploadSessions
  |
  +---- Storage Provider Adapter
          |-- R2 adapter (first managed provider)
          |-- S3-compatible adapter (future)
          |-- Customer-managed gateway (future)
```

The browser transfers file bytes directly to the selected storage provider using short-lived, narrowly scoped authorization. The gateway handles authorization and metadata transitions; it should not proxy large file bodies unless a future provider requires it.

## 4. Domain boundaries

### 4.1 Control plane (Firestore)

Firestore stores metadata and authorization state, not document binary content:

- Organization and project ownership relationships.
- Storage-location assignment and provider type.
- Folder hierarchy and document identity.
- Current revision pointer and immutable revision records.
- Original filename, media type, byte size, checksum, and timestamps.
- Lifecycle state (pending, available, quarantined, deleted).
- Audit events and upload-session state.

Do not store public download URLs, presigned URLs, access keys, secret keys, or provider credentials in Firestore documents.

### 4.2 Data plane (provider storage)

The provider stores binary objects under opaque, server-generated object keys. Do not construct object keys directly from a user-supplied filename or folder label.

A suggested key shape is:

`org/{organizationId}/project/{projectId}/document/{documentId}/revision/{revisionId}/{randomObjectId}`

The key is an internal locator, not an authorization token. Bucket names and provider credentials remain server-side.

## 5. Storage assignment and federation

A project resolves its storage location using an explicit assignment:

1. Project-level assignment, if configured.
2. Otherwise the owning organization's default storage location.
3. Otherwise an ALSO-managed default location, if the product policy permits it.

The resolver must return a storage-location ID and provider adapter. It must not silently move a document between providers.

**Initial release:** Only ALSO-managed R2 storage is enabled. The schema and adapter interface reserve provider-neutral fields for future customer-managed storage, but BYOS configuration, credential onboarding, network connectivity, and provider-specific validation are not part of the first release.

Customer-managed storage will require an explicit connectivity and credential model. Secrets must be stored in a dedicated secret manager or encrypted secret store, never as plaintext Firestore fields. A customer gateway may be required for private network/NAS locations.

## 6. Authorization model

The backend must independently enforce all of the following before issuing upload or download authorization:

- Firebase ID token is valid, unexpired, and belongs to the expected Firebase project.
- Account is eligible under the existing ALSO authentication policy.
- User is a current member of the target project.
- Role permits the requested operation.
- Document/folder is within that project and its assigned storage location.
- Requested revision and lifecycle state permit the operation.
- File size, allowed media type, quota, and rate limits are satisfied.

Initial role policy (subject to product confirmation):

| Role | Browse/download | Upload/create revision | Rename/move | Delete |
|---|---:|---:|---:|---:|
| Owner | Yes | Yes | Yes | Yes |
| Admin | Yes | Yes | Yes | Yes |
| Member | Yes | Yes | Yes | Policy-controlled |
| Viewer | Yes | No | No | No |

Do not rely on client-side visibility or Firestore UI checks as the sole security boundary. Storage authorization must be checked by the trusted backend at the moment of each operation.

## 7. Upload lifecycle and consistency

Use a two-phase upload protocol so Firestore never advertises an object as available before the provider confirms it exists.

1. **Initiate:** Client requests upload for a project/folder and supplies intended filename, media type, and byte size.
2. **Authorize:** Gateway verifies identity, project role, storage assignment, quotas, and policy.
3. **Reserve:** Gateway creates an upload-session record and a pending document/revision record with opaque IDs and object key.
4. **Transfer:** Gateway returns a short-lived, single-object upload authorization. Client uploads directly to provider.
5. **Finalize:** Client calls finalize. Gateway performs provider-side HEAD/stat verification, checks actual size and available checksum metadata, then atomically marks the revision/document available and writes an audit event.
6. **Failure/expiry:** Expired or failed sessions remain non-visible and are cleaned up by a scheduled reconciliation process. Orphaned provider objects are deleted only after a grace period and a metadata cross-check.

Never treat a successful browser PUT response alone as proof that a document is committed.

For the first release, implement single-request uploads within a conservative configurable size limit. Multipart/resumable uploads are a later enhancement and must have explicit abort and cleanup handling.

## 8. Download lifecycle

1. Client requests a document/revision download.
2. Gateway verifies current membership and read permission.
3. Gateway resolves the authoritative revision and storage location.
4. Gateway issues a short-lived download URL for that exact object, with safe response headers and a server-controlled expiry.
5. Every URL is temporary. Persistent document links in ALSO must point to the ALSO document route, not directly to provider URLs.

Use attachment disposition by default for untrusted file types. Inline preview must use an explicit safe allow-list and suitable content-security controls.

## 9. Revisions and immutability

- A document is a logical record with a stable document ID.
- Every upload creates a new immutable revision ID and a new object key.
- The current revision pointer changes only after successful finalization.
- Previous revisions remain addressable subject to retention and permissions.
- A revision's file bytes must never be overwritten in place.
- Rename and folder move operations update metadata; they do not require renaming the physical object key.
- Deletion should initially be a soft-delete/tombstone operation with an auditable retention workflow. Physical purge is a separate privileged process.

## 10. Reliability, security and operations

Required controls before production launch:

- Short-lived, narrowly scoped signed requests.
- Strict CORS allow-list for ALSO application origins.
- Server-side MIME allow-list and file-size limits; do not trust filename extensions.
- Malware scanning/quarantine integration before broad download availability (can be staged, but unscanned files must have a clear restricted state).
- Rate limiting and per-organization/project quotas.
- Checksum capture and provider-side object verification.
- Audit records for upload, finalize, download authorization, rename, move, delete, restore, and administrative storage changes.
- Scheduled reconciliation for expired upload sessions and orphan objects.
- Provider outage handling and clear UI states.
- Backup/retention and recovery policy documented before production use.
- Secrets kept outside source control, browser bundles, Firestore, and logs.

## 11. Cost and hosting boundary

R2 is selected as the first managed object-storage target because it separates binary storage from Firebase Hosting and Firestore. This does **not** mean the entire application becomes independent of hosting or network limits: authentication, metadata reads/writes, API requests, and user bandwidth still have costs and operational limits.

Before enabling production uploads, confirm current provider pricing, account limits, region/latency implications, egress policy, lifecycle policy, and backup requirements from the provider's current documentation. Do not hard-code pricing assumptions into the application.

## 12. Implementation sequence

1. **Foundation (this change):** architecture, schema contract, API contract, security and acceptance criteria.
2. **R2 vertical slice:** backend gateway, R2 adapter, upload initiation/transfer/finalize, download authorization.
3. **Firestore integration:** secure rules and metadata access patterns; no client ability to forge storage state.
4. **Workspace integration:** replace IndexedDB-only document prototype with the real document registry while preserving existing UI conventions.
5. **Operational hardening:** quotas, reconciliation, scanning/quarantine, audit review, monitoring and recovery.
6. **Federation expansion:** S3-compatible and customer-managed adapters after the managed provider flow is stable.

## 13. Explicit non-goals for the first milestone

- No migration of existing project/chat/authentication data.
- No immediate deployment or production bucket creation.
- No broad BYOS launch.
- No real-time collaborative PDF markup in this storage milestone.
- No automatic migration of existing browser-local prototype records.
- No changes to the production Firebase project or current deployment workflow.

## 14. Decision log

| ID | Decision | Status |
|---|---|---|
| ARCH-01 | Firebase remains the existing control plane | Proposed |
| ARCH-02 | Document identity is independent of physical storage | Proposed |
| ARCH-03 | Cloudflare R2 is the first managed storage adapter | Proposed |
| ARCH-04 | Browser uploads directly using short-lived authorization | Proposed |
| ARCH-05 | Project storage overrides organization default | Proposed |
| ARCH-06 | BYOS is schema/adapter-ready but deferred | Proposed |
| ARCH-07 | Revisions use immutable object keys | Proposed |

These decisions are documented as the implementation baseline for review; they do not imply that storage infrastructure has been provisioned or deployed.
