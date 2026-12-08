# UI design system

The frontend redesign is deferred. Existing shared tokens and accessible components remain the only approved visual foundation.

Preserve the locked navy palette, Inter/system font stack, 4/8px spacing, accessible focus, reduced motion, and shared `AppShell`, `DataTable`, pagination, `MonthPicker`, file uploader, form controls, dialogs, status badges, and empty/loading states.

Future navigation:

- User: My Work, Claims & Requests, Profile; notifications and help live in the topbar.
- Admin: Overview, My Work, Claims & Requests, Team, Audit, Profile; notifications and help live in the topbar.

Production assets and links use the `/pacd-dashboard/` prefix. The title is **PACD Dashboard**. No module may introduce its own tokens, polling, authorization assumptions, or duplicate shared components.

Audit tables use shared status badges for Work, Claim, Request, Account, and Document activity types; optional notes render as `-` when absent. Profile screens render immutable identity data as text and reserve form controls for fields the current user can actually edit.

The notification bell uses a red unread count, opens a bounded scrollable menu, and routes selected items to the exact entity. Work status uses a labeled select for the assignee; creator-only editing uses a dialog and never changes table order.

Claims & Requests keeps history as the primary page content. Creation opens from a circular, accessible Add new action into the shared dialog; the action uses the light navy surface token at rest, changes to navy with a white icon on hover, and exposes an `Add new` hover/focus tooltip.
