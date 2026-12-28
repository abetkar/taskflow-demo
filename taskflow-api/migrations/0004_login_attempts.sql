-- Additional exercise: persistent per-account login throttling.
CREATE TABLE login_attempts (
  email_hash TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  window_until INTEGER NOT NULL
);
CREATE INDEX idx_login_attempts_window ON login_attempts(window_until);
