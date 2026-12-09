# ADR-0009: Direct dashboard domain and version 2 cutover

**Status:** Accepted by product owner | **Date:** 2026-12-09

## Context

The superseded WorkPilot deployment is currently served from `https://registration.pac-d.com/workpilot/` on the approved shared Mumbai Lightsail instance. ADR-0008 replaced that product and data model with PACD Dashboard version 2, removed the `SUPER_ADMIN` role, and retained only `USER` and `ADMIN`.

The product owner approved a fresh hosted cutover with no old application data or identities retained. `dashboard.pac-d.com` already resolves to the same Lightsail instance. Other projects and routes on the shared host remain outside scope.

## Decision

- Serve PACD Dashboard directly from `https://dashboard.pac-d.com/`; use the same origin at `/api/v1` and no deployment path prefix.
- Reuse the existing Lightsail instance, loopback port `127.0.0.1:8080`, Cognito User Pool/app client, private S3 bucket, and scoped runtime IAM credentials. Do not create another application URL, API, instance, database service, bucket, or identity pool.
- Deploy under `/srv/pacd-projects/PACD-Dashboard` with Docker Compose project `pacd-dashboard` and a fresh private PostgreSQL volume.
- Bootstrap exactly one hosted account with username `superadmin`, employee code `ADMIN-000`, display name `Super Admin`, and role `ADMIN`. The display name does not create a third role.
- Suppress Cognito delivery and pass the supplied temporary password directly to Cognito without logging, storing, auditing, or returning it. First sign-in must replace it.
- Remove only the `/workpilot` Nginx locations from `registration.pac-d.com`. Preserve every unrelated virtual host, route, container, directory, certificate, and API.
- After a verified backup/restore drill and successful dashboard smoke test, remove the old WorkPilot containers, database volume, deployment directory, Cognito users, and S3 objects. Reuse the emptied Cognito pool and bucket for version 2.
- Obtain a dedicated TLS certificate for `dashboard.pac-d.com` using the existing host Nginx and Certbot installation.

## Operational controls

- Back up the old PostgreSQL database, Nginx configuration, and deployment metadata before destructive work. Keep the backup outside the deleted deployment directory for rollback.
- Validate every Nginx edit with `nginx -t`, reload gracefully, and smoke-test unrelated existing sites.
- Keep PostgreSQL and the API private; publish only the web container on loopback port `8080`.
- Hosted authentication remains Cognito-only and local authentication remains impossible in production.

## Consequences

The retired registration-domain route is intentionally removed rather than redirected. Existing WorkPilot data and identities are intentionally incompatible and are not migrated. Rollback uses the retained pre-cutover backup and exact Nginx backup; it does not merge version 2 data into the old schema.
