CREATE TABLE IF NOT EXISTS incidents (
  source_event_id TEXT PRIMARY KEY,
  issue_id TEXT NOT NULL,
  title TEXT NOT NULL,
  level TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  release TEXT,
  project_id TEXT,
  stack_frames TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_incidents_occurred_at
  ON incidents (occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_incidents_issue_id
  ON incidents (issue_id);
