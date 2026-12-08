CREATE TABLE accounts (
  account_sub text PRIMARY KEY,
  employee_code text NOT NULL UNIQUE,
  username text NOT NULL UNIQUE,
  display_name text NOT NULL,
  email text,
  role text NOT NULL CHECK (role IN ('USER', 'ADMIN')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);

CREATE INDEX accounts_active_role_idx ON accounts (active, role, display_name, account_sub);

CREATE TABLE work (
  work_id uuid PRIMARY KEY,
  parent_id uuid REFERENCES work(work_id),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 200),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
  status text NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO', 'DOING', 'DONE')),
  assignee_sub text NOT NULL REFERENCES accounts(account_sub),
  created_by text NOT NULL REFERENCES accounts(account_sub),
  due_date date,
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  CHECK ((status = 'DONE') = (done_at IS NOT NULL)),
  CHECK (parent_id IS NULL OR parent_id <> work_id)
);

CREATE INDEX work_assignee_status_idx ON work (assignee_sub, status, updated_at DESC, work_id DESC);
CREATE INDEX work_parent_idx ON work (parent_id, created_at, work_id);

CREATE FUNCTION enforce_work_depth() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM work parent WHERE parent.work_id = NEW.parent_id AND parent.parent_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'work nesting is limited to one subwork level';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER work_depth_guard
BEFORE INSERT OR UPDATE OF parent_id ON work
FOR EACH ROW EXECUTE FUNCTION enforce_work_depth();

CREATE TABLE submissions (
  submission_id uuid PRIMARY KEY,
  user_sub text NOT NULL REFERENCES accounts(account_sub),
  kind text NOT NULL CHECK (kind IN ('CLAIM', 'REQUEST')),
  category text NOT NULL,
  custom_category text,
  title text,
  details text,
  billing_month text,
  amount_minor bigint,
  currency text NOT NULL DEFAULT 'BDT' CHECK (currency = 'BDT'),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'PAID')),
  decided_by text REFERENCES accounts(account_sub),
  decided_at timestamptz,
  reject_reason text,
  paid_by text REFERENCES accounts(account_sub),
  paid_at timestamptz,
  payment_ref text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  CHECK (category IN (
    'INTERNET_ALLOWANCE', 'TRAVEL_ALLOWANCE', 'MOBILE_ALLOWANCE',
    'SOFTWARE_INSTALL', 'LEAVE', 'API_ACCESS', 'PURCHASE', 'IT_SUPPORT', 'GENERAL', 'OTHER'
  )),
  CHECK ((category = 'OTHER') = (custom_category IS NOT NULL AND length(btrim(custom_category)) BETWEEN 2 AND 80)),
  CHECK (
    (kind = 'CLAIM'
      AND category IN ('INTERNET_ALLOWANCE', 'TRAVEL_ALLOWANCE', 'MOBILE_ALLOWANCE', 'OTHER')
      AND billing_month ~ '^\d{4}-(0[1-9]|1[0-2])$'
      AND amount_minor > 0
      AND title IS NULL AND details IS NULL)
    OR
    (kind = 'REQUEST'
      AND category IN ('SOFTWARE_INSTALL', 'LEAVE', 'API_ACCESS', 'PURCHASE', 'IT_SUPPORT', 'GENERAL', 'OTHER')
      AND length(btrim(title)) BETWEEN 2 AND 200
      AND length(btrim(details)) BETWEEN 2 AND 5000
      AND billing_month IS NULL AND amount_minor IS NULL)
  ),
  CHECK (
    (status = 'PENDING' AND decided_by IS NULL AND decided_at IS NULL AND reject_reason IS NULL AND paid_by IS NULL AND paid_at IS NULL)
    OR (status = 'APPROVED' AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND reject_reason IS NULL AND paid_by IS NULL AND paid_at IS NULL)
    OR (status = 'REJECTED' AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND length(btrim(reject_reason)) > 0 AND paid_by IS NULL AND paid_at IS NULL)
    OR (status = 'PAID' AND kind = 'CLAIM' AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND paid_by IS NOT NULL AND paid_at IS NOT NULL AND reject_reason IS NULL)
  )
);

CREATE INDEX submissions_user_created_idx ON submissions (user_sub, created_at DESC, submission_id DESC);
CREATE INDEX submissions_status_created_idx ON submissions (status, created_at, submission_id);
CREATE INDEX submissions_kind_status_idx ON submissions (kind, status, created_at, submission_id);

CREATE TABLE files (
  file_id uuid PRIMARY KEY,
  submission_id uuid NOT NULL REFERENCES submissions(submission_id),
  owner_sub text NOT NULL REFERENCES accounts(account_sub),
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 2000000),
  storage_key text NOT NULL UNIQUE,
  finalized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX files_submission_idx ON files (submission_id, created_at, file_id);
CREATE INDEX files_owner_idx ON files (owner_sub, created_at DESC, file_id DESC);

CREATE FUNCTION enforce_submission_file_limit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT count(*) FROM files WHERE submission_id = NEW.submission_id) >= 3 THEN
    RAISE EXCEPTION 'a submission can have at most three files';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER submission_file_limit_guard
BEFORE INSERT ON files
FOR EACH ROW EXECUTE FUNCTION enforce_submission_file_limit();

CREATE TABLE notifications (
  notification_id uuid PRIMARY KEY,
  recipient_sub text NOT NULL REFERENCES accounts(account_sub),
  type text NOT NULL CHECK (type IN ('WORK_ASSIGNED', 'SUBMISSION_RECEIVED', 'SUBMISSION_UPDATED')),
  entity_type text NOT NULL CHECK (entity_type IN ('WORK', 'SUBMISSION')),
  entity_id uuid NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX notifications_recipient_idx ON notifications (recipient_sub, created_at DESC, notification_id DESC);
CREATE INDEX notifications_unread_idx ON notifications (recipient_sub, created_at DESC, notification_id DESC) WHERE read_at IS NULL;

CREATE TABLE audit_log (
  audit_id uuid PRIMARY KEY,
  actor_sub text NOT NULL REFERENCES accounts(account_sub),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  old_state jsonb,
  new_state jsonb,
  reason text,
  request_id text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_entity_idx ON audit_log (entity_type, entity_id, occurred_at DESC, audit_id DESC);
CREATE INDEX audit_actor_idx ON audit_log (actor_sub, occurred_at DESC, audit_id DESC);

CREATE FUNCTION reject_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit log is append-only';
END;
$$;

CREATE TRIGGER audit_log_no_update
BEFORE UPDATE OR DELETE ON audit_log
FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();

CREATE TABLE idempotency_records (
  actor_sub text NOT NULL REFERENCES accounts(account_sub),
  route text NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  response_status integer,
  response_body jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (actor_sub, route, idempotency_key)
);

CREATE INDEX idempotency_expiry_idx ON idempotency_records (expires_at);
