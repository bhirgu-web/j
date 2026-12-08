-- Explicit review metadata for Pandit application decisions.
ALTER TABLE pandit_profiles
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

CREATE INDEX IF NOT EXISTS pandit_profiles_review_queue_idx
  ON pandit_profiles (created_at)
  WHERE verification_status IN ('applied', 'under_review');
