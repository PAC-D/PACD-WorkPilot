# Open decisions

Do not invent answers for these items.

| Decision | Current baseline |
|---|---|
| Production session/token duration | Existing Cognito configuration was retained for the cutover; explicit duration review remains open |
| File retention | No automatic deletion until policy approval |
| Malware scanning/quarantine | Design required before hosted file launch |
| Payment reference | Optional text |
| Request category additions | Require contract change; `OTHER` is submission-specific |
| Hosted backup schedule/retention | One restore-tested cutover backup exists at `/srv/pacd-backups/pacd-dashboard-cutover-20261209T162228Z`; recurring schedule and retention remain open |
| Production URL cutover | Resolved by ADR-0009: `https://dashboard.pac-d.com/` with same-origin `/api/v1` |
| Bootstrap email address | Plus-address delivery is verified. Production still uses `tohasiddique@pac-d.com` because runtime IAM cannot call `cognito-idp:AdminUpdateUserAttributes`; update Cognito through an authorized console session, then synchronize PostgreSQL to `tohasiddique+sa@pac-d.com` |
