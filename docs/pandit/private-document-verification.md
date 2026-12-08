# Pandit private document verification

## Storage boundary

Identity, address, qualification, and certification files are sensitive. Store binary files only in a private object-storage bucket. PostgreSQL stores metadata and an opaque, random object key; it must never store a public object URL or the document bytes.

The metadata migration enforces a 10 MiB per-file ceiling, an allowlist of PDF/JPEG/PNG/WebP content types, SHA-256 checksum format, malware-scan state, review state, and reviewer metadata. MIME type supplied by a browser is not trusted: the upload service must inspect file signatures and independently determine content type.

## Required upload/download flow

1. Authenticated applicant requests an upload intent for their own Pandit profile.
2. API checks ownership, application state, document type, count limits, and declared size/type.
3. API creates a random opaque object key and a short-lived, single-purpose upload URL to a private bucket. Never derive the key from a filename or user input.
4. Object storage rejects public ACLs. Upload uses strict size/content-type constraints and server-side encryption.
5. A trusted worker scans the uploaded object. Only `clean` files enter the reviewer queue; `pending`, `failed`, and `quarantined` files are inaccessible to reviewers.
6. A reviewer with explicit role permission requests access. API rechecks role and state, writes an access log, then issues a short-lived read URL or streams the object.
7. Review decision updates the document and Pandit application state transactionally and writes an audit event.

## Privacy and operational requirements

- Do not expose object keys, signed URLs, filenames, or document contents in general application logs.
- Do not include documents in ordinary Pandit pending-application list responses.
- Never allow public or customer roles to preview/download verification files.
- Log reviewer identity, action, reason, document ID, and timestamp; never log file contents.
- Define retention/deletion policy, data-subject request handling, backup encryption, and incident response before production.
- Apply per-user upload count limits and rate limits; verify checksums after upload.
- Use malware scanning and quarantine before reviewer access.
- No cloud provider is selected by this schema. No upload endpoint, signed URL, scanner, or document download endpoint is implemented by this PR.

## Launch gate

This is metadata and policy foundation only. Production document collection must remain disabled until a private storage provider, managed credentials, upload/download authorization, malware scanning, retention policy, and integration tests are in place.
