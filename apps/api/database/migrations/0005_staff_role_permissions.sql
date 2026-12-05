-- Least-privilege starter permissions for non-admin staff roles.
-- These are intentionally limited to the capabilities currently defined in the API.
INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM roles r
JOIN permissions p ON p.code IN ('dashboard:read','bookings:manage')
WHERE r.code = 'support'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM roles r
JOIN permissions p ON p.code IN ('dashboard:read','finance:read')
WHERE r.code = 'finance'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM roles r
JOIN permissions p ON p.code IN ('dashboard:read','pandits:manage')
WHERE r.code = 'reviewer'
ON CONFLICT DO NOTHING;
