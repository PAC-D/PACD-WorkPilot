# AWS deployment cost boundary

The future deployment reuses the existing Mumbai Lightsail instance, domain, Nginx, and certificate. Application-specific hosted services are Cognito and a private S3 bucket. At no more than 10 accounts, incremental cost should remain negligible but must be measured.

Approved components:

- existing Lightsail instance with Docker Compose;
- one Hono API process;
- private PostgreSQL 16 container;
- Cognito User Pool with public signup and delivery disabled;
- private encrypted S3 attachment bucket;
- external restore-tested logical database backup.

Do not add a second instance, RDS, Redis, SES, load balancer, CloudFront, API Gateway, Lambda, AppSync, or another platform without a new ADR and cost approval.
