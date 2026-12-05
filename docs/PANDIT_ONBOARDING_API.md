# Pandit onboarding API

All endpoints require a dedicated Pandit or Admin audience session. Do not accept a user-supplied user ID as the acting identity.

## Pandit endpoints
- `GET /api/v1/pandit/application` — read the signed-in Pandit's application.
- `POST /api/v1/pandit/application` — submit/update application data while status is `applied` or `rejected`.
- Identity is derived from the authenticated Pandit session; another profile cannot be selected by request payload.

## Pandit availability endpoints
- `GET /api/v1/pandit/availability` — read the signed-in Pandit's weekly slots.
- `PUT /api/v1/pandit/availability` with `{ "items": [{ "weekday": 1, "startTime": "09:00", "endTime": "17:00" }] }` — replace the complete weekly schedule. Weekday uses 0=Sunday through 6=Saturday; times are 24-hour `HH:MM` in `Asia/Kolkata`. Overlapping slots and invalid times are rejected. An empty list clears all slots. Every update is audit logged.

## Admin / Reviewer endpoints
Require Admin audience and `pandits:manage` permission:
- `GET /api/v1/admin/pandits?status=applied`
- `GET /api/v1/admin/pandits/:id`
- `PATCH /api/v1/admin/pandits/:id/verification` with `{ "status": "under_review" | "verified" | "active" | "suspended" | "rejected", "reason": "..." }`
- `PATCH /api/v1/admin/pandits/:id/documents/:documentId/review` with `{ "status": "approved" | "rejected", "reason": "..." }`; only pending documents belonging to that Pandit application can be reviewed. A trusted scanner must first set `scan_status=clean`; rejection requires a reason and every decision is audit logged.

Allowed transitions are enforced server-side and every transition writes an immutable event and audit record. Rejection requires a reason. Verification/activation is blocked until at least one qualification document is approved. Phase 1 does not require an identity-document copy.

## External document requests (Phase 1)

Additional non-sensitive documents requested by the verification team are tracked as metadata only; email attachments are not stored in this application. Admin endpoints require `pandits:manage`:
- `GET /api/v1/admin/pandits/:id/external-document-requests`
- `POST /api/v1/admin/pandits/:id/external-document-requests` with `{ "documentLabel": "Additional experience certificate", "requestNote": "..." }`
- `PATCH /api/v1/admin/pandits/:id/external-document-requests/:requestId` with `{ "status": "received" | "under_review" | "approved" | "rejected", "reviewNote": "..." }`

Tracked statuses are `email_requested`, `received`, `under_review`, `approved`, and `rejected`. Status transitions are enforced and audit logged. Aadhaar, PAN, bank details, passwords, OTPs, or other highly sensitive identity/financial information are blocked from ordinary-email requests; establish a dedicated secure collection channel if legally necessary. This tracking workflow does not receive, upload, or store attachments.

## Important limitations
This API does not yet implement account self-registration/OTP, private object-storage upload, the trusted scanner integration that marks files clean/infected, authenticated document download, or customer booking availability. Pandit weekly availability settings are implemented, but they do not create or accept bookings. The Admin portal now exposes pending document approve/reject actions for document records already present in the database; this is not a substitute for secure file upload, content inspection or malware scanning. Do not create public Pandit profiles or accept bookings based solely on an application. Document metadata is never returned with storage keys; the detailed admin response returns review metadata only. Secure private object-storage upload, file inspection/scanning and short-lived authenticated downloads must be completed before accepting real identity documents.
