# PACD Dashboard product requirements

**Population:** at most 10 active accounts | **Status:** simplified pre-launch baseline

## Outcome

Employees can update assigned work or submit a claim/request quickly. Admins can see current work, review incoming submissions, manage accounts, and receive private notifications. The application remains understandable on desktop and phone.

## Actors

- `USER`: own/assigned work, own submissions, own files, own notifications.
- `ADMIN`: organization work and submissions, account management, work assignment, decisions, payments, overview, and audit. Admins cannot decide or pay their own submissions.

## Requirements

### Work

Work and projects are one domain. Work has one optional subwork level, an assignee, creator, title, notes, required approximate due date, accumulated active time, and `TODO`, `DOING`, or `DONE` status. Entering `DOING` starts the active interval and leaving it retains elapsed seconds. Changing an approximate due date requires an audit reason. Users create work for themselves. Admins assign work to any active account. Only the creator edits work details; only the assignee changes status, including work created by an Admin. Rows retain creation order when status changes. Parent progress is derived, child work is visible in Admin views, and a parent cannot become `DONE` until every child is `DONE`. Admin Overview defaults to the organization’s current Dhaka date and shows unfinished work created through that date, so an unfinished item carries forward on following days. The compact filter applies one active account and/or creation-date cutoff server-side. Overview exposes a bounded parent-first work tree, accumulated active time, creation time, overdue state derived from the approximate due date, and per-person created/completed/overdue progress totals.

Previous Work is parent-group paginated, newest activity first. Users see only work assigned to them; Admins see organization work and filter by person/date. A date matches when work was created, started, completed, pending, or active on that Dhaka day. Clicking a parent opens its indented child tree and creator-only detail editing remains unchanged. Admins alone generate a required-period Excel workbook containing a summary and separate role-prefixed employee sheets.

### Submissions

Claims and requests use one submission workflow. Claims require a fixed or custom category, billing month, and positive BDT minor-unit amount. Requests require a fixed or custom category, title, and details. No claim memo exists.

Shared states are `PENDING`, `APPROVED`, and `REJECTED`; claims alone may become `PAID`. Rejection requires a reason. Rejected owners may correct and resubmit. Approval/payment are server-confirmed. Self-decision and self-payment are prohibited.

### Notifications

Private notifications identify work assignments and submission receipt/update, including the initiating person and whether a submission is a claim or request. The topbar bell shows the unread count and a scrollable history; selecting an item marks it read and opens the exact related work or submission. They contain no business details or file URLs. Recipients may delete them; notification reads/deletes are not key audit events. Clients refresh on mutations, navigation, focus, reconnect, or manual action. There is no interval polling or live stream. A topbar help action provides short role-aware operating instructions.

### Accounts

No public registration. Admins create, edit, activate/deactivate, re-role, and delete accounts that have no retained business/audit history. Hosted account creation requires an Admin-entered temporary password after Role; the submit action follows it on a separate form row. Cognito forces replacement at first sign-in. Every password input supports an accessible show/hide control and normal native selection, copy, and paste without automatic clipboard access. Accounts with history must be deactivated. Users may update only their display name; username, employee code, email, and role are immutable from self-service. Hosted users change their password directly through Cognito. Local development uses fictional identities without passwords. The application never stores, logs, audits, or returns passwords.

## Non-functional requirements

- Server authorization on every object and query.
- PostgreSQL transactions, constraints, parameterized SQL, bounded keyset pagination, matching indexes, optimistic versions, idempotency, and append-only audit.
- Private files with authorized short-lived access; PDF/JPG/PNG/WebP, 2 MB each, maximum three per submission.
- UTC timestamps and `Asia/Dhaka` rendering.
- Accessible shared UI components when the frontend redesign begins.

## Out of scope

Separate projects, departments, granular permission grants, public signup, payroll, attendance, employee scoring, arbitrary executable forms, live event infrastructure, timer polling, and multi-organization SaaS.
