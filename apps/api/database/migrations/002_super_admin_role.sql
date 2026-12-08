-- Add the platform-owner role without removing roles seeded by 0001_core.sql.
-- This is additive and must only run against the dedicated Karma Phal Jyotish database.
ALTER TABLE roles DROP CONSTRAINT IF EXISTS roles_code_check;
ALTER TABLE roles
  ADD CONSTRAINT roles_code_check
  CHECK (code IN ('customer', 'pandit', 'admin', 'support', 'finance', 'reviewer', 'operations', 'super_admin'));

INSERT INTO roles (code, label)
VALUES ('super_admin', 'Super Administrator')
ON CONFLICT (code) DO NOTHING;
