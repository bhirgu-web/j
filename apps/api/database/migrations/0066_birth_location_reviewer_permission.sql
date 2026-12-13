-- Register the geographic review permission and assign it only to independent reviewers
-- and Super Admin. The permission catalog row must exist before role_permissions due to its FK.
INSERT INTO permissions (code, label, description)
VALUES (
  'locations:verify',
  'Verify birth locations',
  'Independently review source identity, administrative hierarchy, coordinates and timezone before publishing a verified birth location.'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, 'locations:verify'
FROM roles r
WHERE r.code IN ('reviewer', 'super_admin')
ON CONFLICT DO NOTHING;
