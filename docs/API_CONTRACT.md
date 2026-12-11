# PACD Dashboard HTTP API

Base URL: `/api/v1` locally and at `https://dashboard.pac-d.com/api/v1`. UTF-8 JSON, shared Zod validation, authenticated server-side authorization.

## Responses

- List: `{data:[...],page:{limit,nextCursor,hasMore}}`.
- Record: `{data:{...}}`.
- Error: `{error:{code,message,requestId,details?}}`.
- Lists default to 20 and cap at 100 with signed viewer/query-bound keyset cursors.
- Mutations require `Idempotency-Key`; versioned mutations reject stale writes with 409.

## Routes

| Verb | Path | Access |
|---|---|---|
| GET | `/me` | authenticated |
| PATCH | `/me` | authenticated; display name only |
| GET/POST | `/accounts` | Admin |
| PATCH | `/accounts/:id` | Admin |
| DELETE | `/accounts/:id` | Admin; never self/last Admin; only without retained history |
| GET | `/work/mine` | authenticated |
| GET | `/work/by-employee/:id` | Admin |
| GET | `/work/history?accountSub=&date=&cursor=` | own assigned work for User; organization work for Admin; parent-group keyset page |
| GET | `/work/report.xlsx?from=&to=` | Admin only; required inclusive period, maximum 366 days |
| POST | `/work` | authenticated; cross-user assignment Admin only |
| PATCH | `/work/:id` | creator for details; assignee for status |
| DELETE | `/work/:id` | creator or Admin |
| GET/POST | `/submissions` | own for User, all for Admin |
| PATCH | `/submissions/:id/resubmit` | owner of rejected submission |
| POST | `/submissions/:id/decision` | Admin, not owner |
| POST | `/submissions/:id/pay` | Admin, not owner, approved claim only |
| GET | `/notifications` | recipient only |
| PATCH | `/notifications/:id/read` | recipient only; intentionally not audited |
| DELETE | `/notifications/:id` | recipient only; intentionally not audited |
| GET | `/overview?accountSub=&date=` | Admin; optional exact active account and ISO creation-date cutoff (Dhaka date); unfinished work carries forward |
| POST | `/files/presign-upload` | owner of pending submission |
| POST | `/files/:id/finalize` | owner |
| GET | `/files/:id/download` | owner or Admin |
| GET | `/audit?type=&actorSub=&cursor=&limit=` | Admin; newest key activity first, filtered by exact type/person; web page size 20 |

Work creation requires `dueDate`. Work updates require `dueDateChangeReason` when the stored approximate date changes. Work records include accumulated `activeSeconds`, nullable `doingStartedAt`, and nullable `parentTitle`. Validation errors include field-specific messages suitable for direct form feedback.

Previous Work returns parent groups newest-activity first, with at most 50 direct children per parent. Its optional date is interpreted in `Asia/Dhaka` and matches creation, a start/completion transition, or a `TODO`/`DOING` interval overlapping that day. Excel reports are bounded to 10,000 matching work rows and contain no credentials or file URLs.

Overview without `date` uses the current `Asia/Dhaka` date. Its bounded `currentWork` tree contains unfinished work created on or before that date, ordered parent-first, so unfinished work carries forward without using approximate due date as the filter. Each employee also has total created, completed, overdue, claim, and request counts; overdue is derived when an unfinished item’s approximate due date is earlier than the selected date. `accountSub` uses exact active-account matching. Both filters are server-validated and use the declared Overview index.

Audit records include a derived `activityType` of `WORK`, `CLAIM`, `REQUEST`, `ACCOUNT`, or `FILE`; it is presentation metadata derived from the authorized audit entity and does not add a database column.
For retained submission audit rows, claim/request classification falls back to the immutable audit state snapshot when the live submission no longer exists. Unsupported historical entity types are omitted rather than returned as an invalid contract value.

The web client converts malformed or unreadable successful responses into a concise retry message. Raw schema-validation diagnostics are never rendered to users.

No project, separate claim/request, event-stream, pulse, grant, department, or scope endpoint exists.
