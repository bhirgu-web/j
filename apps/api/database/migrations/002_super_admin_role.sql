-- Add the platform owner role to the controlled role catalogue.
-- This migration is additive and must only run against the dedicated Karma Phal Jyotish database.
ALTER TABLE roles DROP CONSTRAINT IF EXISTS roles_code_check;
ALTER TABLE roles
  ADD CONSTRAINT roles_code_check
  CHECK (code IN ('customer', 'pandit', 'admin', 'support', 'operations', 'super_admin'));

INSERT INTO roles (code)
VALUES ('super_admin')
ON CONFLICT (code) DO NOTHING;
