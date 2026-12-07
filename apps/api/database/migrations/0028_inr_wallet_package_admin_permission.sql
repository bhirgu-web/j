-- Least-privilege authorization for INR wallet recharge package administration.
INSERT INTO permissions(code,label,description) VALUES
 ('wallet:manage','Manage INR Wallet and consultation pricing','Create, price, activate and deactivate INR wallet recharge packages and configure INR consultation rates.')
ON CONFLICT(code) DO NOTHING;

INSERT INTO role_permissions(role_id,permission_code)
SELECT r.id,'wallet:manage' FROM roles r WHERE r.code IN ('super_admin','admin','finance')
ON CONFLICT DO NOTHING;
