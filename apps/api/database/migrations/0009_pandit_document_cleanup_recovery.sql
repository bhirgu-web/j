-- Durable cleanup claim state for expired intents and interrupted uploads.
-- Cleanup is invoked by a future private worker; this does not enable uploads or schedule jobs.
ALTER TABLE pandit_verification_documents
  ADD COLUMN IF NOT EXISTS cleanup_attempted_at timestamptz;

ALTER TABLE pandit_verification_documents
  DROP CONSTRAINT IF EXISTS pandit_verification_documents_upload_status_check;

ALTER TABLE pandit_verification_documents
  ADD CONSTRAINT pandit_verification_documents_upload_status_check
  CHECK (upload_status IN ('intent_created','uploaded','finalized','expired','rejected','cleanup_pending'));

CREATE INDEX IF NOT EXISTS pandit_documents_cleanup_queue_idx
  ON pandit_verification_documents(upload_intent_expires_at, scan_started_at)
  WHERE upload_status IN ('intent_created','uploaded','cleanup_pending');

CREATE INDEX IF NOT EXISTS pandit_documents_cleanup_lease_idx
  ON pandit_verification_documents(cleanup_attempted_at)
  WHERE upload_status = 'cleanup_pending';
