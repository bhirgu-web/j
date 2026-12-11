-- Restrict Phase 1 Pandit uploads to ordinary, non-sensitive supporting material.
-- The feature remains disabled until private storage and malware scanning are approved.
-- Rename the ambiguous legacy "other" category to the explicit "general" category.
ALTER TABLE pandit_verification_documents
  DROP CONSTRAINT IF EXISTS pandit_verification_documents_document_type_check;

UPDATE pandit_verification_documents
SET document_type = 'general'
WHERE document_type = 'other';

ALTER TABLE pandit_verification_documents
  ADD CONSTRAINT pandit_verification_documents_document_type_check
  CHECK (document_type IN ('qualification', 'general', 'profile_photo'));
