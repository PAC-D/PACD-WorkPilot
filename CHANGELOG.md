# Changelog

## 2026-12-11 — User-facing page numbers

- Replaced the technical “Cursor-based results” label with a clear Page 1, Page 2, and later page indicator across shared pagination.
- Retained efficient signed keyset cursors internally while exposing only familiar Previous, current page number, and Next controls.

## 2026-12-11 — Paginated Audit

- Audit now loads the latest 20 matching activities and requests older/newer keyset pages only when Next or Previous is pressed.
- Activity and Person filter changes reset Audit to the newest page, while signed cursors remain bound to those server-side filters.

## 2026-12-11 — Dialog background scroll lock

- Updated the shared dialog so every popup locks page scrolling behind its backdrop and restores the prior document state when the final dialog closes.
- Removed inactive local database/build/log artifacts and an empty obsolete folder while preserving dependencies, environment configuration, application data, uploads, and backups.

## 2026-12-11 — Role-specific help

- Replaced the mostly shared help dialog with separate concise Admin and User operating guides.
- Admin help now covers Overview, Work & Reports, submission review/payment, Team/Audit, notifications, and profile; User help covers own work/history, submissions/resubmission, notifications, and profile.

## 2026-12-10 — Previous Work and Admin Excel reports

- Added transactional work status intervals and a forward migration so previous-work dates include creation, start, completion, pending, and active overlap.
- Added parent-group keyset pagination with Admin person/date filters and User own-assigned history only.
- Added clickable parent/child detail dialogs with notes and creator-only editing from Previous Work.
- Renamed the Admin navigation destination to Work & Reports and added Current Work, Previous Work, and Admin-only Reports tabs.
- Added required-period `.xlsx` generation with a summary sheet and separate role-prefixed employee sheets.

## 2026-12-10 — Admin Overview work detail and creation-date reporting

- Hid the fixed `superadmin` maintenance identity only from Overview employee/progress rows and its user filter; backend data, Team, Audit, and authorization remain unchanged.
- Raised the Team Status card only while its filter popover is open so the popup remains above the following Work Progress table.
- Made each Admin Overview team row keyboard- and pointer-clickable, opening a bounded, scrollable parent-first work tree with creation time, approximate due date, active time, notes, status, and overdue indicators.
- Added a conditional Claims & Requests action in the work-detail dialog when that person has submissions.
- Changed the Overview Date filter from approximate due date to a Dhaka creation-date cutoff; unfinished work now carries forward until completed.
- Added a compact per-person progress table for created, completed, overdue, and remaining work.
- Added a dedicated current start-time column, retained total accumulated active time separately, and made user notes explicit in the clickable work-detail tree.
- Removed the redundant creation timestamp from the Active time column now that Start time has its own column.
- Added `0005_overview_created_work.sql` for the Overview assignee/creation-time access pattern and updated the shared Overview response contract.

## 2026-12-10 - Password visibility and native clipboard behavior

- Added a reusable accessible eye show/hide control to the hosted Temporary password field and all three Profile password-change fields.
- Confirmed sign-in and first-password creation retain their existing accessible eye controls, covering every password surface in the web application.
- Kept password inputs as native selectable controls so keyboard and context-menu copy/paste work normally; no automatic clipboard write, password persistence, logging, audit payload, or new transport was introduced.
- No API contract, authorization rule, dependency, or database migration changed.

## 2026-12-10 - Hosted temporary-password account creation field

- Added the existing hosted Cognito temporary-password requirement to the Create Account dialog immediately after Role and moved the submit action to a dedicated lower row.
- Kept local development account creation password-free and changed the web client to send the hosted account contract only when Cognito mode is active.
- Added precise browser and shared-schema guidance for the 12–256 character uppercase, lowercase, number, special-character, and no-space requirements.
- Preserved the security boundary: the temporary password is sent only over the authenticated account-creation request to Cognito and is never stored, logged, audited, or returned.
- No endpoint, permission, dependency, or database migration changed.

## 2026-12-10 - S3 origin cutover and isolated sign-in refinement

- Confirmed `tohasiddique+sa@pac-d.com` successfully delivers to the base PACD mailbox, resolving the plus-address routing question.
- Emptied the existing PACD file bucket through the AWS Console and replaced its CORS origin with `https://dashboard.pac-d.com`; external preflight verification returns `200` for the dashboard origin and `403` for the retired registration origin.
- Left attachment workflow acceptance to the product owner as requested; no automated claim/request upload was created during this change.
- Refined only the authentication surface into a quieter, compact Deep Navy glass treatment with a subtle grid, restrained translucent panel/card, stroked inputs, and compact labels above controls.
- Removed the sign-in page's hard-coded floating-label background, so authentication labels remain transparent and cannot mismatch the underlying glass surface. No functional-page or application-shell UI changed.
- Updated the production `superadmin` Cognito identity to the verified `tohasiddique+sa@pac-d.com` address through the authorized AWS Console, then synchronized PostgreSQL after verifying the immutable Cognito subject. Both stores now match, `email_verified` is `true`, and the database change has an append-only audit record.
- Lint, typecheck, all 45 unit tests, and the production build pass. No API contract, authorization rule, dependency, or database migration changed.

## 2026-12-09 - Production cutover state and next-session handoff

- Deployed commit `b0fcd79` as PACD Dashboard version 2 at `https://dashboard.pac-d.com/` on the existing Mumbai Lightsail host. Root and deep-link smoke tests return `200`; unauthenticated `/api/v1/me` correctly returns `401`.
- Issued the dedicated `dashboard.pac-d.com` TLS certificate, installed the isolated Nginx virtual host, and exposed only the web container on `127.0.0.1:8080`. The API and PostgreSQL have no host port bindings, and `nginx -t` passes.
- Replaced the hosted database with the fresh version 2 baseline and bootstrapped exactly one local account row: username `superadmin`, employee code `ADMIN-000`, display name `Super Admin`, role `ADMIN`. `SUPER_ADMIN` remains invalid.
- Replaced the three known legacy Cognito identities with one `superadmin` Cognito identity using the supplied temporary password without logging or storing it. First sign-in must replace the temporary password.
- Kept the bootstrap email at `tohasiddique@pac-d.com`. Changing it to `tohasiddique+sa@pac-d.com` remains pending until delivery to the plus address is verified from an external sender.
- Removed only the retired WorkPilot Nginx locations, containers, PostgreSQL volume, Docker images, and `/srv/pacd-projects/PACD-WorkPilot` deployment directory. The retired `https://registration.pac-d.com/workpilot/` route now returns `404`.
- Preserved the unrelated registration root, Matalan, and Primark sites and did not create another application URL, API, hosted service, identity pool, or storage bucket.
- Retained the restore-tested rollback package at `/srv/pacd-backups/pacd-dashboard-cutover-20261209T162228Z`, including the PostgreSQL custom dump, prior Nginx configuration, deployment archive, environment backup, and restore-test evidence.
- Confirmed the new `pacd-dashboard` web, API, and healthy PostgreSQL containers are running. The local repository is clean after removing all one-time cutover helpers.
- Verification completed: production dependency audit has no known vulnerabilities; type checks, 45 unit tests, six PostgreSQL integration tests, the production build, Nginx validation, and public route smoke tests passed.
- **Remaining blocker:** the existing private S3 bucket still permits browser CORS from `https://registration.pac-d.com` and rejects `https://dashboard.pac-d.com`. The existing runtime IAM identity lacks `s3:GetBucketCORS` and `s3:PutBucketCORS`, so hosted attachment upload is not ready and legacy bucket-object deletion is unconfirmed. Do not share AWS access keys; complete the exact bucket CORS/object cleanup through the AWS Console or temporary bucket-scoped IAM permissions, verify both origins, then remove the temporary permissions.
- No application API contract, authorization rule, or database migration changed during the deployment itself.

## 2026-12-09 - Direct dashboard domain cutover preparation

- Accepted ADR-0009 for a fresh version 2 deployment at `https://dashboard.pac-d.com/` using the existing Lightsail host, Cognito pool, private S3 bucket, and loopback web port.
- Changed production frontend/API paths from the retired prefixed registration-domain route to root assets and same-origin `/api/v1`.
- Added the isolated `dashboard.pac-d.com` Nginx/TLS template and retired the registration-domain PACD Dashboard location template.
- Reaffirmed that the bootstrap identity has role `ADMIN`; “Super Admin” is only its display name and `SUPER_ADMIN` remains invalid.
- Updated Hono and its Node adapter to patched releases and pinned the patched XML parser transitively used by Amplify; the production dependency audit reports no known vulnerabilities.
- Documented destructive cutover scope, backup/restore, unrelated-site protection, and rollback requirements. No application API, authorization rule, or database migration changed.

## 2026-12-08 - Clean local data and resilient audit errors

- Corrected retained submission audit classification by falling back to the append-only audit snapshot when the live claim or request no longer exists.
- Excluded unsupported historical audit entity types from the bounded audit response instead of violating the shared response schema.
- Added centralized client response parsing so malformed or unreadable responses show concise recovery guidance rather than raw Zod diagnostics.
- Added an integration regression for retained claim audit rows and reset local application data to one fresh `Local Admin` account.

## 2026-12-08 - Indexed daily Overview filters and surface corrections

- Replaced the always-visible Overview controls with a compact table-header filter popover for one active user and one exact date.
- Made the default Overview use the current Dhaka date while carrying all unfinished `DOING` work forward and preserving total accumulated active time.
- Added validated `accountSub`/`date` Overview query parameters and forward migration `0004_overview_filters.sql` with the matching account/status/date index.
- Removed the custom Add Claim tooltip that could overlap the Claims & Requests toolbar.
- Made cards solid white and changed floating-label cutouts to inherit the exact local surface color across cards, dialogs, popovers, and the canvas.
- Updated contracts, authorization/integration tests, product/API/data/UI/acceptance documentation, and the changelog.

## 2026-12-08 - Responsive toolbar and dialog corrections

- Added Admin Overview search with inclusive approximate-due-date filtering for the currently authorized team-work result.
- Moved the My Work assignee selector into the top-right page actions, gave search the full toolbar row, and reduced initial Notes height to match adjacent create-work controls.
- Locked Claims & Requests search/status and Audit search/activity/person into responsive grids that fill available width evenly and stack on narrow screens.
- Made dialogs solid white so floating-label cutouts match their background exactly and improved page-header wrapping for small screens.
- Updated product, UI, acceptance, and changelog documentation. No API contract, authorization rule, dependency, or migration changed.

## 2026-12-08 - Minimal stroked control refinement

- Replaced rounded, shadowed search, input, date, and dropdown treatments with thin stroked controls, 4px corners, and shadow-free surfaces.
- Added consistent floating outline labels to shared form fields and date/month controls based on the approved reference.
- Reduced card and dialog corner radii, removed card hover elevation and topbar/control shadows, and retained restrained elevation only for transient overlays.
- Updated the canonical UI design rules. No behavior, API contract, dependency, or migration changed.

## 2026-12-08 - Compact deep-navy glass design system

- Established one standalone Deep Navy Glass Workspace system across the shell and functional pages with canonical color, surface, radius, shadow, typography, spacing, density, and motion tokens.
- Deepened the navigation palette, added restrained frosted surfaces, standardized 36px controls and 44px table rows, tightened page gutters, and made the desktop sidebar collapsible.
- Added the shared compact `SearchField` and consistent search/filter toolbars for work, claims/requests, team, and audit without adding an API or recurring fetch.
- Reworked work into an expandable two-level tree with compact inheritance cues, truncated secondary notes, automatic search reveal, and dialog-based creation/editing.
- Moved account creation into a dialog, kept tables as the primary workspace, refined notification/dialog surfaces, and preserved reduced-motion and accessible focus behavior.
- Updated the canonical UI design system, closed the deferred-redesign decision, and refreshed the repository status. No API contract, authorization rule, dependency, or database migration changed.

## 2026-12-08 - Topbar notifications and creator/assignee work rules

- Moved notifications from sidebar navigation into a topbar bell with a red unread count, scrollable history, recipient-owned read/delete actions, and exact work/submission navigation.
- Added concise role-aware help in the topbar and surfaced field-specific validation messages, including username and email format guidance.
- Restricted work detail editing to its creator and status changes to its assignee, replaced status cycling with a dropdown, and preserved creation-order rows across status changes.
- Exposed child-work context in Admin views and blocked parent completion until all children are done in both service logic and PostgreSQL.
- Added forward migration `0003_work_rules.sql`, shared row targeting support, authorization/invariant tests, and updated product, security, data, API, cache-adjacent UI, and implementation documentation.

## 2026-12-06 - Functional workflow refinements

- Kept the established shell and design tokens while refining the Overview, My Work, Claims & Requests, Notifications, Team, Audit, and Profile functions.
- Added required approximate work due dates, reason-required date changes, persistent DOING-time accumulation, clearer parent/subwork presentation, and Overview upcoming/idle states.
- Added conditional custom categories, create-then-upload proof documents, private PDF/image review with image zoom, and server-confirmed approval/rejection from the review dialog.
- Added contextual recipient-owned notifications with exact claim/request/work type, initiating person, and non-audited deletion.
- Added account editing and safeguarded deletion, self-service display-name updates, and Cognito password changes without making local identities store passwords.
- Added key-audit filtering by exact activity type/person and readable actor names while excluding notification noise.
- Improved Audit readability with colored Work/Claim/Request/Account/Document chips and blank-note placeholders.
- Refined Profile UX so immutable identity values render as readable text and only editable values use form fields.
- Moved claim/request creation into an Add new dialog opened by a circular plus action, keeping history visible as the default page content.
- Gave the Add new action a light surfaced treatment and darker hover state so it remains distinct from the page background.
- Added forward migration `0002_functional_refinements.sql`; updated shared Zod contracts, API routes, authorization, indexes, tests, and canonical documentation.

## 2026-12-04 - PACD Dashboard functional baseline

- Renamed the product and tracked technical identifiers to PACD Dashboard.
- Accepted ADR-0008 for the fresh pre-launch database, two-role authorization model, combined work domain, combined submissions, private notifications, and removal of live transport/polling.
- Replaced the four unused local migrations with `0001_baseline.sql` for accounts, work, submissions, files, notifications, audit, and idempotency.
- Added shared Zod contracts and Hono routes for account administration, two-level work, claims/requests as submissions, decisions/payment, notification inbox, overview, audit, and private files.
- Preserved Cognito/S3 boundaries, transactions, keyset pagination, optimistic versions, idempotency, integer money, and append-only audit.
- Removed the old backend service, project/activity schema, granular grants/scopes, separate claim/request routes, outbox, PostgreSQL event stream, and recurring refresh design.
- Unit tests, lint, type checking, and production build pass. PostgreSQL integration remains pending because Docker and local database configuration were unavailable in the implementation environment.

## 2026-11-24 - Simpler tasks, scoped Admin visibility and private attachments
- Added ADR-0007 and migration `0004_simplified_work.sql` for task tags and dates, directional Admin visibility, request attachments, project name search, and post-commit event hints.
- Added employee-owned project creation, project and task editing, Super Admin tag/assignment controls, employee dashboard summaries, and pending claim/request sections.
- Added private local PDF/image uploads and request attachments through the existing file service; hosted S3 finalization checks object signatures and emits an invalidation event.
- Added an authenticated, per-event-authorized SSE stream for prompt connected-client updates with reconnect/focus reconciliation.
- Verified migrations, scoped visibility, notification payloads, local API workflows, live stream isolation, and all static/unit/build gates against an isolated temporary PostgreSQL cluster.

## 2026-11-10 - Canonical routes and hosted authentication challenge contract
- Replaced in-memory page selection with canonical History API routes for dashboard, work, people, projects, claims, requests, reports, administration, settings, audit and profile.
- Added permission-aware direct-route resolution, browser Back/Forward support, accessible anchors, and explicit 403/404 states without adding a routing dependency.
- Added shared Zod contracts for Cognito-style `NEW_PASSWORD_REQUIRED` outcomes and matching first-login replacement passwords without storing credentials.
- Recorded `eu-north-1`, Cognito email invitations, 7-day temporary credentials, and the approved 12-character mixed-complexity password policy.
- Documented the hosted SPA fallback requirement and temporary-password security boundary.
- No API endpoint, database migration, AWS resource or hosted credential was added.

## 2026-11-10 - AWS staging application adapters
- Accepted ADR-0005 for configurable Cognito and private S3 application adapters in `eu-north-1` without provisioning AWS resources.
- Added modular Amplify sign-in, forced first-password replacement, sign-out and bearer-token attachment while preserving local fictional identity mode.
- Added API-side Cognito access-token verification followed by authoritative PostgreSQL profile and grant loading.
- Added Cognito administrator provisioning with email invitations, immutable subject binding and compensating cleanup on database failure.
- Added private claim attachment presigning, direct S3 upload, exact metadata finalization, audited metadata and short-lived authorized downloads.
- Added the shared file uploader, hosted configuration validation, tests and deployment documentation; no AWS resource or credential was created.

## 2026-11-09 - Local API connection feedback
- Fixed the local login screen remaining indefinitely on "Loading local identities" when the API is unavailable.
- Added an actionable API connection error and retry control without adding polling.
- Made API startup reporting wait for a successful port bind and handle port conflicts without an unhandled error.

## 2026-11-09 - Local database application integration
- Removed dashboard fixtures, preview-role controls and placeholder module screens from the frontend.
- Connected local sign-in, navigation, dashboard aggregates, users, departments, projects, assignments, work, claims, requests and audit views to the Hono/PostgreSQL API.
- Added shared Zod contracts, signed keyset cursors, bounded PostgreSQL queries and database-backed empty states.
- Added transactional create and core submit/review paths with idempotency records, append-only audit rows and outbox events.
- Changed the local seed to one fictional Super Admin profile and disabled the two legacy seed identities without deleting their historical records.
- Preserved the prohibition on hardcoded credentials and custom password storage; hosted password lifecycle remains an identity-adapter responsibility.
- Added local cursor-secret configuration and updated local-development documentation.

## 2026-11-09 - Local PostgreSQL runtime foundation
- Accepted ADR-0004, replacing the DynamoDB-specific baseline with portable PostgreSQL and keeping the hosted provider undecided.
- Added Docker Compose local PostgreSQL, placeholder-only environment configuration, versioned checksum-verified SQL migrations, and a bounded `pg` connection pool.
- Added platform, projects/work, and claims/requests/files relational schemas with foreign keys, check constraints, indexes, append-only audit enforcement, idempotency records, and a transactional outbox.
- Added a local Hono Node server plus database migration, readiness and integration-test commands.
- Added a development-only fictional identity adapter, idempotent seed command, browser CORS policy, and beginner local-run guide.
- Updated architecture, API pagination, testing, runbook, AWS candidate deployment, and frontend handoff documentation.
- No AWS, VPS, Supabase, or other hosted resource was created.

## 2026-11-09 - Login and backend policy foundation
- Added an original responsive PACD Dashboard login screen with accessible username/password controls, restrained motion, reduced-motion support, and a development-only dashboard preview.
- Added an authentication adapter boundary without storing passwords or introducing a custom identity database.
- Added shared Zod contracts for sign-in validation, standard errors, cursor pagination, date ranges, billing months, and 5 MB PDF/DOCX/JPG/PNG upload intents.
- Added shared `DatePicker` and `MonthPicker` controls for reuse across modules.
- Added the initial Hono API boundary for `/api/v1/me` and authorization policy tests covering own/other, scoped/unscoped, explicit Admin grants, and self-approval denial.
- Recorded product-owner decisions for Admin read visibility, request management, claim defaults, upload policy, and deferred MFA in ADR-0003.
- No database migration or AWS resource was created.

## 2026-11-09 - Typography and brand polish
- Centralized the approved font family, type scale, weights, line heights, colors, and motion timing in `packages/ui/src/tokens.css`.
- Normalized dashboard headings, labels, metrics, controls, tables, and chart text to remove inconsistent sizing and unnecessary bold weight.
- Replaced the sidebar text wordmark with the supplied PACD logo and added the supplied favicon to browser metadata.
- Reduced horizontal dashboard gutters and removed the fixed content width so wide screens use space more efficiently.
- Added restrained CSS entrance, hover, and brand transitions with a reduced-motion fallback.
- Updated the UI design documentation and README; no API, permission, data, or infrastructure contract changed.

## 2026-11-09 - Frontend foundation with role dashboards
- Bootstrapped the pnpm workspace with strict TypeScript, React, Vite, Tailwind CSS, TanStack Query, Zod, Lucide, and Recharts.
- Added shared contract schemas for the three roles, the documented permission catalog, and existing workflow statuses.
- Added shared UI primitives and responsive USER, ADMIN, and SUPER_ADMIN dashboard previews with typed fictional data.
- Added permission-driven navigation, scoped Admin behavior, self-approval messaging, accessible chart tables, responsive navigation, and CSS-controlled paper texture using locked color tokens.
- Added role and permission tests, no-polling query defaults, and production build scripts.
- Documented every demo-data seam and required backend replacement in `docs/FRONTEND_BACKEND_HANDOFF.md`.
- No backend endpoint, permission, database model, event schema, migration, or AWS resource changed.

## 2026-11-09 - Documentation baseline v1.0
- Locked product modules and three-role permission model.
- Documented AWS cost-conscious event-driven stack and strict no-polling rule.
- Created UX tokens, data model, API contract, security policy, and testing criteria.
- No executable application code included.
