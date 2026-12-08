# Local development

Prerequisites: repository Node version, pnpm `12.18.0`, and Docker.

```bash
cp .env.example .env
# Replace POSTGRES_PASSWORD and CURSOR_SECRET with distinct random local values.
pnpm install
pnpm db:up
pnpm db:migrate
pnpm db:seed
pnpm dev
```

The seed creates one fictional `Local Admin` with username `admin` and no password. Local requests use `X-PACD-Dashboard-Local-User: local-admin`; production rejects local authentication.

ADR-0008 authorizes a one-time fresh local volume. Resolve and inspect the exact Compose project and volume before deleting it. Never make volume deletion a routine script.

Docker is required for migrations and integration tests. If Docker is unavailable, unit tests, type checking, and builds may still run, but database behavior is not verified.
