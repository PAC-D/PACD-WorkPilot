# Architecture and boundaries

```text
Browser React/Vite SPA
  -> typed fetch + TanStack Query
  -> Hono TypeScript API
  -> DashboardService transactions and authorization
  -> PostgreSQL 16

Hosted identity: Cognito
Hosted files: private S3 presigned operations
Local identity/files: development-only adapters
```

One modular monolith owns accounts, work, submissions, notifications, audit, and files. HTTP handlers validate shared contracts and stay thin. Service methods own business rules and transactions. Parameterized SQL owns explicit access patterns.

The approved production deployment is one Mumbai Lightsail host with Docker Compose, private PostgreSQL, host Nginx/TLS, Cognito, and private S3. It is served directly at `https://dashboard.pac-d.com/` with a same-origin `/api/v1`; no path prefix is used. No Redis, managed database, load balancer, custom password store, timer polling, or microservice split is approved.
