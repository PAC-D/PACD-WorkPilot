# UI design system

PACD Dashboard uses one compact **Deep Navy Glass Workspace** system across authentication and every functional page. Module-specific palettes, spacing, typography, controls, tables, or surface treatments are prohibited.

## Tokens and density

- Structural navy tokens are `#020b18`, `#061426`, `#0b2038`, `#123a63`, and accent `#3676b8`; light navy is `#e7f0fa`.
- Canvas is `#eef3f8`; translucent surfaces use shared `--surface` and `--surface-strong` tokens with cool translucent borders.
- Inter/system remains the font stack. Caption, label, body, section, page, and metric sizes come only from `packages/ui/src/tokens.css`.
- Spacing follows the 4/8px grid. Standard controls are 36–40px high, table rows target 44px, surface radius is 6px, and control radius is 4px.
- Search, text, date, and select controls use thin stroked outlines without shadows. Labeled form controls use a compact floating label that interrupts the outline, matching the approved reference.
- Authentication is the sole label-layout exception: its dark translucent glass card uses compact labels above controls with transparent backgrounds, avoiding a false solid-color cutout over the glass surface. Its refinement remains isolated to `.login-*` styles and must not alter functional-page controls.
- Glass is restrained to the shell, cards, menus, and dialogs. Cards are flat, minimally rounded stroked surfaces without elevation; only transient overlays may use a restrained shadow.
- Motion is purposeful: 140ms controls, 190ms surfaces, and 220ms dialogs. Reduced-motion preferences disable entrance motion.

Use the shared `AppShell`, `Card`, `DataTable`, `SearchField`, pagination, `MonthPicker`, file uploader, form controls, dialogs, status badges, and empty/loading states. Search and filter controls share one compact toolbar treatment. No module may introduce its own tokens, polling, authorization assumptions, or duplicate shared components.

## Navigation and shell

- User: My Work, Claims & Requests, Profile; notifications and help live in the topbar.
- Admin: Overview, Work & Reports, Claims & Requests, Team, Audit, Profile; notifications and help live in the topbar. Users retain **My Work**. The work page uses Current Work, Previous Work, and Admin-only Reports tabs.
- Topbar help opens a concise role-specific guide. Admin help covers Overview, Work & Reports, submission decisions/payment, Team/Audit, notifications, and profile. User help covers My Work and Previous Work, own claims/requests and resubmission, notifications, and profile. Admin-only instructions never appear in User help.
- The desktop sidebar may collapse to an icon rail. The topbar remains sticky and frosted. Main content uses the shared maximum width and responsive gutters.
- Production assets and links use the root of `https://dashboard.pac-d.com/`. The title is **PACD Dashboard**.

## Functional presentation

Audit tables show the 20 newest matching activities, display a plain numbered page indicator with Previous/Next controls, load another page only after a control is pressed, and reset to Page 1 when Activity or Person changes. Backend cursor mechanics are never exposed in user-facing copy. They use shared status badges for Work, Claim, Request, Account, and Document activity types; optional notes render as `-` when absent. Profile screens render immutable identity data as text and reserve form controls for fields the current user can edit.

The notification bell uses a red unread count, opens a bounded scrollable menu, and routes selected items to the exact entity. Work status uses a labeled select for the assignee; creator-only editing uses a dialog and never changes table order.

Work uses an expandable two-level tree table. Parent chevrons collapse direct children, child rows retain visible inheritance, and search reveals matching parents and children. Creation and editing use dialogs so the table remains the primary workspace.

Previous Work initially shows newest parent groups and opens a compact, scrollable indented parent/child detail dialog on row selection. Person/date filters and shared pagination remain above/below the table. Reports use two required date controls and one Download Excel action.

Overview keeps the daily table unobstructed and places a Filter action at the right side of its header. The action opens a compact white popover containing exact User and Date fields plus Clear and Filter actions. My Work keeps the Admin assignee selector in the page action area and dedicates the toolbar row to full-width search. Claims/Requests keeps search and status on one desktop row. Audit distributes search, activity, and person controls evenly with the same outer margins. These toolbars stack without horizontal page overflow on narrow screens.

The hosted maintenance identity with username `superadmin` is omitted only from Overview's employee rows, progress rows, and user filter. This is presentation-only; Team, Audit, backend records, and authorization remain unchanged.

Dialogs use a solid white surface, and floating-label cutouts use that exact white background. While any shared dialog is open, document scrolling is locked and only explicitly scrollable dialog content may move. Create-work Notes starts at the same height as adjacent controls and remains vertically resizable.

Claims & Requests keeps history as the primary content. Creation opens from a circular, accessible Add new action into the shared dialog; the action uses the light navy surface token at rest, changes to navy with a white icon on hover, and uses only its accessible label/native title so no custom tooltip can overlap the toolbar.

Hosted Create Account places Temporary password immediately after Role and keeps the Create account action on its own full-width row below the fields. Local development does not render a password field.

Every password control provides an accessible eye toggle with visible pressed state and preserves native text selection plus keyboard/context-menu copy and paste. The application never copies credentials to the clipboard automatically.
