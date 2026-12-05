-- Pandit document quarantine, scan evidence and immutable object metadata.
-- This migration changes schema only; it does not enable uploads or provision storage.
ALTER TABLE pandit_verification_documents
  ADD COLUMN IF NOT EXISTS upload_status text NOT NULL DEFAULT 'intent_created',
  ADD COLUMN IF NOT EXISTS storage_provider text,
  ADD COLUMN IF NOT EXISTS object_version text,
  ADD COLUMN IF NOT EXISTS sha256_checksum text,
  ADD COLUMN IF NOT EXISTS scan_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS scanned_at timestamptz,
  ADD COLUMN IF NOT EXISTS scan_engine text,
  ADD COLUMN IF NOT EXISTS scan_result_reference text,
  ADD COLUMN IF NOT EXISTS upload_intent_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS finalized_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS retention_until timestamptz;

ALTER TABLE pandit_verification_documents
  DROP CONSTRAINT IF EXISTS pandit_verification_documents_scan_status_check;

ALTER TABLE pandit_verification_documents
  ADD CONSTRAINT pandit_verification_documents_scan_status_check
  CHECK (scan_status IN ('pending','scanning','clean','infected','scan_failed'));

ALTER TABLE pandit_verification_documents
  ADD CONSTRAINT pandit_verification_documents_upload_status_check
  CHECK (upload_status IN ('intent_created','uploaded','finalized','expired','rejected'));

ALTER TABLE pandit_verification_documents
  ADD CONSTRAINT pandit_verification_documents_sha256_checksum_check
  CHECK (sha256_checksum IS NULL OR sha256_checksum ~ '^[a-f0-9]{64}$');

CREATE INDEX IF NOT EXISTS pandit_documents_scan_queue_idx
  ON pandit_verification_documents(scan_status, uploaded_at)
  WHERE upload_status = 'finalized' AND scan_status IN ('pending','scanning','scan_failed');

CREATE INDEX IF NOT EXISTS pandit_documents_retention_idx
  ON pandit_verification_documents(retention_until)
  WHERE deleted_at IS NULL AND retention_until IS NOT NULL;
