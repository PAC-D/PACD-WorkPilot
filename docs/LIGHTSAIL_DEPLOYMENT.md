# PACD Dashboard Lightsail deployment outline

ADR-0009 approves the version 2 cutover after the release gates, backup/restore drill, bootstrap, and deployed smoke tests pass.

Intended boundary:

- repository directory: `/srv/pacd-projects/PACD-Dashboard`;
- URL: `https://dashboard.pac-d.com/`;
- loopback web upstream: `127.0.0.1:8080`;
- Docker project: `pacd-dashboard`;
- AWS region: `ap-south-1`;
- private PostgreSQL network and private S3 bucket;
- Cognito as the sole password authority.

Before deployment: back up the old database, deployment metadata, and host Nginx; restore-test the logical backup; validate the exact Compose model; verify ports 3000/5432/8080 are not public; create one Cognito identity and bootstrap its `ADMIN` profile using `apps/api/src/db/bootstrap-admin.ts`; then smoke-test the new domain and every existing site after a graceful Nginx reload.

The old `/workpilot` locations must be removed from `registration.pac-d.com` without changing its unrelated routes. The old WorkPilot containers, volume, and deployment directory may be removed only after backup, successful cutover, and smoke tests.
