-- Protect completed finance ledger records from silent edits/deletes.
-- A future reversal must be represented by compensating records, not mutation of paid history.

CREATE OR REPLACE FUNCTION prevent_paid_pandit_settlement_batch_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'paid' THEN
    RAISE EXCEPTION 'Paid Pandit settlement batches are immutable; create a compensating reversal record instead.'
      USING ERRCODE = '55000';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER pandit_settlement_batch_immutable_after_paid
BEFORE UPDATE OR DELETE ON pandit_settlement_batches
FOR EACH ROW EXECUTE FUNCTION prevent_paid_pandit_settlement_batch_mutation();

CREATE OR REPLACE FUNCTION prevent_paid_pandit_settlement_line_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  target_batch_id uuid;
  target_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_batch_id := OLD.settlement_batch_id;
  ELSE
    target_batch_id := OLD.settlement_batch_id;
  END IF;

  SELECT status INTO target_status
    FROM pandit_settlement_batches
   WHERE id = target_batch_id;

  IF target_status = 'paid' THEN
    RAISE EXCEPTION 'Lines belonging to a paid Pandit settlement are immutable.'
      USING ERRCODE = '55000';
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT status INTO target_status
      FROM pandit_settlement_batches
     WHERE id = NEW.settlement_batch_id;
    IF target_status = 'paid' THEN
      RAISE EXCEPTION 'Cannot add lines to a paid Pandit settlement.'
        USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  IF NEW.settlement_batch_id IS DISTINCT FROM OLD.settlement_batch_id THEN
    SELECT status INTO target_status
      FROM pandit_settlement_batches
     WHERE id = NEW.settlement_batch_id;
    IF target_status = 'paid' THEN
      RAISE EXCEPTION 'Cannot move a line into a paid Pandit settlement.'
        USING ERRCODE = '55000';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER pandit_settlement_line_immutable_after_paid
BEFORE INSERT OR UPDATE OR DELETE ON pandit_settlement_lines
FOR EACH ROW EXECUTE FUNCTION prevent_paid_pandit_settlement_line_mutation();

CREATE OR REPLACE FUNCTION prevent_settled_pandit_earning_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Pandit earning ledger entries cannot be deleted; use a compensating record.'
      USING ERRCODE = '55000';
  END IF;
  IF OLD.status IN ('settled','reversed') THEN
    RAISE EXCEPTION 'Settled or reversed Pandit earning entries are immutable.'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER pandit_earning_no_delete_or_mutate_after_settlement
BEFORE UPDATE OR DELETE ON pandit_earning_entries
FOR EACH ROW EXECUTE FUNCTION prevent_settled_pandit_earning_mutation();
