# PACD Dashboard Lightsail deployment outline

Deployment is deferred until the local rebuild and tests pass.

Intended boundary:

- repository directory: `/srv/pacd-projects/PACD-Dashboard`;
- URL: `https://registration.pac-d.com/pacd-dashboard/`;
- loopback web upstream: `127.0.0.1:8080`;
- Docker project: `pacd-dashboard`;
- AWS region: `ap-south-1`;
- private PostgreSQL network and private S3 bucket;
- Cognito as the sole password authority.

Before deployment: snapshot the instance, back up host Nginx, validate the exact Compose model, restore-test a logical backup, verify ports 3000/5432/8080 are not public, bootstrap one Admin using `apps/api/src/db/bootstrap-admin.ts`, and smoke-test every existing site after a graceful Nginx reload.

The current local implementation must not be deployed until the transitional frontend is replaced and all release gates pass.
