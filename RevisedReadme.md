# PACD Dashboard

PACD Dashboard is a small internal application for PACD with at most 10 active accounts. It provides three connected capabilities:

1. A two-level work tree for assigning and updating work.
2. One combined workflow for claims and internal requests.
3. Private notifications for assignments and submission updates.

This document is the approved simplified implementation baseline. ADR-0008 records its replacement of the pre-launch design.

## Product rules

- Two roles only: `USER` and `ADMIN`.
- The API authorizes every object, query, and transition.
- Admins see organization data and manage accounts, but never approve or pay their own submissions.
- PostgreSQL stores timestamps in UTC. The organization timezone is `Asia/Dhaka` for rendering.
- Money is integer paisa in BDT, never floating point.
- Lists are bounded and keyset-paginated.
- Writes use client idempotency keys and version-checked conditional updates.
- No SSE, pulse endpoint, WebSocket, interval polling, or scheduled page refetch.
- Refresh after mutations, page navigation, tab focus, reconnect, or explicit manual refresh.

## Roles

### USER

- Read and update work assigned to them.
- Create top-level work and subwork for themselves.
- Create, read, and resubmit their own claims and requests.
- Read, open, mark read, and delete their own topbar notifications.

### ADMIN

- Everything a User can do.
- Create work and assign it to any active account.
- Read all work and submissions.
- Approve or reject another person's pending submission.
- Mark another person's approved claim paid.
- Create, edit, deactivate, reactivate, re-role, and safely delete accounts without retained business history.
- Read the audit log.

An Admin cannot approve, reject, or pay their own submission.

## Work

Work and projects are one domain.

- A work item is either top-level or a direct child of a top-level item.
- Deeper nesting is rejected by the server and database.
- Status is `TODO`, `DOING`, or `DONE` and can move in either direction. Time accumulated in `DOING` is retained.
- A parent displays derived child progress. Changing a parent never changes its children.
- Users create work for themselves. Admins may assign work to anyone.
- Every work item requires an approximate due date. Only its creator may edit title, notes, and due date; only its assignee may change status. A due-date change requires an audit reason. Status changes do not reorder rows, and a parent cannot be completed before all direct children.
- Assigning work to another person creates a private `WORK_ASSIGNED` notification.
- The Work page includes paginated Previous Work. Users see work assigned to them; Admins see organization work and may filter by person and Dhaka date. A date matches creation, a `DOING`/`DONE` transition, or a pending/active interval overlapping that date.
- Admins may generate a date-bounded Excel workbook with a summary sheet and one sheet per employee. Report generation is not available to Users.

## Combined submissions

The first selection is the submission kind. The category selection is filtered by that kind.

Claim categories: `INTERNET_ALLOWANCE`, `TRAVEL_ALLOWANCE`, `MOBILE_ALLOWANCE`, `OTHER`.

Claims require a billing month (`YYYY-MM`), positive BDT minor-unit amount, and may have private attachments. Claims do not have a memo field.

Request categories: `SOFTWARE_INSTALL`, `LEAVE`, `API_ACCESS`, `PURCHASE`, `IT_SUPPORT`, `GENERAL`, `OTHER`.

Requests require a short title and details and may have private attachments. Selecting `OTHER` requires a short custom category label for that submission only; it does not modify the shared category list.

```text
Claim:   PENDING -> APPROVED -> PAID
             \----> REJECTED -> PENDING (owner resubmits)

Request: PENDING -> APPROVED
             \----> REJECTED -> PENDING (owner resubmits)
```

- Rejection requires a reason.
- Approval and payment are server-confirmed, never optimistic UI state.
- New submissions create `SUBMISSION_RECEIVED` notifications for active Admins other than the creator.
- Decisions, payment, and resubmission create `SUBMISSION_UPDATED` notifications for the owner.

## Notifications

Notifications are private database records, not broadcast events.

Types: `WORK_ASSIGNED`, `SUBMISSION_RECEIVED`, `SUBMISSION_UPDATED`.

Each notification contains only its recipient, actor identity, type, entity type, entity ID, creation timestamp, and optional read timestamp. Lists resolve the actor's display name and claim/request kind server-side. It contains no amount, request details, file URL, password, or other sensitive payload. The topbar shows an unread count and scrollable history; selecting an item marks it read and opens the exact entity. Recipients may delete notifications without creating audit noise.

The client refreshes notifications on navigation, focus, reconnect, successful mutation, and manual refresh. No recurring timer is used.

## Data model

```text
accounts
  account_sub text pk, employee_code unique, username unique, display_name,
  email nullable, role USER|ADMIN, active, created_at, updated_at, version

work
  id uuid pk, parent_id nullable -> work, title, notes, status TODO|DOING|DONE,
  assignee_sub -> accounts, created_by -> accounts, due_date required,
  doing_started_at nullable, active_seconds, done_at nullable, created_at, updated_at, version

submissions
  id uuid pk, user_sub -> accounts, kind CLAIM|REQUEST, category,
  custom_category nullable, title/details nullable, billing_month/amount_minor nullable,
  currency BDT, status PENDING|APPROVED|REJECTED|PAID,
  decided_by/at, reject_reason, paid_by/at, payment_ref,
  created_at, updated_at, version

files
  id uuid pk, submission_id -> submissions, owner_sub -> accounts,
  file_name, mime, bytes, storage_key unique, finalized_at, created_at

notifications
  id uuid pk, actor_sub/recipient_sub -> accounts, type, entity_type, entity_id,
  read_at nullable, created_at

audit_log
  id uuid pk, actor_sub, action, entity_type, entity_id, old_state,
  new_state, reason, request_id, occurred_at; append-only

idempotency_records
  actor_sub, route, idempotency_key, request_hash, response_status/body,
  created_at, expires_at
```

## API surface

```text
GET    /api/v1/me
PATCH  /api/v1/me
GET    /api/v1/work/mine
GET    /api/v1/work/by-employee/:accountSub     ADMIN
GET    /api/v1/work/history
GET    /api/v1/work/report.xlsx?from=&to=        ADMIN
POST   /api/v1/work
PATCH  /api/v1/work/:id
DELETE /api/v1/work/:id
GET    /api/v1/submissions
POST   /api/v1/submissions
PATCH  /api/v1/submissions/:id/resubmit
POST   /api/v1/submissions/:id/decision         ADMIN
POST   /api/v1/submissions/:id/pay              ADMIN
GET    /api/v1/overview?accountSub=&date=       ADMIN; exact optional filters
GET    /api/v1/notifications
PATCH  /api/v1/notifications/:id/read
DELETE /api/v1/notifications/:id
GET    /api/v1/accounts                         ADMIN
POST   /api/v1/accounts                         ADMIN
PATCH  /api/v1/accounts/:id                     ADMIN
DELETE /api/v1/accounts/:id                     ADMIN; only without retained history
POST   /api/v1/accounts/:id/reset-password      ADMIN, hosted only
POST   /api/v1/files/presign-upload
POST   /api/v1/files/:id/finalize
GET    /api/v1/files/:id/download
GET    /api/v1/audit                            ADMIN; filter by type/person
```

List endpoints default to 20 and cap at 100. Opaque signed cursors bind the viewer and query identity.

Overview defaults to the current `Asia/Dhaka` date. It keeps every unfinished
work item created through that date visible until completion and reports total
accumulated active time. Its compact UI filter submits an exact active account
and/or one ISO creation-date cutoff to the indexed server query.

## Authentication and files

- Local development uses selectable fictional accounts and stores no password.
- Hosted deployment uses Cognito with public signup disabled and suppressed delivery.
- PACD Dashboard never stores, logs, audits, or returns passwords.
- Hosted files use a private S3 bucket and five-minute object-specific URLs.
- Allowed types are PDF, JPG, PNG, and WebP, at most 2 MB each and at most three per submission.

Hosted production is served directly from `https://dashboard.pac-d.com/`, with the existing same-origin API at `/api/v1`.

## Fresh version 2 baseline

The superseded WorkPilot deployment and its incompatible data may be removed during the approved version 2 cutover. Local development seeds one fictional `Local Admin` without a password. Hosted production bootstraps one real `ADMIN` profile bound to Cognito; `SUPER_ADMIN` is not a role.

After the new baseline is used by another environment, it is immutable. Every later schema change must be a new forward migration.

## Required tests

- User cannot read or edit another user's work or submission.
- User cannot assign work to another account.
- Admin can assign work and the assignee receives one notification.
- Admin cannot decide or pay their own submission.
- Two simultaneous decisions produce one transition and one audit decision.
- Request cannot become `PAID`; only an approved claim can.
- `OTHER` requires a custom category; fixed categories reject a custom category.
- Claim fields and request fields are mutually validated.
- Idempotent retries do not duplicate records or notifications.
- Lists are bounded and cursor tampering is rejected.
- Deactivated accounts cannot authenticate.
- Files enforce ownership, MIME, size, and count.
- Audit records cannot be changed or deleted.
- No recurring browser data requests occur while idle.
