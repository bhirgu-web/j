-- Controlled administrator MFA recovery requires two distinct Super Admins.
CREATE TABLE IF NOT EXISTS admin_mfa_recovery_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_reason text NOT NULL CHECK (char_length(btrim(request_reason)) BETWEEN 20 AND 500),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'),
  decided_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  decided_at timestamptz,
  decision_reason text CHECK (decision_reason IS NULL OR char_length(btrim(decision_reason)) BETWEEN 20 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (requested_by <> target_user_id),
  CHECK ((status = 'pending' AND decided_by IS NULL AND decided_at IS NULL)
      OR (status <> 'pending' AND decided_by IS NOT NULL AND decided_at IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS admin_mfa_one_pending_recovery_per_target_idx
  ON admin_mfa_recovery_requests (target_user_id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS admin_mfa_recovery_pending_idx
  ON admin_mfa_recovery_requests (expires_at, created_at)
  WHERE status = 'pending';
