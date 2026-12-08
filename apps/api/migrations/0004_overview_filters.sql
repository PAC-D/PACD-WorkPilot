CREATE INDEX IF NOT EXISTS work_overview_assignee_status_due_idx
  ON work (assignee_sub, status, due_date, updated_at DESC, work_id DESC);
