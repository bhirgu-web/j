-- Metadata for private Pandit verification documents.
-- Binary objects must live in a private object store; this table never stores public URLs.

CREATE TABLE IF NOT EXISTS pandit_verification_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pandit_profile_id uuid NOT NULL REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  uploaded_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  document_type text NOT NULL
    CHECK (document_type IN ('identity', 'address', 'qualification', 'certification', 'other')),
  storage_provider text NOT NULL,
  object_key text NOT NULL UNIQUE,
  content_type text NOT NULL
    CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  byte_size bigint NOT NULL CHECK (byte_size > 0 AND byte_size <= 10485760),
  sha256 char(64) NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  malware_scan_status text NOT NULL DEFAULT 'pending'
    CHECK (malware_scan_status IN ('pending', 'clean', 'quarantined', 'failed')),
  review_status text NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'accepted', 'rejected')),
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pandit_document_review_consistency CHECK (
    (review_status = 'pending' AND reviewed_at IS NULL)
    OR (review_status IN ('accepted', 'rejected') AND reviewed_at IS NOT NULL)
  ),
  CONSTRAINT pandit_document_rejection_reason CHECK (
    review_status <> 'rejected' OR length(btrim(rejection_reason)) >= 10
  )
);

CREATE INDEX IF NOT EXISTS pandit_documents_profile_idx
  ON pandit_verification_documents (pandit_profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS pandit_documents_review_queue_idx
  ON pandit_verification_documents (created_at)
  WHERE review_status = 'pending' AND malware_scan_status = 'clean';

CREATE TABLE IF NOT EXISTS pandit_document_access_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES pandit_verification_documents(id) ON DELETE RESTRICT,
  actor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('preview', 'download', 'review')),
  access_reason text NOT NULL CHECK (length(btrim(access_reason)) >= 10),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pandit_document_access_actor_idx
  ON pandit_document_access_logs (actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS pandit_document_access_document_idx
  ON pandit_document_access_logs (document_id, created_at DESC);
