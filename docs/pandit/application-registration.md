# Pandit application registration

## Endpoint
- `POST /api/v1/pandit/applications`
- Requires an existing authenticated customer session (`kpf_session`).
- Body: `publicName` (2–120 characters), optional `bio` (up to 2,000 characters), optional `experienceYears` (integer 0–80).

## Workflow
- Creates one `pandit_profiles` row in `applied` status.
- Does not grant the `pandit` role.
- A second application for the same account returns conflict.
- Admin/reviewer decisions continue through the protected review endpoints.

## Privacy and remaining gates
- No identity documents or sensitive birth details are collected by this endpoint.
- Document upload, secure object storage, consent/retention policy, application edit/resubmission, notifications, and production integration tests remain separate launch work.
