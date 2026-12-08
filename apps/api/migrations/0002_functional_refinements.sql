ALTER TABLE work
  ADD COLUMN doing_started_at timestamptz,
  ADD COLUMN active_seconds bigint NOT NULL DEFAULT 0 CHECK (active_seconds >= 0);

UPDATE work
SET due_date = (created_at AT TIME ZONE 'Asia/Dhaka')::date + 7
WHERE due_date IS NULL;

ALTER TABLE work ALTER COLUMN due_date SET NOT NULL;

UPDATE work SET doing_started_at = updated_at WHERE status = 'DOING';

ALTER TABLE work ADD CONSTRAINT work_doing_timer_check
  CHECK ((status = 'DOING') = (doing_started_at IS NOT NULL));

ALTER TABLE notifications
  ADD COLUMN actor_sub text REFERENCES accounts(account_sub);

UPDATE notifications n
SET actor_sub = COALESCE(
  (SELECT w.created_by FROM work w WHERE n.entity_type = 'WORK' AND w.work_id = n.entity_id),
  (SELECT s.user_sub FROM submissions s WHERE n.entity_type = 'SUBMISSION' AND s.submission_id = n.entity_id),
  n.recipient_sub
);

ALTER TABLE notifications ALTER COLUMN actor_sub SET NOT NULL;
CREATE INDEX notifications_actor_idx ON notifications (actor_sub, created_at DESC, notification_id DESC);
