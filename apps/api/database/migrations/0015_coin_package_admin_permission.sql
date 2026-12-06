-- Only authorized platform administrators and finance managers may manage consultation coin packages.
INSERT INTO permissions(code,label,description) VALUES
 ('coins:manage','Manage consultation coins','Create, price, activate and deactivate consultation coin packages.')
ON CONFLICT(code) DO NOTHING;

INSERT INTO role_permissions(role_id,permission_code)
SELECT r.id,'coins:manage' FROM roles r WHERE r.code IN ('super_admin','admin','finance')
ON CONFLICT DO NOTHING;
