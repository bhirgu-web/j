# Pandit application review workflow

## API
- `GET /api/v1/admin/pandits/pending`: reviewer, admin, or super_admin.
- `POST /api/v1/admin/pandits/:profileId/approve`: admin or super_admin only.
- `POST /api/v1/admin/pandits/:profileId/reject`: reviewer, admin, or super_admin; requires a 20–1000 character reason.

## State and permissions
- Only `applied` and `under_review` applications can be decided.
- Approval changes the profile to `verified` and grants the `pandit` role in the same SQL statement.
- Rejection changes the profile to `rejected`; it does not grant the Pandit role.
- Self-review is blocked.
- Both decisions create audit records with the reviewer and the decision; rejection records its reason.
- A repeated or stale decision returns not found rather than silently changing an already decided profile.

## Boundaries
- The review API assumes a Pandit application/profile has already been created through a separate application flow; self-registration and document upload are not implemented here.
- No document contents are returned by the pending-list endpoint.
- Admin MFA, secure document storage, resubmission/version history, and production integration tests remain launch gates.
