-- Granular administrator permissions and managed staff accounts.
CREATE TABLE IF NOT EXISTS permissions (
  code text PRIMARY KEY,
  label text NOT NULL,
  description text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS role_permissions (
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_code text NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_code)
);
INSERT INTO permissions (code, label, description) VALUES
 ('dashboard:read','View dashboard','Read administrative dashboard.'),
 ('users:read','View administrators','List admin and staff accounts.'),
 ('users:manage','Manage administrators','Create, suspend and reactivate admin accounts.'),
 ('content:manage','Manage website content','Edit CMS content and navigation.'),
 ('themes:manage','Manage themes','Preview and activate website themes.'),
 ('features:manage','Manage features','Enable, disable, show and hide features.'),
 ('finance:read','View finance','Read financial reports and transactions.'),
 ('finance:manage','Manage finance','Manage financial operations.'),
 ('pandits:manage','Manage pandits','Review and manage pandit accounts.'),
 ('bookings:manage','Manage bookings','Manage customer bookings.'),
 ('settings:manage','Manage settings','Change platform settings.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code FROM roles r CROSS JOIN permissions p
WHERE r.code = 'super_admin'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code FROM roles r CROSS JOIN permissions p
WHERE r.code = 'admin' AND p.code IN ('dashboard:read','users:read','content:manage','themes:manage','features:manage','pandits:manage','bookings:manage')
ON CONFLICT DO NOTHING;
