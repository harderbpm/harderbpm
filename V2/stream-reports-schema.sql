CREATE TABLE IF NOT EXISTS stream_reports (
  id TEXT PRIMARY KEY NOT NULL,
  station TEXT NOT NULL,
  issues TEXT NOT NULL CHECK (json_valid(issues)),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS stream_reports_station_time ON stream_reports(station,created_at);
