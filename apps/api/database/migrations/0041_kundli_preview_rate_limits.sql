-- Per-customer fixed-window protection for computationally expensive Kundli previews.
CREATE TABLE IF NOT EXISTS kundli_preview_rate_limits (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0)
);
