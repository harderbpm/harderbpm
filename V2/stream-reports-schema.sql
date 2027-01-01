CREATE TABLE IF NOT EXISTS stream_reports (
  id TEXT PRIMARY KEY NOT NULL,
  station TEXT NOT NULL,
  issues TEXT NOT NULL CHECK (json_valid(issues)),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS stream_reports_station_time ON stream_reports(station,created_at);
CREATE INDEX IF NOT EXISTS stream_reports_time ON stream_reports(created_at);
-- Separate table, so this migration also works with an existing report database.
CREATE TABLE IF NOT EXISTS stream_report_notifications (
  report_id TEXT PRIMARY KEY NOT NULL REFERENCES stream_reports(id) ON DELETE CASCADE,
  email_status TEXT NOT NULL CHECK (email_status IN ('sending','accepted','failed','unknown')),
  attempted_at TEXT NOT NULL,
  provider_message_id TEXT,
  diagnostic_code TEXT
);
