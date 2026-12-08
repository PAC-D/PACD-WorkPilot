# Frontend/backend handoff

## Backend status

The functional backend baseline implements two-role accounts, two-level work, combined submissions, notifications, overview, audit, idempotency, keyset pagination, Cognito provisioning boundaries, and private files.

The frontend still contains transitional screens from the superseded design. Do not treat those screens as the current API contract. The frontend follow-up must use `packages/contracts/src/core.ts` and the routes in `docs/API_CONTRACT.md`.

## Required client behavior

- Work screens call `/work/mine` or Admin `/work/by-employee/:id`.
- One **Claims & Requests** screen selects `CLAIM|REQUEST`, then a kind-filtered category.
- Notifications load from `/notifications` and mark read explicitly.
- Invalidate affected work, submission, overview, and notification queries after successful mutations.
- Reconcile active queries on navigation, focus, visibility restoration, and reconnect.
- Never use a recurring refresh timer or optimistic approval/payment state.
- Clear private caches after identity or role changes.

UI redesign is deliberately deferred; functionality and contracts take priority in the current phase.
