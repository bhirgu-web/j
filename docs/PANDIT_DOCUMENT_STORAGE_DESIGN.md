# Pandit verification document storage design

## Phase 1 collection policy (current)

Phase 1 portal collection is intentionally limited to registration and ordinary, non-sensitive supporting documents only (for example, a profile photograph or general qualification/supporting material when necessary). Do not enable broad identity/address/experience/other document upload categories merely because the underlying API supports them. The API allowlist and database constraint use only `qualification`, `general`, and `profile_photo`; ambiguous `other` and identity/address/experience categories are rejected.

Additional documents outside this limited scope may be requested by the verification team and tracked in Admin with `email_requested`, `received`, `under_review`, `approved`, or `rejected`. Ordinary email is not an appropriate channel for Aadhaar, PAN, bank details, passwords, OTPs, or other highly sensitive identity/financial information. If such information is legally necessary, establish a dedicated secure collection channel and retention policy first; prefer not to retain copies.

The existing R2/ClamAV upload implementation is a disabled technical baseline, not an approved Phase 1 document intake service. Keep every upload feature flag unset/false. No real documents may be uploaded until storage, scanner, retention, recovery, privacy and operational controls are separately approved and tested. A later expansion to broader portal uploads requires explicit review.

## Status

Provider decision: **Cloudflare R2 selected by the user for the Karma Phal Jyotish project**. This is an architecture decision only: no R2 account, bucket, credentials, endpoint, or external resource has been created or connected. Do not accept real identity, address, qualification, or experience documents until upload, scanning, private retrieval, retention, and deletion controls are implemented and tested.

This design is provider-neutral so the platform can move between development and production storage without changing business logic. It does not authorize creating a storage account or adding credentials.

## Security boundaries

- The API is the only authority for creating document records and authorizing access.
- Pandit identity comes from the authenticated Pandit session. Never accept a profile ID or owner ID from the browser as authority.
- Admin document review requires the Admin audience and `pandits:manage` permission.
- The storage bucket/container must be private. No public object ACLs, public listing, permanent public URLs, or storage credentials in browser code.
- Store opaque random object keys, not user filenames or predictable profile/document identifiers.
- Database rows contain metadata and state, never document bytes or provider secrets.
- Every upload, scan transition, review, download authorization, and deletion is audit logged without logging document contents or sensitive URL tokens.

## Proposed upload lifecycle

1. Pandit requests an upload intent for an allowed document type.
2. API checks the authenticated Pandit profile, allowed MIME/extension policy, maximum size (initial policy: 10 MiB), per-profile pending-upload limits, and rate limits.
3. API creates a pending document record and random object key. Upload authorization is short-lived and restricted to that one key and size/content constraints.
4. Browser uploads directly to private storage using the short-lived authorization, or streams through the API if the selected provider cannot enforce the required constraints.
5. API finalizes the upload only after verifying object existence, actual byte count, and server-observed content type. Browser-supplied MIME and filename are untrusted.
6. A trusted scanner reads the quarantined object. Until a clean result, the document is unavailable for review/download and cannot be approved.
7. Scanner writes a signed/authorized result against the exact document ID and object version/checksum. States: pending, scanning, clean, infected, scan_failed.
8. Admin may review only clean documents. Approval/rejection is owner-scoped to the application and audit logged.
9. Admin preview/download is authorized by API after role/permission and clean-state checks. Use a short-lived, single-purpose signed URL or API streaming; never expose a permanent storage URL.
10. Replacement creates a new object/version and new review; never silently overwrite an approved identity document.

## Data and state model

Keep the existing `pandit_verification_documents` metadata model, extending it with provider-neutral fields only when implementing:
- `storage_provider` (logical adapter identifier, not a secret)
- `object_version` or immutable object generation
- `sha256_checksum`
- `scan_started_at`, `scanned_at`, `scan_engine`, `scan_result_reference`
- `deleted_at`, `retention_until`
- upload intent expiry and finalization timestamp

Document states must be explicit and separate:
- Upload: intent_created -> uploaded -> finalized / expired / rejected
- Scan: pending -> scanning -> clean / infected / scan_failed
- Review: pending -> approved / rejected

Only `scan_status=clean` and a finalized immutable object can enter review. A scan failure is not a clean result. A rejected or infected file must never be downloadable through normal review endpoints.

## File validation

- Allowlist document types and MIME types; compare extension, declared MIME, and detected file signature.
- Reject double extensions, path separators, control characters, oversized files, empty files, malformed content, and unsupported formats.
- Generate server-side storage keys; retain a sanitized original filename only for display.
- Enforce upload size at the storage policy/API and again after upload.
- Quarantine files; do not parse/render them in the public website.
- Malware scanning is mandatory. Consider PDF/image content disarm and reconstruction where appropriate; never trust a browser-side scan.
- Apply per-user and per-IP upload throttles and maximum pending-document quotas.

## Access and privacy

- Pandits can see only metadata for their own documents and cannot read reviewer notes unless product policy explicitly allows it.
- Admin reviewers can see metadata and fetch a temporary preview only after authorization and clean scan.
- Super Admin access must be separately permissioned and audited; it is not implied by Admin UI access.
- Do not put identity documents in logs, analytics, email, or support notifications.
- Encrypt transport and provider-side storage; restrict service credentials to the required bucket/container and operations.
- Define retention, legal hold, account closure, and secure deletion policies before production. Keep minimal audit evidence without retaining the document itself longer than necessary.

## Provider adapter contract

Business services should depend on a small interface, not an SDK:
- `createUploadIntent(key, constraints, expiresAt)`
- `headObject(key)`
- `openReadStream(key, version)` or equivalent short-lived read authorization
- `deleteObject(key, version)`

A provider adapter is configured only in the private API runtime. The selected adapter target is Cloudflare R2 using its S3-compatible API. Before enabling it, create a dedicated R2 bucket for Karma Phal Jyotish only, keep public access disabled, configure a narrowly scoped API token, and supply the account endpoint and credentials only to the private API runtime. Never reuse Silku accounts, buckets, keys, or credentials. No account or bucket has been created by this change. Use environment variables `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_ENDPOINT`; never commit their values. Keep the adapter provider-neutral so AWS S3 migration remains possible. Configure lifecycle/retention and backups deliberately before production.

## Malware scanner decision still required

R2 does not provide malware scanning as part of object storage. The scanner provider/engine has not been selected or approved. Keep all uploads disabled until a scanner is chosen and integrated. Scanner must process quarantined objects, bind its verdict to the immutable object version/checksum, authenticate callbacks/results, and fail closed (`scan_failed` is never clean). Do not silently choose a scanner or enable a mock scanner in production.

## Malware scanner implementation baseline

The API now contains a provider-independent `MalwareScanner` contract and a ClamAV `INSTREAM` adapter at `apps/api/src/pandits/document-scanner.ts`. The adapter:
- streams bytes to a private ClamAV daemon over TCP (no file written to a public web directory);
- accepts only explicit `stream: OK` as clean and explicit `FOUND` as infected;
- fails closed when the daemon is not configured/unavailable, times out, returns an unknown response, or the stream exceeds the 10 MiB default limit;
- reads `CLAMAV_HOST` and `CLAMAV_PORT` only in the private API runtime; never place these settings in browser code.

Unit tests use a local fake TCP daemon and generated in-memory fixtures. They do not upload real documents or require an external scanner. The scanner is registered as an API provider but is not connected to any upload route or document state transition. **Document uploads remain disabled.**

Before enabling production scanning, provision and harden a dedicated ClamAV daemon (private network only, no public TCP exposure), keep virus definitions updated, monitor daemon health and signature age, set CPU/memory/timeout limits, and test with the standard harmless EICAR test fixture in a controlled environment. A clean verdict must be bound by the eventual orchestration layer to the immutable R2 object version and SHA-256 checksum. The adapter alone does not provide that binding or make uploads production-ready.

## R2 adapter and API-proxied upload lifecycle baseline

The API now has a native Node.js SigV4 R2 adapter at `apps/api/src/pandits/document-storage.ts`. It supports private object PUT, HEAD, GET stream and DELETE operations, uses HTTPS only, restricts keys to server-generated UUID paths under `pandit-documents/`, and binds each write to a SHA-256 payload hash plus server metadata. No AWS SDK dependency or browser-held R2 credential is required.

The document lifecycle service and Pandit API routes are implemented in:
- `apps/api/src/pandits/pandit-document.service.ts`
- `apps/api/src/pandits/pandit.controller.ts`

The Pandit portal proxy preserves the binary request stream (rather than converting it to text/JSON). The browser does **not** receive an R2 presigned URL. It sends the file to the authenticated API as `application/octet-stream`; the API reads a bounded stream (10 MiB maximum), checks the declared byte count, checks the actual PDF/JPEG/PNG/WebP file signature, computes SHA-256, and only then writes the bytes to the private R2 adapter. After writing, the API re-reads object metadata and requires exact size, content type and SHA-256 metadata matches before scanning the object back from storage. Unique UUID object keys are never overwritten; object version ID is retained when the provider returns one.

The flow creates a 15-minute one-use upload intent, allows at most five pending intents per Pandit, rate-limits intent creation to ten per Pandit per hour, and checks ownership/status/expiry before reading the request body. It caps the stream at the declared size (and 10 MiB), then locks and rechecks the intent before the one-time state transition. It moves the document through intent -> uploaded/scanning -> finalized. Scan outcomes are recorded separately as clean, infected or scan_failed. Review approval now additionally requires finalized + clean. Admin-only download is now available through an authenticated API route. It requires a finalized clean scan, verifies R2 HEAD metadata and the streamed bytes against the stored SHA-256 checksum and object version, returns the file as an attachment, and records an audit event. The Admin portal proxy streams binary responses without converting them to text. Infected and scan_failed documents cannot be downloaded.

**Safety gate:** all upload endpoints return service unavailable unless the private API environment explicitly sets `PANDIT_DOCUMENT_UPLOADS_ENABLED=true`. That flag is not configured in any runtime, and no R2 or ClamAV credentials are configured. Keep it unset. The adapter's real R2 network calls and scanner connection have not been exercised against provisioned services; CI uses fakes only. Do not enable real uploads until a scanner provider is explicitly approved, private R2 and scanner infrastructure are provisioned, and end-to-end security/recovery tests pass.

## Required tests before launch

- Cross-pandit upload/read/delete attempts are denied.
- Customer and unauthenticated roles cannot access document endpoints.
- Admin without `pandits:manage` cannot review or download.
- Expired upload intents, replayed finalization, wrong object key, mismatched size/type/checksum, and duplicate callbacks are rejected.
- Infected, unknown, pending, or scan_failed files cannot be reviewed or downloaded.
- Only clean, finalized, immutable documents can be approved.
- Concurrent review and state transitions are serialized.
- Signed download authorization expires and cannot be reused for another object.
- Deletion and retention jobs are idempotent and audited.
- No real document is used in CI; tests use generated fixtures and a fake storage/scanner adapter.

## Release gate

R2 is selected but not provisioned. Do not enable the upload UI or collect real identity documents until a dedicated private R2 bucket and least-privilege credentials are configured, a malware scanner is selected and integrated, all tests pass, privacy/retention policy is approved, and an operational incident/recovery procedure exists.

## Cleanup and crash-recovery baseline

A private worker hook, `PanditDocumentService.cleanupStaleUploads()`, now claims up to 100 cleanup candidates with PostgreSQL row locking and `SKIP LOCKED`:
- expired, never-uploaded intents become `expired`;
- uploads left in `uploaded/scanning` for more than 30 minutes are treated as interrupted, deleted from private storage, and become `rejected/scan_failed`;
- objects are HEAD-checked first and, when R2 returns a version ID, deletion targets that exact immutable version;
- a failed storage deletion remains `cleanup_pending` for a later retry;
- successful cleanup is audit logged.

Migration `0009_pandit_document_cleanup_recovery.sql` adds the durable `cleanup_pending` state and queue index. This is a callable worker/service hook only: **no cron, scheduler, public endpoint, or hosted worker has been configured**, so cleanup is not running automatically yet. A deployment must add a private scheduled worker and monitor retries before uploads can be enabled. A crash after a file is stored but before its object version is persisted is handled by HEAD-then-delete during recovery.

The upload safety gate now additionally requires `PANDIT_DOCUMENT_SCANNER_APPROVED=true`, as well as the scanner provider and upload feature flags. This prevents a ClamAV prototype from becoming the production scanner merely because its host variables exist. The user has not yet approved ClamAV as the production scanner.
