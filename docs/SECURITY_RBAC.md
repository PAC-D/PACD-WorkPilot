# Security, identity, and authorization

## Identity

Cognito is the hosted password authority. Public signup is disabled and the SPA app client has no secret. Local development uses selectable fictional accounts. PostgreSQL stores only application profiles and the immutable provider subject.

Temporary passwords pass over authenticated HTTPS only for immediate Cognito provisioning. Passwords and challenge material never enter PostgreSQL, logs, audit, idempotency bodies, URLs, analytics, or API responses.

## Roles

- `USER`: own/assigned work, own submissions/files/notifications.
- `ADMIN`: organization read, assignment, decisions, payment, accounts, overview, and audit.

Authorization is `active account + authenticated identity + role + ownership/object policy + allowed transition + self-approval rule`. UI visibility is not authorization.

## Object rules

- Users cannot read or edit another user's submission, file, or notification.
- Users cannot assign work to another account.
- Only a work creator may edit its title, notes, or approximate due date. Only its assignee may change status; Admin role does not override that status boundary.
- Users may read Previous Work only for work assigned to them. Admins may read organization history and are the only actors allowed to generate Excel work reports.
- Only Admins may decide submissions or pay claims.
- No actor may decide or pay their own submission.
- Only approved claims may become paid; requests never become paid.
- Deactivated accounts cannot authenticate.
- Users may edit only their own display name. Password changes go directly to Cognito and local identities have no passwords.
- Account hard deletion is denied for self, the last active Admin, or any account with retained business/audit history.
- Notification read and deletion changes are constrained by recipient ownership and intentionally do not enter the key audit log.

## Audit and threats

Account changes, work mutations, submission transitions, payment, and file authorization are audited transactionally. Audit rows are append-only. Test IDOR, forged role use, stale version, replay, double decision, self-approval, unauthorized file access, invalid MIME/size, malicious upload, and stale account state.
