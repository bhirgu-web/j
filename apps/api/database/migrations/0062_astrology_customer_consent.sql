-- Customer-controlled, practitioner-specific consent and assignment foundation.
-- No user foreign keys are assumed here; identity tables differ across deployments.
CREATE TABLE IF NOT EXISTS astrology_customer_consents (
  consent_id uuid PRIMARY KEY,
  customer_id text NOT NULL,
  practitioner_id text NOT NULL,
  practitioner_role text NOT NULL CHECK (practitioner_role IN ('pandit','jyotishi')),
  resource_type text NOT NULL CHECK (resource_type IN ('kundli','consultation','prediction','remedy')),
  resource_id text,
  scopes text[] NOT NULL CHECK (scopes = ARRAY[CASE resource_type\n    WHEN 'kundli' THEN 'kundli:read'\n    WHEN 'consultation' THEN 'consultation:read'\n    WHEN 'prediction' THEN 'prediction:read'\n    WHEN 'remedy' THEN 'remedy:read'\n  END]::text[]),
  status text NOT NULL CHECK (status IN ('granted','revoked','expired')),
  granted_at_utc timestamptz NOT NULL,
  expires_at_utc timestamptz,
  revoked_at_utc timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at_utc IS NULL OR expires_at_utc > granted_at_utc),
  CHECK ((status = 'revoked' AND revoked_at_utc IS NOT NULL) OR (status <> 'revoked' AND revoked_at_utc IS NULL))
);
CREATE INDEX IF NOT EXISTS astrology_customer_consents_lookup_idx
  ON astrology_customer_consents (customer_id, practitioner_id, resource_type, resource_id, status);
CREATE INDEX IF NOT EXISTS astrology_customer_consents_expiry_idx
  ON astrology_customer_consents (expires_at_utc) WHERE status = 'granted';

CREATE TABLE IF NOT EXISTS astrology_practitioner_assignments (
  assignment_id uuid PRIMARY KEY,
  customer_id text NOT NULL,
  practitioner_id text NOT NULL,
  practitioner_role text NOT NULL CHECK (practitioner_role IN ('pandit','jyotishi')),
  resource_type text NOT NULL CHECK (resource_type IN ('kundli','consultation','prediction','remedy')),
  resource_id text,
  assigned_by text NOT NULL,
  assigned_at_utc timestamptz NOT NULL,
  ended_at_utc timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS astrology_practitioner_assignments_lookup_idx
  ON astrology_practitioner_assignments (customer_id, practitioner_id, resource_type, resource_id)
  WHERE ended_at_utc IS NULL;

CREATE TABLE IF NOT EXISTS astrology_consent_audit_events (
  event_id uuid PRIMARY KEY,
  occurred_at_utc timestamptz NOT NULL,
  actor_id text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('customer','pandit','jyotishi','admin','super_admin')),
  action text NOT NULL CHECK (action IN ('consent_granted','consent_revoked','assignment_created','assignment_ended','access_allowed','access_denied')),
  customer_id text NOT NULL,
  practitioner_id text,
  resource_type text NOT NULL CHECK (resource_type IN ('kundli','consultation','prediction','remedy')),
  resource_id text,
  scope text,
  outcome text NOT NULL CHECK (outcome IN ('allowed','denied','completed')),
  reason text NOT NULL,
  correlation_id text NOT NULL
);
CREATE INDEX IF NOT EXISTS astrology_consent_audit_customer_time_idx
  ON astrology_consent_audit_events (customer_id, occurred_at_utc DESC);
CREATE OR REPLACE FUNCTION prevent_astrology_consent_audit_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'astrology consent audit events are append-only';
END;
$$;
DROP TRIGGER IF EXISTS astrology_consent_audit_no_update_delete ON astrology_consent_audit_events;
CREATE TRIGGER astrology_consent_audit_no_update_delete
  BEFORE UPDATE OR DELETE ON astrology_consent_audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_astrology_consent_audit_mutation();
