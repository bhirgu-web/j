-- Permit the dedicated reviewer staff role to independently verify geographic references.
-- General admin accounts can submit candidates but cannot verify them unless separately assigned the reviewer role.
INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, 'locations:verify'
FROM roles r
WHERE r.code = 'reviewer'
ON CONFLICT DO NOTHING;
