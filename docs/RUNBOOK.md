# Operational runbook (baseline)

## User onboarding
In a hosted environment, an Admin uses user management to create an account with a unique username/employee code and role, supplies a one-time Cognito password, and hands it to the user through an approved private channel. Cognito delivery is suppressed and forces a replacement password at first login. Local development uses fictional selectable identities and no passwords. No shared admin passwords.

## Admin approval incident
If unauthorized approval suspected: disable account/revoke sessions; preserve audit; inspect claims approval state and transaction records; do not erase history; correct via explicit reversal workflow (future contract) or documented manual financial reconciliation; rotate affected access.

## Stale browser data
Use manual Refresh, confirm API/database health, and verify navigation, focus, and reconnect reconciliation. The application has no live event transport or recurring timer.

## Data recovery
Confirm stage, incident scope and point in time; restore PostgreSQL backup/PITR into a **new** database, run integrity checks, and perform controlled cutover through configuration. Restore private files through the selected storage backup/versioning policy and test document references. Never blindly overwrite production.

## Cost alerts
Review hosted API calls and compute, PostgreSQL compute/storage/connections, private file storage and egress, event connection-minutes, and log ingestion. Detect unplanned polling, connection leaks or high fanout.

## Local database
Start with `pnpm db:up`, apply migrations with `pnpm db:migrate`, and verify connectivity with `pnpm db:check`. `pnpm db:down` stops PostgreSQL without deleting its named volume. Volume deletion is destructive and is never part of the normal command.

## Daily operations
Review errors, failed outbox events, unauthorized access spikes and unprocessed approvals. This is an **operator checklist**, not a scheduled dashboard polling requirement.
