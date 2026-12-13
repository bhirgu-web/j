-- Make catalogue and audit access decisions explicit in the append-only audit taxonomy.
ALTER TABLE astrology_knowledge_audit_events
  DROP CONSTRAINT IF EXISTS astrology_knowledge_audit_events_target_type_check;

ALTER TABLE astrology_knowledge_audit_events
  ADD CONSTRAINT astrology_knowledge_audit_events_target_type_check
  CHECK (target_type IN ('catalogue','source','rule','profile','audit'));
