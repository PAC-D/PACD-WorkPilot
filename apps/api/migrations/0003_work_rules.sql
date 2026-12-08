CREATE INDEX IF NOT EXISTS work_assignee_created_idx
  ON work (assignee_sub, created_at, work_id);

CREATE OR REPLACE FUNCTION enforce_work_completion_tree()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.parent_id IS NULL AND NEW.status = 'DONE' AND EXISTS (
    SELECT 1 FROM work child WHERE child.parent_id = NEW.work_id AND child.status <> 'DONE'
  ) THEN
    RAISE EXCEPTION 'Complete every child work item before marking the parent as done';
  END IF;

  IF NEW.parent_id IS NOT NULL AND NEW.status <> 'DONE' AND EXISTS (
    SELECT 1 FROM work parent WHERE parent.work_id = NEW.parent_id AND parent.status = 'DONE'
  ) THEN
    RAISE EXCEPTION 'A child of completed parent work must remain done';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS work_completion_tree_guard ON work;
CREATE TRIGGER work_completion_tree_guard
BEFORE INSERT OR UPDATE OF status, parent_id ON work
FOR EACH ROW EXECUTE FUNCTION enforce_work_completion_tree();
