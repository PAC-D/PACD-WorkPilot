-- Access pattern: Admin Overview reads bounded current work and aggregate progress
-- by assignee with a creation-time cutoff. This index keeps that scan ordered and bounded.
CREATE INDEX IF NOT EXISTS work_overview_assignee_created_idx
  ON work (assignee_sub, created_at, work_id)
  INCLUDE (status, due_date, parent_id);
