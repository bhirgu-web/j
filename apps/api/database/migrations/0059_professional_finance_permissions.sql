-- Fine-grained permissions for the provider-neutral professional finance read APIs.
INSERT INTO permissions(code,label,description) VALUES
 ('finance:prepare','Prepare professional settlements','Create and submit settlement drafts.'),
 ('finance:approve','Approve professional settlements','Approve or reject settlement batches.'),
 ('finance:record_payment','Record professional settlement payment','Record externally completed settlement payments.')
ON CONFLICT (code) DO NOTHING;

-- Super Admin receives all finance workflow permissions.
INSERT INTO role_permissions(role_id,permission_code)
SELECT r.id,p.code FROM roles r
CROSS JOIN (VALUES ('finance:read'),('finance:prepare'),('finance:approve'),('finance:record_payment')) AS p(code)
WHERE r.code='super_admin'
ON CONFLICT DO NOTHING;

-- Ordinary Admin can inspect finance and prepare drafts. Approval and payment
-- recording remain separated to preserve dual-control and least privilege.
INSERT INTO role_permissions(role_id,permission_code)
SELECT r.id,p.code FROM roles r
CROSS JOIN (VALUES ('finance:read'),('finance:prepare')) AS p(code)
WHERE r.code='admin'
ON CONFLICT DO NOTHING;
