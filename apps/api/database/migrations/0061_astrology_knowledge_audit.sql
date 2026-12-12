-- Append-only provenance log for Jyotish knowledge decisions.
CREATE TABLE IF NOT EXISTS astrology_knowledge_audit_events (
  event_id text PRIMARY KEY,
  occurred_at_utc timestamptz NOT NULL,
  actor_id text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('customer','pandit','jyotishi','admin','super_admin')),
  action text NOT NULL CHECK (action IN (
    'catalogue:view','source:view','rule:view','rule:execute','source:create',
    'rule:create','rule:review','rule:approve','rule:publish','profile:configure','audit:view'
  )),
  target_type text NOT NULL CHECK (target_type IN ('source','rule','profile')),
  target_id text NOT NULL,
  target_version text,
  outcome text NOT NULL CHECK (outcome IN ('allowed','denied','completed','rejected')),
  reason text NOT NULL,
  correlation_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS astrology_knowledge_audit_actor_time_idx
  ON astrology_knowledge_audit_events (actor_id, occurred_at_utc DESC);
CREATE INDEX IF NOT EXISTS astrology_knowledge_audit_target_time_idx
  ON astrology_knowledge_audit_events (target_type, target_id, occurred_at_utc DESC);
CREATE INDEX IF NOT EXISTS astrology_knowledge_audit_correlation_idx
  ON astrology_knowledge_audit_events (correlation_id);

CREATE OR REPLACE FUNCTION prevent_astrology_knowledge_audit_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'astrology knowledge audit events are append-only';
END;
$$;

DROP TRIGGER IF EXISTS astrology_knowledge_audit_no_update_delete
  ON astrology_knowledge_audit_events;
CREATE TRIGGER astrology_knowledge_audit_no_update_delete
  BEFORE UPDATE OR DELETE ON astrology_knowledge_audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_astrology_knowledge_audit_mutation();
