# PACD Dashboard

PACD Dashboard is a small internal application for at most 10 active PACD accounts. It combines assigned work, expense claims, internal requests, and private notifications in one application.

Status: functional pre-launch implementation in progress. The baseline is defined in [RevisedReadme.md](RevisedReadme.md) and accepted by [ADR-0008](docs/adr/0008-pacd-dashboard-fresh-baseline.md). The frontend uses the approved compact Deep Navy Glass Workspace design system.

## Functional baseline

- Roles: `USER` and `ADMIN`.
- Work: one table with top-level work and one subwork level; `TODO`, `DOING`, `DONE`.
- Work history: parent-group pagination with own-assigned access for Users and organization filters for Admins.
- Reports: Admin-only, required-period Excel export with summary and per-employee sheets.
- Submissions: one domain with `CLAIM` and `REQUEST` kinds.
- Claims: Internet Allowance, Travel Allowance, Mobile Allowance, or Other.
- Requests: Software Installation, Leave, API Access, Purchase, IT Support, General, or Other.
- Notifications: private records for work assignment and submission receipt/update.
- Refresh: mutation invalidation, navigation, focus, reconnect, and manual refresh; no timer polling or live stream.
- Identity: fictional local identities; Cognito remains the hosted password authority.
- Files: private local adapter or private S3 with short-lived authorization.
- Reliability: PostgreSQL transactions, idempotency keys, optimistic versions, keyset pagination, and append-only audit.

## Repository map

```text
apps/api/                  Hono API, domain service, identity and file adapters
apps/api/migrations/       Fresh PostgreSQL baseline
apps/web/                  Transitional React/Vite client
packages/contracts/        Shared Zod contracts
packages/ui/               Shared UI controls and tokens
deploy/                    Container and Nginx configuration
docs/                      Product, security, operations, and ADRs
```

Important functional entry points:

- `apps/api/src/app.ts`: HTTP routes and standardized error handling.
- `apps/api/src/modules/dashboard-service.ts`: transactions, authorization, work, submissions, notifications, accounts, overview, and audit.
- `apps/api/migrations/0001_baseline.sql`: current schema and indexes.
- `packages/contracts/src/core.ts`: shared functional schemas.
- `apps/api/src/files/file-service.ts`: private attachment authorization.

## Local development

Prerequisites:

- Node.js version from `.node-version`;
- pnpm `12.18.0`;
- Docker Desktop or Docker Engine.

```bash
cp .env.example .env
# Replace POSTGRES_PASSWORD and CURSOR_SECRET with separate local random values.
pnpm install
pnpm db:up
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Open `http://127.0.0.1:5173`. The API listens on `http://127.0.0.1:3000`. The seed creates one fictional `Local Admin` account and no password.

This baseline deliberately replaces the old pre-launch database. If an old local volume exists, inspect and remove only that exact application volume before running the new migration. Docker is not available in every development environment, so the reset is not automated by a repository script.

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
```

Integration tests require the fresh PostgreSQL baseline. Do not report the application as production-ready until backup/restore, browser workflows, accessibility, and deployed smoke tests pass.

## Hosted boundary

The approved hosted topology is one shared Mumbai Lightsail host, Docker Compose, private PostgreSQL, Cognito, private S3, and host Nginx. Production is served directly from `https://dashboard.pac-d.com/`; the API remains same-origin at `/api/v1`. No additional hosted API or application platform is introduced.

Do not add Redis, another database platform, a custom password store, public object storage, timer polling, or a new hosted service without an approved ADR.

## Change protocol

Read [AGENTS.md](AGENTS.md) before implementation. Product behavior comes from [RevisedReadme.md](RevisedReadme.md) and the updated canonical specifications. Every change must preserve server-side authorization, negative ownership tests, self-approval denial, bounded indexed queries, audit, idempotency where relevant, and documentation accuracy.

## Contract and migration note

ADR-0008 authorizes replacing the unused local migrations with `0001_baseline.sql`. Once this baseline is applied to any shared or hosted environment, it is immutable and later schema changes require new numbered forward migrations.
