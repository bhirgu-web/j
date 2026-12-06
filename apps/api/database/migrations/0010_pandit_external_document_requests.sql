-- Admin tracking for additional Pandit documents requested outside the portal.
-- This table stores request metadata only; never store email attachments or sensitive document contents here.
CREATE TABLE IF NOT EXISTS pandit_external_document_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pandit_profile_id uuid NOT NULL REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  document_label text NOT NULL CHECK (length(document_label) BETWEEN 2 AND 120),
  request_note text,
  status text NOT NULL DEFAULT 'email_requested'
    CHECK (status IN ('email_requested','received','under_review','approved','rejected')),
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  received_at timestamptz,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pandit_external_doc_requests_profile_idx
  ON pandit_external_document_requests(pandit_profile_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS pandit_external_doc_requests_status_idx
  ON pandit_external_document_requests(status, requested_at DESC);
