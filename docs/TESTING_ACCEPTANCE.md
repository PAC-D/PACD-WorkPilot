# Testing and acceptance

Required levels: contract/unit, PostgreSQL integration, API workflow, browser workflow, security, accessibility, backup/restore, and deployed smoke tests.

Critical cases:

1. User cannot read or edit another user's work, submission, file, or notification.
2. User cannot assign work to another account; Admin can and one notification is created.
3. Admin cannot decide or pay their own submission.
4. Concurrent decisions yield one transition and one decision audit record.
5. Idempotent retry creates neither duplicate entity nor duplicate notification.
6. Only approved claims become paid; requests never become paid.
7. Claim/request fields and categories are mutually validated; `OTHER` requires its label.
8. Work depth cannot exceed parent plus one subwork level.
9. Lists are bounded, indexed, and reject cursor tampering.
10. Files reject unauthorized owner, fourth file, disallowed MIME, wrong extension, wrong byte count, and oversized content.
11. Deactivated accounts cannot authenticate.
12. Audit mutation is rejected.
13. Idle browser trace has no recurring data requests.
14. Navigation/focus/reconnect/manual refresh reconciles current data.
15. Production root URL, same-origin API, deep links, and unrelated host sites pass smoke tests; the retired registration-domain route is absent.
16. Approximate due dates are required; changing one without a reason fails; DOING time accumulates across repeated intervals.
17. Notification and account deletion enforce recipient/history/self/last-Admin boundaries.
18. Audit filters bind their cursors to type/person and omit notification read/delete noise.
19. Only the work creator can edit details; only the assignee can change status, including Admin-created assignments.
20. Work list order remains creation-stable after updates, and parent completion fails until every child is done.
21. Notification read/delete operations reject another recipient and an owned notification opens its exact work or submission target.
22. Validation responses surface the first field-specific message instead of only a generic submission error.
23. Compact search/filter toolbars remain keyboard accessible, clearable, and limited to the current authorized bounded result set.
24. Work parent collapse/search preserves hierarchy, reveals matching children, and exact-notification navigation expands a hidden target.
25. Sidebar, dialogs, menus, and surface entrance motion respect reduced-motion preferences and retain visible keyboard focus.
26. Overview defaults to Dhaka today, carries every current `DOING` item with total active time, and applies exact account/date filters server-side through the matching index without interval polling.
27. Work, submission, and audit toolbars use their intended single-row desktop grids and stack without page overflow on narrow screens.
28. Retained claim/request audit entries remain correctly classified after their live submission is removed, and response-schema failures show a concise retry message rather than raw validation data.
29. Users can page and date-filter only their assigned work history; Admins can filter organization history, with parent/child groups kept together.
30. Status intervals match work created, pending, active, or completed on a selected Dhaka date; status changes create exactly one next interval transactionally.
31. Only Admins can generate a required-period Excel report, and its summary and per-employee sheets contain the matching bounded work rows.
32. Audit initially loads the latest 20 matching activities, shows Page 1 without technical cursor terminology, fetches older records only after Next, supports Previous, and resets to Page 1 when Activity or Person changes.

Release gates: lint, typecheck, unit tests, integration tests, browser tests, build, dependency audit, accessibility audit, restore test, and deployment smoke test.
