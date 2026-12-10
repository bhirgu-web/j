-- Restrict private Pandit verification-document downloads to explicitly authorized staff.
-- Reviewer staff can manage application decisions without automatically receiving sensitive document contents.
INSERT INTO permissions (code, label, description) VALUES
  ('pandit_documents:read', 'Read private Pandit verification documents', 'Download finalized, malware-clean Pandit verification documents for authorized review.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, 'pandit_documents:read'
FROM roles r
WHERE r.code IN ('admin', 'super_admin')
ON CONFLICT DO NOTHING;
