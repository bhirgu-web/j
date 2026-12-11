-- Keep exceptional refund claim review behind a dedicated, auditable permission.
-- Ordinary Admin may inspect and escalate customer claims; only Super Admin can decide or execute refunds.
INSERT INTO permissions (code, label, description) VALUES
  ('refund_review:manage', 'Review exceptional refund claims', 'View the Admin refund queue and escalate eligible claims for Super Admin decision.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, 'refund_review:manage'
FROM roles r
WHERE r.code IN ('admin', 'super_admin')
ON CONFLICT DO NOTHING;
