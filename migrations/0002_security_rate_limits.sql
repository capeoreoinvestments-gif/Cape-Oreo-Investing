CREATE TABLE IF NOT EXISTS security_rate_limits (
  scope TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  PRIMARY KEY (scope, subject_hash)
);
CREATE INDEX IF NOT EXISTS idx_security_rate_limits_window
  ON security_rate_limits(window_start);
