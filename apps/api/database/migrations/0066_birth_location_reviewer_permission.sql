-- Permit the dedicated reviewer staff role to independently verify geographic references.
-- General admin accounts can submit candidates but cannot approve their own submissions.
INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, 'locations:verify'
FROM roles r
WHERE r.code = 'reviewer'
ON CONFLICT DO NOTHING;

COMMENT ON TABLE role_permissions IS
  'Role-to-permission assignments. Birth-place verification is limited to the dedicated reviewer role and Super Admin.';
