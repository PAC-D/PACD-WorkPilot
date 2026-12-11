# PostgreSQL data model and access patterns

ADR-0008 authorizes the fresh pre-launch baseline in `apps/api/migrations/0001_baseline.sql`. Later numbered files are immutable forward migrations.

## Tables

- `accounts`: provider subject, profile, `USER|ADMIN`, active state, version.
- `work`: two-level work tree, assignee, creator, required approximate due date, accumulated DOING seconds/current start, stable creation order, `TODO|DOING|DONE`, version. A database trigger prevents completing a parent with unfinished children and prevents reopening a child beneath a completed parent.
- `work_status_history`: transactional status intervals used for date-overlap history and reports; transitions close the open interval and create the next, with one open interval per work item.
- `submissions`: combined claim/request workflow, decision/payment metadata, version.
- `files`: private submission attachment metadata.
- `notifications`: recipient-authorized assignment/submission hints with an initiating actor reference.
- `audit_log`: append-only mutation history.
- `idempotency_records`: retry result cache keyed by actor, route, and client key.

## Access patterns

| Query | Index/order | Bound |
|---|---|---|
| Work for assignee | `(assignee_sub,created_at,work_id)` | stable keyset page; 20 default, 100 max |
| Overview work filter | `(assignee_sub,status,due_date,updated_at DESC,work_id DESC)` | exact account/date; 20 active items per person, 100 people max |
| Subwork | `(parent_id,created_at,work_id)` | parent tree only |
| Previous work roots | work assignee/parent indexes plus `(work_id,started_at,history_id)` | 20 parent groups, 50 children per parent |
| Work report | `(work_id,started_at,history_id)` joined to bounded work rows | required period up to 366 days; 10,000 rows max |
| Own/admin submissions | `(user_sub,created_at DESC,submission_id DESC)` | keyset page |
| Approval queues | `(status,created_at,submission_id)` | keyset page |
| Notification inbox | `(recipient_sub,created_at DESC,notification_id DESC)` | keyset page |
| Audit entity history | `(entity_type,entity_id,occurred_at DESC,audit_id DESC)` | keyset page |
| Audit by person | `(actor_sub,occurred_at DESC,audit_id DESC)` | keyset page; 20 rows in the web client |

SQL offset pagination and unbounded reads are prohibited. Transactions own the domain mutation, audit, notifications, and idempotency result. Money is `bigint` paisa. Dates are PostgreSQL `date`; timestamps are `timestamptz` emitted as UTC.
