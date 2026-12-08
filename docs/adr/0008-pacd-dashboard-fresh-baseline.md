# ADR-0008: PACD Dashboard fresh functional baseline

**Status:** Accepted by product owner | **Date:** 2026-12-04

## Context

The pre-launch implementation grew beyond the needs of the small internal team. The product owner approved a fresh local rebuild before any production deployment. Existing local application data and fictional accounts do not need to be migrated.

## Decision

The product is renamed **PACD Dashboard**. The old product name and technical slug are retired.

The application has two roles: `USER` and `ADMIN`. Grants, departments, scopes, directional Admin visibility, and the `SUPER_ADMIN` role are removed. The API still authorizes every object and transition server-side. Admins can manage accounts and view organization records, but cannot decide or pay their own submissions.

Projects and activities are replaced by a single `work` tree with at most one subwork level and statuses `TODO`, `DOING`, and `DONE`. An Admin may assign work to any active account. A User creates work for themselves.

Claims and requests are stored as `submissions`. A submission has kind `CLAIM` or `REQUEST`, a kind-specific category, and an optional custom category when `OTHER` is selected. Claims require a billing month and positive BDT minor-unit amount. Requests require a title and details. Claims and requests share `PENDING`, `APPROVED`, and `REJECTED`; only claims may become `PAID`.

Private database notifications record work assignments and submission receipt or changes. Clients refresh notifications and active data after local mutations, navigation, focus, reconnect, or manual refresh. There is no SSE, PostgreSQL notification channel, pulse endpoint, or interval polling.

The fresh pre-launch schema may replace migrations `0001` through `0004` after the local database volume is deliberately removed. Once the new baseline is applied anywhere shared or hosted, it becomes immutable and all later changes require forward migrations.

## Preserved engineering controls

- Cognito remains the hosted password authority; local development uses fictional identities without passwords.
- PostgreSQL transactions, client idempotency keys, optimistic versions, bounded keyset pagination, append-only audit records, integer money, private files, and short-lived presigned URLs remain.
- The browser never connects directly to PostgreSQL or S3 and never receives hosted administrator credentials.
- Shared Zod contracts validate all API inputs and outputs.

## Consequences

The old local schema and data are intentionally incompatible with this baseline. A future deployment uses newly provisioned accounts. Deployment path, Docker resource, database, header, storage, and configuration names use `pacd-dashboard` rather than the retired slug.
