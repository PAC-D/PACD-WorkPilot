# PACD Dashboard HTTP API

Base URL: `/api/v1`; intended hosted prefix: `/pacd-dashboard/api/v1`. UTF-8 JSON, shared Zod validation, authenticated server-side authorization.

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
| GET | `/overview` | Admin |
| POST | `/files/presign-upload` | owner of pending submission |
| POST | `/files/:id/finalize` | owner |
| GET | `/files/:id/download` | owner or Admin |
| GET | `/audit?type=&actorSub=` | Admin; key activity filtered by exact type/person |

Work creation requires `dueDate`. Work updates require `dueDateChangeReason` when the stored approximate date changes. Work records include accumulated `activeSeconds`, nullable `doingStartedAt`, and nullable `parentTitle`. Validation errors include field-specific messages suitable for direct form feedback.

Audit records include a derived `activityType` of `WORK`, `CLAIM`, `REQUEST`, `ACCOUNT`, or `FILE`; it is presentation metadata derived from the authorized audit entity and does not add a database column.

No project, separate claim/request, event-stream, pulse, grant, department, or scope endpoint exists.
