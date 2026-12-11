CREATE TABLE work_status_history (
  history_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  work_id uuid NOT NULL REFERENCES work(work_id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('TODO','DOING','DONE')),
  started_at timestamptz NOT NULL,
  ended_at timestamptz,
  CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE UNIQUE INDEX work_status_history_open_idx
  ON work_status_history (work_id) WHERE ended_at IS NULL;
CREATE INDEX work_status_history_work_time_idx
  ON work_status_history (work_id, started_at, history_id);

-- Existing test-phase rows receive the best history available from their current timestamps.
INSERT INTO work_status_history (work_id,status,started_at,ended_at)
SELECT work_id,'TODO',created_at,
  CASE status WHEN 'DOING' THEN doing_started_at WHEN 'DONE' THEN done_at ELSE NULL END
FROM work;

INSERT INTO work_status_history (work_id,status,started_at)
SELECT work_id,status,CASE status WHEN 'DOING' THEN doing_started_at ELSE done_at END
FROM work WHERE status IN ('DOING','DONE');
