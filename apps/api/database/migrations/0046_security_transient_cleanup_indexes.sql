-- Support bounded hourly cleanup scans for expired transient security state.
CREATE INDEX IF NOT EXISTS auth_login_attempts_unlocked_expiry_idx
  ON auth_login_attempts (window_started_at)
  WHERE locked_until IS NULL;

CREATE INDEX IF NOT EXISTS kundli_preview_rate_limits_window_idx
  ON kundli_preview_rate_limits (window_started_at);
