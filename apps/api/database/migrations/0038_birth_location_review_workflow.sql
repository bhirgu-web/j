-- Controlled birth-place catalog submission and independent verification.
ALTER TABLE birth_place_references
  ADD COLUMN IF NOT EXISTS source_evidence_url text,
  ADD COLUMN IF NOT EXISTS verification_notes text;

INSERT INTO permissions (code, label, description) VALUES
 ('locations:submit', 'Submit birth locations', 'Submit a sourced birth-place candidate for review.'),
 ('locations:verify', 'Verify birth locations', 'Independently verify birth-place source and hierarchy before publication.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, 'locations:submit'
FROM roles r
WHERE r.code = 'admin'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM roles r
CROSS JOIN (VALUES ('locations:submit'), ('locations:verify')) AS p(code)
WHERE r.code = 'super_admin'
ON CONFLICT DO NOTHING;

COMMENT ON COLUMN birth_place_references.source_evidence_url IS
  'HTTPS source evidence reviewed by an authorized verifier; never treat user-submitted URLs alone as proof.';
COMMENT ON COLUMN birth_place_references.verification_notes IS
  'Internal review notes documenting source and hierarchy checks; not exposed by public search.';
