import { createHash, randomUUID } from "node:crypto";

import type {
  AccountRecord, AuditEntry, AuditFilterType, CreateAccountInput, CreateSubmissionInput, CreateWorkInput,
  Notification, Overview, OverviewFilter, PaySubmissionInput, Principal, Submission, SubmissionDecisionInput,
  UpdateAccountInput, UpdateOwnProfileInput, UpdateWorkInput, WorkHistoryFilter, WorkHistoryGroup, WorkItem, WorkReportFilter,
} from "@pacd/contracts";
import type { Pool, PoolClient } from "pg";

import { CursorCodec } from "../common/cursor.ts";
import { canAssignWork, canDecideSubmission, canReadOwnedOrAdmin } from "../common/policy.ts";

export interface Page<T> {
  data: ReadonlyArray<T>;
  page: { hasMore: boolean; limit: number; nextCursor: string | null };
}

export class DomainError extends Error {
  readonly code: "FORBIDDEN" | "CONFLICT" | "NOT_FOUND";
  constructor(code: "FORBIDDEN" | "CONFLICT" | "NOT_FOUND", message: string) {
    super(message);
    this.code = code;
  }
}

interface Mutation<T> {
  action: string;
  data: T;
  entityId: string;
  entityType: string;
  oldState?: unknown;
  reason?: string | null;
}

interface WorkRow {
  active_seconds: string;
  assignee_name: string;
  assignee_sub: string;
  child_count: string;
  completed_child_count: string;
  created_at: Date;
  created_by: string;
  doing_started_at: Date | string | null;
  due_date: Date | string;
  notes: string;
  parent_id: string | null;
  parent_title: string | null;
  status: WorkItem["status"];
  title: string;
  updated_at: Date;
  version: number;
  work_id: string;
}

interface SubmissionRow {
  amount_minor: string | null;
  billing_month: string | null;
  category: string;
  created_at: Date;
  custom_category: string | null;
  details: string | null;
  display_name: string;
  files: Submission["files"];
  kind: Submission["kind"];
  payment_ref: string | null;
  reject_reason: string | null;
  status: Submission["status"];
  submission_id: string;
  title: string | null;
  updated_at: Date;
  user_sub: string;
  version: number;
}

export interface WorkReportRow {
  activeSecondsInPeriod: number;
  assigneeName: string;
  createdAt: string;
  createdByName: string;
  dueDate: string;
  employeeCode: string;
  completedAt: string | null;
  firstStartedAt: string | null;
  id: string;
  notes: string;
  parentTitle: string | null;
  role: AccountRecord["role"];
  status: WorkItem["status"];
  title: string;
}

const workSelect = `SELECT w.*,w.due_date::text AS due_date,
  a.display_name AS assignee_name,
  (SELECT p.title FROM work p WHERE p.work_id=w.parent_id) AS parent_title,
  (SELECT count(*) FROM work c WHERE c.parent_id=w.work_id)::text AS child_count,
  (SELECT count(*) FROM work c WHERE c.parent_id=w.work_id AND c.status='DONE')::text AS completed_child_count
  FROM work w JOIN accounts a ON a.account_sub=w.assignee_sub`;

const submissionSelect = `SELECT s.*,a.display_name,
  COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'id',f.file_id::text,'fileName',f.file_name,'mimeType',f.mime_type,
    'sizeBytes',f.size_bytes,'finalizedAt',f.finalized_at) ORDER BY f.created_at,f.file_id)
    FROM files f WHERE f.submission_id=s.submission_id AND f.finalized_at IS NOT NULL),'[]'::jsonb) files
  FROM submissions s JOIN accounts a ON a.account_sub=s.user_sub`;

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function date(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function requireAdmin(actor: Principal): void {
  if (actor.role !== "ADMIN") throw new DomainError("FORBIDDEN", "Administrator access required");
}

function mapAccount(row: {
  account_sub: string; active: boolean; created_at: Date; display_name: string; email: string | null;
  employee_code: string; role: AccountRecord["role"]; username: string; version: number;
}): AccountRecord {
  return {
    active: row.active, createdAt: iso(row.created_at), displayName: row.display_name, email: row.email,
    employeeCode: row.employee_code, id: row.account_sub, role: row.role, username: row.username, version: row.version,
  };
}

function mapWork(row: WorkRow): WorkItem {
  return {
    activeSeconds: Number(row.active_seconds) + (row.doing_started_at ? Math.max(0, Math.floor((Date.now() - new Date(row.doing_started_at).getTime()) / 1000)) : 0),
    assigneeName: row.assignee_name, assigneeSub: row.assignee_sub, childCount: Number(row.child_count),
    completedChildCount: Number(row.completed_child_count), createdAt: iso(row.created_at), createdBy: row.created_by,
    doingStartedAt: row.doing_started_at ? iso(row.doing_started_at) : null,
    dueDate: date(row.due_date)!, id: row.work_id, notes: row.notes, parentId: row.parent_id, parentTitle: row.parent_title, status: row.status,
    title: row.title, updatedAt: iso(row.updated_at), version: row.version,
  };
}

function mapSubmission(row: SubmissionRow): Submission {
  return {
    amountMinor: row.amount_minor === null ? null : Number(row.amount_minor), billingMonth: row.billing_month,
    category: row.category, createdAt: iso(row.created_at), customCategory: row.custom_category, details: row.details,
    files: row.files.map((file) => ({ ...file, finalizedAt: file.finalizedAt ? iso(file.finalizedAt) : null })),
    id: row.submission_id, kind: row.kind, ownerName: row.display_name, paymentRef: row.payment_ref,
    rejectReason: row.reject_reason, status: row.status, title: row.title, updatedAt: iso(row.updated_at),
    userSub: row.user_sub, version: row.version,
  };
}

export class DashboardService {
  private readonly pool: Pool;
  private readonly cursors: CursorCodec;
  constructor(pool: Pool, cursors: CursorCodec) { this.pool = pool; this.cursors = cursors; }

  private cursor(actor: Principal, resource: string, cursor?: string | null): ReadonlyArray<string> | null {
    return cursor ? this.cursors.decode(cursor, { policyVersion: actor.policyVersion, resource, viewer: actor.id }) : null;
  }

  private page<T>(actor: Principal, resource: string, limit: number, rows: ReadonlyArray<T>, sort: (row: T) => ReadonlyArray<string>): Page<T> {
    const hasMore = rows.length > limit;
    const data = rows.slice(0, limit);
    const last = data.at(-1);
    return {
      data,
      page: {
        hasMore,
        limit,
        nextCursor: hasMore && last ? this.cursors.encode({ policyVersion: actor.policyVersion, resource, sort: sort(last), viewer: actor.id }) : null,
      },
    };
  }

  async listAccounts(actor: Principal, limit: number, cursor?: string | null): Promise<Page<AccountRecord>> {
    requireAdmin(actor);
    const resource = "accounts";
    const sort = this.cursor(actor, resource, cursor);
    const result = await this.pool.query<{
      account_sub: string; active: boolean; created_at: Date; display_name: string; email: string | null;
      employee_code: string; role: AccountRecord["role"]; username: string; version: number;
    }>(`SELECT * FROM accounts
       WHERE ($1::timestamptz IS NULL OR (created_at,account_sub)<($1::timestamptz,$2::text))
       ORDER BY created_at DESC,account_sub DESC LIMIT $3`, [sort?.[0] ?? null, sort?.[1] ?? null, limit + 1]);
    const rows = result.rows.map(mapAccount);
    return this.page(actor, resource, limit, rows, (row) => [row.createdAt, row.id]);
  }

  async createLocalAccount(actor: Principal, input: CreateAccountInput, key: string, requestId: string): Promise<AccountRecord> {
    return this.createAccount(actor, input, `local-${input.username}`, key, requestId);
  }

  async createAccount(actor: Principal, input: CreateAccountInput, subject: string, key: string, requestId: string): Promise<AccountRecord> {
    requireAdmin(actor);
    return this.mutate(actor, "/accounts", key, input, requestId, async (client) => {
      const result = await client.query<{ created_at: Date; version: number }>(
        `INSERT INTO accounts (account_sub,employee_code,username,display_name,email,role)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING created_at,version`,
        [subject, input.employeeCode, input.username, input.displayName, input.email ?? null, input.role],
      );
      const data: AccountRecord = {
        active: true, createdAt: iso(result.rows[0]!.created_at), displayName: input.displayName,
        email: input.email ?? null, employeeCode: input.employeeCode, id: subject, role: input.role,
        username: input.username, version: result.rows[0]!.version,
      };
      return { action: "account.created", data, entityId: subject, entityType: "ACCOUNT" };
    });
  }

  async updateAccount(actor: Principal, id: string, input: UpdateAccountInput, key: string, requestId: string): Promise<AccountRecord> {
    requireAdmin(actor);
    if (actor.id === id && (!input.active || input.role !== "ADMIN")) throw new DomainError("FORBIDDEN", "An Admin cannot deactivate or demote their own account");
    return this.mutate(actor, `/accounts/${id}`, key, input, requestId, async (client) => {
      const current = await client.query("SELECT * FROM accounts WHERE account_sub=$1 FOR UPDATE", [id]);
      if (!current.rows[0]) throw new DomainError("NOT_FOUND", "Account not found");
      if (current.rows[0].role === "ADMIN" && current.rows[0].active === true && (!input.active || input.role !== "ADMIN")) {
        const remaining = await client.query<{ count: string }>(
          "SELECT count(*)::text count FROM accounts WHERE active=true AND role='ADMIN' AND account_sub<>$1",
          [id],
        );
        if (Number(remaining.rows[0]?.count ?? 0) === 0) throw new DomainError("CONFLICT", "At least one active Admin is required");
      }
      const result = await client.query<{
        account_sub: string; active: boolean; created_at: Date; display_name: string; email: string | null;
        employee_code: string; role: AccountRecord["role"]; username: string; version: number;
      }>(`UPDATE accounts SET display_name=$1,email=$2,role=$3,active=$4,updated_at=now(),version=version+1
         WHERE account_sub=$5 AND version=$6 RETURNING *`,
      [input.displayName, input.email, input.role, input.active, id, input.version]);
      const row = result.rows[0];
      if (!row) throw new DomainError("CONFLICT", "Account version is stale");
      return { action: "account.updated", data: mapAccount(row), entityId: id, entityType: "ACCOUNT", oldState: current.rows[0] };
    });
  }

  async updateOwnProfile(actor: Principal, input: UpdateOwnProfileInput, key: string, requestId: string): Promise<Principal> {
    return this.mutate(actor, "/me", key, input, requestId, async (client) => {
      const current = await client.query("SELECT * FROM accounts WHERE account_sub=$1 FOR UPDATE", [actor.id]);
      if (!current.rows[0]) throw new DomainError("NOT_FOUND", "Account not found");
      const result = await client.query<{
        account_sub: string; display_name: string; email: string | null; employee_code: string;
        role: Principal["role"]; username: string; version: number;
      }>(`UPDATE accounts SET display_name=$1,updated_at=now(),version=version+1
          WHERE account_sub=$2 AND version=$3 RETURNING account_sub,display_name,email,employee_code,role,username,version`,
      [input.displayName, actor.id, input.version]);
      const row = result.rows[0];
      if (!row) throw new DomainError("CONFLICT", "Profile version is stale");
      const data: Principal = { displayName: row.display_name, email: row.email, employeeCode: row.employee_code,
        id: row.account_sub, policyVersion: 1, role: row.role, username: row.username, version: row.version };
      return { action: "account.profile_updated", data, entityId: actor.id, entityType: "ACCOUNT", oldState: current.rows[0] };
    });
  }

  async deleteAccount(actor: Principal, id: string, key: string, requestId: string): Promise<{ id: string }> {
    requireAdmin(actor);
    if (actor.id === id) throw new DomainError("FORBIDDEN", "An Admin cannot delete their own account");
    return this.mutate(actor, `/accounts/${id}/delete`, key, { id }, requestId, async (client) => {
      const current = await client.query("SELECT * FROM accounts WHERE account_sub=$1 FOR UPDATE", [id]);
      if (!current.rows[0]) throw new DomainError("NOT_FOUND", "Account not found");
      if (current.rows[0].role === "ADMIN" && current.rows[0].active === true) {
        const remaining = await client.query<{ count: string }>(
          "SELECT count(*)::text count FROM accounts WHERE active=true AND role='ADMIN' AND account_sub<>$1", [id]);
        if (Number(remaining.rows[0]?.count ?? 0) === 0) throw new DomainError("CONFLICT", "At least one active Admin is required");
      }
      const history = await client.query<{ linked: boolean }>(`SELECT
        EXISTS(SELECT 1 FROM work WHERE assignee_sub=$1 OR created_by=$1)
        OR EXISTS(SELECT 1 FROM submissions WHERE user_sub=$1 OR decided_by=$1 OR paid_by=$1)
        OR EXISTS(SELECT 1 FROM files WHERE owner_sub=$1)
        OR EXISTS(SELECT 1 FROM audit_log WHERE actor_sub=$1) AS linked`, [id]);
      if (history.rows[0]?.linked) throw new DomainError("CONFLICT", "This account has retained business history; deactivate it instead");
      await client.query("DELETE FROM notifications WHERE recipient_sub=$1 OR actor_sub=$1", [id]);
      await client.query("DELETE FROM idempotency_records WHERE actor_sub=$1", [id]);
      await client.query("DELETE FROM accounts WHERE account_sub=$1", [id]);
      return { action: "account.deleted", data: { id }, entityId: id, entityType: "ACCOUNT", oldState: current.rows[0] };
    });
  }

  async listMine(actor: Principal, limit: number, cursor?: string | null): Promise<Page<WorkItem>> {
    return this.listWork(actor, actor.id, limit, cursor, "work:mine");
  }

  async listByEmployee(actor: Principal, accountSub: string, limit: number, cursor?: string | null): Promise<Page<WorkItem>> {
    requireAdmin(actor);
    return this.listWork(actor, accountSub, limit, cursor, `work:employee:${accountSub}`);
  }

  private async listWork(actor: Principal, accountSub: string, limit: number, cursor: string | null | undefined, resource: string): Promise<Page<WorkItem>> {
    const sort = this.cursor(actor, resource, cursor);
    const result = await this.pool.query<WorkRow>(`${workSelect}
      WHERE w.assignee_sub=$1 AND ($2::timestamptz IS NULL OR (w.created_at,w.work_id)>($2::timestamptz,$3::uuid))
      ORDER BY w.created_at,w.work_id LIMIT $4`, [accountSub, sort?.[0] ?? null, sort?.[1] ?? null, limit + 1]);
    const rows = result.rows.map(mapWork);
    return this.page(actor, resource, limit, rows, (row) => [row.createdAt, row.id]);
  }

  async createWork(actor: Principal, input: CreateWorkInput, key: string, requestId: string): Promise<WorkItem> {
    const assignee = input.assigneeSub ?? actor.id;
    if (!canAssignWork(actor, assignee)) throw new DomainError("FORBIDDEN", "Only an Admin can assign work to another account");
    return this.mutate(actor, "/work", key, input, requestId, async (client) => {
      const target = await client.query("SELECT 1 FROM accounts WHERE account_sub=$1 AND active=true", [assignee]);
      if (!target.rowCount) throw new DomainError("NOT_FOUND", "Active assignee not found");
      if (input.parentId) {
        const parent = await client.query<{ assignee_sub: string; parent_id: string | null; status: WorkItem["status"] }>("SELECT assignee_sub,parent_id,status FROM work WHERE work_id=$1", [input.parentId]);
        if (!parent.rows[0] || parent.rows[0].parent_id !== null) throw new DomainError("CONFLICT", "Subwork requires a top-level parent");
        if (parent.rows[0].assignee_sub !== assignee) throw new DomainError("CONFLICT", "Parent and subwork must have the same assignee");
        if (parent.rows[0].status === "DONE") throw new DomainError("CONFLICT", "Cannot add subwork to completed parent work");
      }
      await client.query(`INSERT INTO work (work_id,parent_id,title,notes,assignee_sub,created_by,due_date)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`, [input.id, input.parentId ?? null, input.title, input.notes, assignee, actor.id, input.dueDate]);
      await client.query("INSERT INTO work_status_history (work_id,status,started_at) VALUES ($1,'TODO',now())", [input.id]);
      const created = await client.query<WorkRow>(`${workSelect} WHERE w.work_id=$1`, [input.id]);
      const data = mapWork(created.rows[0]!);
      if (assignee !== actor.id) await this.notify(client, actor.id, assignee, "WORK_ASSIGNED", "WORK", input.id);
      return { action: "work.created", data, entityId: input.id, entityType: "WORK" };
    });
  }

  async updateWork(actor: Principal, id: string, input: UpdateWorkInput, key: string, requestId: string): Promise<WorkItem> {
    return this.mutate(actor, `/work/${id}`, key, input, requestId, async (client) => {
      const current = await client.query("SELECT *,due_date::text AS due_date FROM work WHERE work_id=$1 FOR UPDATE", [id]);
      const before = current.rows[0];
      if (!before) throw new DomainError("NOT_FOUND", "Work not found");
      if (!canReadOwnedOrAdmin(actor, before.assignee_sub)) throw new DomainError("FORBIDDEN", "Access denied");
      const contentChanged = before.title !== input.title || before.notes !== input.notes || date(before.due_date) !== input.dueDate;
      const statusChanged = before.status !== input.status;
      if (contentChanged && before.created_by !== actor.id) throw new DomainError("FORBIDDEN", "Only the person who created this work can edit its details");
      if (statusChanged && before.assignee_sub !== actor.id) throw new DomainError("FORBIDDEN", "Only the assignee can change this work status");
      const dueDateChanged = date(before.due_date) !== input.dueDate;
      if (dueDateChanged && !input.dueDateChangeReason) throw new DomainError("CONFLICT", "Explain why the approximate due date changed");
      if (statusChanged && input.status === "DONE" && before.parent_id === null) {
        const incomplete = await client.query("SELECT 1 FROM work WHERE parent_id=$1 AND status<>'DONE' LIMIT 1", [id]);
        if (incomplete.rowCount) throw new DomainError("CONFLICT", "Complete every child work item before marking the parent as done");
      }
      const updated = await client.query(`UPDATE work SET title=$1,notes=$2,status=$3,due_date=$4,
        active_seconds=active_seconds + CASE WHEN status='DOING' AND $3<>'DOING'
          THEN GREATEST(0,EXTRACT(EPOCH FROM (now()-doing_started_at))::bigint) ELSE 0 END,
        doing_started_at=CASE WHEN $3='DOING' THEN CASE WHEN status='DOING' THEN doing_started_at ELSE now() END ELSE NULL END,
        done_at=CASE WHEN $3='DONE' THEN COALESCE(done_at,now()) ELSE NULL END,updated_at=now(),version=version+1
        WHERE work_id=$5 AND version=$6 RETURNING work_id`,
      [input.title, input.notes, input.status, input.dueDate, id, input.version]);
      if (!updated.rowCount) throw new DomainError("CONFLICT", "Work version is stale");
      if (statusChanged) {
        await client.query("UPDATE work_status_history SET ended_at=now() WHERE work_id=$1 AND ended_at IS NULL", [id]);
        await client.query("INSERT INTO work_status_history (work_id,status,started_at) VALUES ($1,$2,now())", [id, input.status]);
      }
      const result = await client.query<WorkRow>(`${workSelect} WHERE w.work_id=$1`, [id]);
      return { action: "work.updated", data: mapWork(result.rows[0]!), entityId: id, entityType: "WORK",
        oldState: before, reason: dueDateChanged ? input.dueDateChangeReason : null };
    });
  }

  async deleteWork(actor: Principal, id: string, key: string, requestId: string): Promise<{ id: string }> {
    return this.mutate(actor, `/work/${id}/delete`, key, { id }, requestId, async (client) => {
      const current = await client.query("SELECT * FROM work WHERE work_id=$1 FOR UPDATE", [id]);
      const before = current.rows[0];
      if (!before) throw new DomainError("NOT_FOUND", "Work not found");
      if (before.created_by !== actor.id && actor.role !== "ADMIN") throw new DomainError("FORBIDDEN", "Access denied");
      const children = await client.query("SELECT 1 FROM work WHERE parent_id=$1 LIMIT 1", [id]);
      if (children.rowCount) throw new DomainError("CONFLICT", "Delete subwork before deleting its parent");
      await client.query("DELETE FROM work WHERE work_id=$1", [id]);
      return { action: "work.deleted", data: { id }, entityId: id, entityType: "WORK", oldState: before };
    });
  }

  async listWorkHistory(actor: Principal, filter: WorkHistoryFilter, limit: number, cursor?: string | null): Promise<Page<WorkHistoryGroup>> {
    if (actor.role !== "ADMIN" && filter.accountSub && filter.accountSub !== actor.id) throw new DomainError("FORBIDDEN", "Access denied");
    const accountSub = actor.role === "ADMIN" ? filter.accountSub ?? null : actor.id;
    const resource = `work:history:${accountSub ?? "ALL"}:${filter.date ?? "ALL"}`;
    const sort = this.cursor(actor, resource, cursor);
    const rootResult = await this.pool.query<{ last_activity_at: Date; root_id: string }>(`WITH roots AS (
      SELECT p.work_id root_id,GREATEST(p.updated_at,COALESCE(max(c.updated_at),p.updated_at)) last_activity_at
      FROM work p LEFT JOIN work c ON c.parent_id=p.work_id
      WHERE p.parent_id IS NULL AND ($1::text IS NULL OR p.assignee_sub=$1)
        AND ($2::date IS NULL OR EXISTS (
          SELECT 1 FROM work member JOIN work_status_history h ON h.work_id=member.work_id
          WHERE (member.work_id=p.work_id OR member.parent_id=p.work_id)
            AND ((h.status IN ('TODO','DOING')
              AND h.started_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Dhaka')
              AND COALESCE(h.ended_at,'infinity'::timestamptz) > ($2::date::timestamp AT TIME ZONE 'Asia/Dhaka'))
              OR (h.status='DONE' AND h.started_at >= ($2::date::timestamp AT TIME ZONE 'Asia/Dhaka')
                AND h.started_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Dhaka')))))
      GROUP BY p.work_id,p.updated_at
    ) SELECT * FROM roots
      WHERE ($3::timestamptz IS NULL OR (last_activity_at,root_id)<($3::timestamptz,$4::uuid))
      ORDER BY last_activity_at DESC,root_id DESC LIMIT $5`,
    [accountSub, filter.date ?? null, sort?.[0] ?? null, sort?.[1] ?? null, Math.min(limit, 20) + 1]);
    const pageLimit = Math.min(limit, 20);
    const selectedRoots = rootResult.rows.slice(0, pageLimit);
    if (!selectedRoots.length) return { data: [], page: { hasMore: false, limit: pageLimit, nextCursor: null } };
    const rootIds = selectedRoots.map((row) => row.root_id);
    const itemResult = await this.pool.query<WorkRow>(`SELECT * FROM (
      SELECT w.*,w.due_date::text AS due_date,a.display_name AS assignee_name,
        parent.title AS parent_title,
        (SELECT count(*) FROM work c WHERE c.parent_id=w.work_id)::text AS child_count,
        (SELECT count(*) FROM work c WHERE c.parent_id=w.work_id AND c.status='DONE')::text AS completed_child_count,
        row_number() OVER (PARTITION BY COALESCE(w.parent_id,w.work_id) ORDER BY (w.parent_id IS NOT NULL),w.created_at,w.work_id) group_rank
      FROM work w JOIN accounts a ON a.account_sub=w.assignee_sub LEFT JOIN work parent ON parent.work_id=w.parent_id
      WHERE w.work_id=ANY($1::uuid[]) OR w.parent_id=ANY($1::uuid[])
    ) ranked WHERE parent_id IS NULL OR group_rank<=51
      ORDER BY array_position($1::uuid[],COALESCE(parent_id,work_id)),group_rank`, [rootIds]);
    const items = itemResult.rows.map(mapWork);
    const activity = new Map(selectedRoots.map((row) => [row.root_id, iso(row.last_activity_at)]));
    const data = rootIds.flatMap((rootId) => {
      const parent = items.find((item) => item.id === rootId);
      if (!parent) return [];
      const children = items.filter((item) => item.parentId === rootId).slice(0, 50);
      return [{ children, childrenTruncated: parent.childCount > children.length, lastActivityAt: activity.get(rootId)!, parent }];
    });
    const last = selectedRoots.at(-1);
    const hasMore = rootResult.rows.length > pageLimit;
    return { data, page: { hasMore, limit: pageLimit, nextCursor: hasMore && last
      ? this.cursors.encode({ policyVersion: actor.policyVersion, resource, sort: [iso(last.last_activity_at), last.root_id], viewer: actor.id }) : null } };
  }

  async listWorkReport(actor: Principal, filter: WorkReportFilter): Promise<ReadonlyArray<WorkReportRow>> {
    requireAdmin(actor);
    const days = Math.floor((Date.parse(`${filter.to}T00:00:00Z`) - Date.parse(`${filter.from}T00:00:00Z`)) / 86_400_000) + 1;
    if (days > 366) throw new DomainError("CONFLICT", "Report period cannot exceed 366 days");
    const result = await this.pool.query<{
      active_seconds: string; assignee_name: string; completed_at: Date | null; created_at: Date; created_by_name: string; due_date: string;
      employee_code: string; notes: string; parent_title: string | null; role: AccountRecord["role"];
      first_started_at: Date | null; status: WorkItem["status"]; title: string; work_id: string;
    }>(`SELECT w.work_id,w.title,w.notes,w.status,w.created_at,w.due_date::text,a.display_name assignee_name,
      a.employee_code,a.role,creator.display_name created_by_name,parent.title parent_title,
      min(h.started_at) FILTER (WHERE h.status='DOING') first_started_at,
      min(h.started_at) FILTER (WHERE h.status='DONE') completed_at,
      COALESCE(sum(EXTRACT(EPOCH FROM (LEAST(COALESCE(h.ended_at,(($2::date+1)::timestamp AT TIME ZONE 'Asia/Dhaka')),
        (($2::date+1)::timestamp AT TIME ZONE 'Asia/Dhaka'))-GREATEST(h.started_at,($1::date::timestamp AT TIME ZONE 'Asia/Dhaka')))))
        FILTER (WHERE h.status='DOING'),0)::bigint::text active_seconds
      FROM work w JOIN accounts a ON a.account_sub=w.assignee_sub JOIN accounts creator ON creator.account_sub=w.created_by
      LEFT JOIN work parent ON parent.work_id=w.parent_id JOIN work_status_history h ON h.work_id=w.work_id
      WHERE ((h.status IN ('TODO','DOING') AND h.started_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Dhaka')
          AND COALESCE(h.ended_at,'infinity'::timestamptz) > ($1::date::timestamp AT TIME ZONE 'Asia/Dhaka'))
        OR (h.status='DONE' AND h.started_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Dhaka')
          AND h.started_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Dhaka')))
      GROUP BY w.work_id,w.title,w.notes,w.status,w.created_at,w.due_date,a.display_name,a.employee_code,a.role,
        creator.display_name,parent.title
      ORDER BY a.role,a.display_name,w.created_at,w.work_id LIMIT 10001`, [filter.from, filter.to]);
    if (result.rows.length > 10000) throw new DomainError("CONFLICT", "Report contains too many work rows; choose a shorter period");
    return result.rows.map((row) => ({ activeSecondsInPeriod: Number(row.active_seconds), assigneeName: row.assignee_name,
      completedAt: row.completed_at ? iso(row.completed_at) : null, createdAt: iso(row.created_at), createdByName: row.created_by_name,
      dueDate: row.due_date, employeeCode: row.employee_code, firstStartedAt: row.first_started_at ? iso(row.first_started_at) : null,
      id: row.work_id, notes: row.notes, parentTitle: row.parent_title, role: row.role, status: row.status, title: row.title }));
  }

  async listSubmissions(actor: Principal, limit: number, cursor?: string | null): Promise<Page<Submission>> {
    const resource = "submissions";
    const sort = this.cursor(actor, resource, cursor);
    const result = await this.pool.query<SubmissionRow>(`${submissionSelect}
      WHERE ($1::boolean OR s.user_sub=$2)
        AND ($3::timestamptz IS NULL OR (s.created_at,s.submission_id)<($3::timestamptz,$4::uuid))
      ORDER BY s.created_at DESC,s.submission_id DESC LIMIT $5`,
    [actor.role === "ADMIN", actor.id, sort?.[0] ?? null, sort?.[1] ?? null, limit + 1]);
    const rows = result.rows.map(mapSubmission);
    return this.page(actor, resource, limit, rows, (row) => [row.createdAt, row.id]);
  }

  async createSubmission(actor: Principal, input: CreateSubmissionInput, key: string, requestId: string): Promise<Submission> {
    return this.mutate(actor, "/submissions", key, input, requestId, async (client) => {
      const values = input.kind === "CLAIM"
        ? [input.id, actor.id, input.kind, input.category, input.customCategory ?? null, null, null, input.billingMonth, input.amountMinor]
        : [input.id, actor.id, input.kind, input.category, input.customCategory ?? null, input.title, input.details, null, null];
      await client.query(`INSERT INTO submissions
        (submission_id,user_sub,kind,category,custom_category,title,details,billing_month,amount_minor)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, values);
      await this.notifyAdmins(client, actor.id, input.id);
      const created = await client.query<SubmissionRow>(`${submissionSelect} WHERE s.submission_id=$1`, [input.id]);
      return { action: "submission.created", data: mapSubmission(created.rows[0]!), entityId: input.id, entityType: "SUBMISSION" };
    });
  }

  async resubmit(actor: Principal, id: string, version: number, key: string, requestId: string): Promise<Submission> {
    return this.mutate(actor, `/submissions/${id}/resubmit`, key, { version }, requestId, async (client) => {
      const beforeResult = await client.query("SELECT * FROM submissions WHERE submission_id=$1 FOR UPDATE", [id]);
      const before = beforeResult.rows[0];
      if (!before) throw new DomainError("NOT_FOUND", "Submission not found");
      if (before.user_sub !== actor.id) throw new DomainError("FORBIDDEN", "Access denied");
      const updated = await client.query(`UPDATE submissions SET status='PENDING',decided_by=NULL,decided_at=NULL,reject_reason=NULL,
        updated_at=now(),version=version+1 WHERE submission_id=$1 AND version=$2 AND status='REJECTED' RETURNING submission_id`, [id, version]);
      if (!updated.rowCount) throw new DomainError("CONFLICT", "Submission changed or cannot be resubmitted");
      await this.notifyAdmins(client, actor.id, id);
      const result = await client.query<SubmissionRow>(`${submissionSelect} WHERE s.submission_id=$1`, [id]);
      return { action: "submission.resubmitted", data: mapSubmission(result.rows[0]!), entityId: id, entityType: "SUBMISSION", oldState: before };
    });
  }

  async decide(actor: Principal, id: string, input: SubmissionDecisionInput, key: string, requestId: string): Promise<Submission> {
    requireAdmin(actor);
    return this.mutate(actor, `/submissions/${id}/decision`, key, input, requestId, async (client) => {
      const current = await client.query("SELECT * FROM submissions WHERE submission_id=$1 FOR UPDATE", [id]);
      const before = current.rows[0];
      if (!before) throw new DomainError("NOT_FOUND", "Submission not found");
      if (!canDecideSubmission(actor, before.user_sub)) throw new DomainError("FORBIDDEN", "Self-approval is not allowed");
      const status = input.decision === "APPROVE" ? "APPROVED" : "REJECTED";
      const updated = await client.query(`UPDATE submissions SET status=$1,decided_by=$2,decided_at=now(),reject_reason=$3,
        updated_at=now(),version=version+1 WHERE submission_id=$4 AND version=$5 AND status='PENDING' RETURNING submission_id`,
      [status, actor.id, input.reason ?? null, id, input.version]);
      if (!updated.rowCount) throw new DomainError("CONFLICT", "Submission changed or is no longer pending");
      await this.notify(client, actor.id, before.user_sub, "SUBMISSION_UPDATED", "SUBMISSION", id);
      const result = await client.query<SubmissionRow>(`${submissionSelect} WHERE s.submission_id=$1`, [id]);
      return { action: "submission.decided", data: mapSubmission(result.rows[0]!), entityId: id, entityType: "SUBMISSION", oldState: before, reason: input.reason };
    });
  }

  async pay(actor: Principal, id: string, input: PaySubmissionInput, key: string, requestId: string): Promise<Submission> {
    requireAdmin(actor);
    return this.mutate(actor, `/submissions/${id}/pay`, key, input, requestId, async (client) => {
      const current = await client.query("SELECT * FROM submissions WHERE submission_id=$1 FOR UPDATE", [id]);
      const before = current.rows[0];
      if (!before) throw new DomainError("NOT_FOUND", "Submission not found");
      if (!canDecideSubmission(actor, before.user_sub)) throw new DomainError("FORBIDDEN", "Self-payment is not allowed");
      const updated = await client.query(`UPDATE submissions SET status='PAID',paid_by=$1,paid_at=now(),payment_ref=$2,
        updated_at=now(),version=version+1 WHERE submission_id=$3 AND version=$4 AND kind='CLAIM' AND status='APPROVED' RETURNING submission_id`,
      [actor.id, input.paymentRef ?? null, id, input.version]);
      if (!updated.rowCount) throw new DomainError("CONFLICT", "Only an approved claim can be paid");
      await this.notify(client, actor.id, before.user_sub, "SUBMISSION_UPDATED", "SUBMISSION", id);
      const result = await client.query<SubmissionRow>(`${submissionSelect} WHERE s.submission_id=$1`, [id]);
      return { action: "submission.paid", data: mapSubmission(result.rows[0]!), entityId: id, entityType: "SUBMISSION", oldState: before };
    });
  }

  async listNotifications(actor: Principal, limit: number, cursor?: string | null): Promise<Page<Notification>> {
    const resource = "notifications";
    const sort = this.cursor(actor, resource, cursor);
    const result = await this.pool.query<{
      actor_name: string;
      created_at: Date; entity_id: string; entity_type: Notification["entityType"]; notification_id: string;
      read_at: Date | null; subject_kind: Notification["subjectKind"]; type: Notification["type"];
    }>(`SELECT n.*,a.display_name actor_name,
      CASE WHEN n.entity_type='WORK' THEN 'WORK' ELSE COALESCE((SELECT s.kind FROM submissions s WHERE s.submission_id=n.entity_id),'REQUEST') END subject_kind
      FROM notifications n JOIN accounts a ON a.account_sub=n.actor_sub WHERE n.recipient_sub=$1
      AND ($2::timestamptz IS NULL OR (n.created_at,n.notification_id)<($2::timestamptz,$3::uuid))
      ORDER BY n.created_at DESC,n.notification_id DESC LIMIT $4`, [actor.id, sort?.[0] ?? null, sort?.[1] ?? null, limit + 1]);
    const rows = result.rows.map((row): Notification => ({
      actorName: row.actor_name, createdAt: iso(row.created_at), entityId: row.entity_id, entityType: row.entity_type,
      id: row.notification_id, readAt: row.read_at ? iso(row.read_at) : null, subjectKind: row.subject_kind, type: row.type,
    }));
    return this.page(actor, resource, limit, rows, (row) => [row.createdAt, row.id]);
  }

  async deleteNotification(actor: Principal, id: string): Promise<{ id: string }> {
    const result = await this.pool.query("DELETE FROM notifications WHERE notification_id=$1 AND recipient_sub=$2 RETURNING notification_id", [id, actor.id]);
    if (!result.rowCount) throw new DomainError("NOT_FOUND", "Notification not found");
    return { id };
  }

  async markNotificationRead(actor: Principal, id: string): Promise<{ id: string }> {
    const result = await this.pool.query("UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE notification_id=$1 AND recipient_sub=$2 RETURNING notification_id", [id, actor.id]);
    if (!result.rowCount) throw new DomainError("NOT_FOUND", "Notification not found");
    return { id };
  }

  async overview(actor: Principal, filter: OverviewFilter = {}): Promise<Overview> {
    requireAdmin(actor);
    const counts = await this.pool.query<{ approved: string; claims: string; requests: string }>(`SELECT
      count(*) FILTER (WHERE kind='CLAIM' AND status='PENDING')::text claims,
      count(*) FILTER (WHERE kind='REQUEST' AND status='PENDING')::text requests,
      count(*) FILTER (WHERE kind='CLAIM' AND status='APPROVED')::text approved FROM submissions`);
    const employees = await this.pool.query<{
      account_sub: string; claim_count: string; completed_count: string; current_work: WorkRow[]; display_name: string;
      overdue_count: string; pending_claims: string; pending_requests: string; request_count: string; total_count: string; view_date: string;
    }>(`WITH params AS (
      SELECT COALESCE($2::date,(now() AT TIME ZONE 'Asia/Dhaka')::date) view_date
    ) SELECT a.account_sub,a.display_name,p.view_date::text,
      COALESCE((SELECT jsonb_agg(row_to_json(x) ORDER BY x.root_created_at,x.root_id,x.is_child,x.created_at,x.work_id) FROM (
        SELECT w.*,a.display_name assignee_name,parent.title parent_title,
          (SELECT count(*) FROM work c WHERE c.parent_id=w.work_id)::text child_count,
          (SELECT count(*) FROM work c WHERE c.parent_id=w.work_id AND c.status='DONE')::text completed_child_count,
          COALESCE(parent.created_at,w.created_at) root_created_at,COALESCE(w.parent_id,w.work_id) root_id,(w.parent_id IS NOT NULL) is_child
        FROM work w LEFT JOIN work parent ON parent.work_id=w.parent_id
        WHERE w.assignee_sub=a.account_sub AND w.status<>'DONE'
          AND w.created_at < ((p.view_date+1)::timestamp AT TIME ZONE 'Asia/Dhaka')
        ORDER BY root_created_at,root_id,is_child,w.created_at,w.work_id LIMIT 100
      ) x),'[]'::jsonb) current_work,
      (SELECT count(*) FROM work w WHERE w.assignee_sub=a.account_sub
        AND w.created_at < ((p.view_date+1)::timestamp AT TIME ZONE 'Asia/Dhaka'))::text total_count,
      (SELECT count(*) FROM work w WHERE w.assignee_sub=a.account_sub AND w.status='DONE'
        AND w.created_at < ((p.view_date+1)::timestamp AT TIME ZONE 'Asia/Dhaka'))::text completed_count,
      (SELECT count(*) FROM work w WHERE w.assignee_sub=a.account_sub AND w.status<>'DONE' AND w.due_date<p.view_date
        AND w.created_at < ((p.view_date+1)::timestamp AT TIME ZONE 'Asia/Dhaka'))::text overdue_count,
      (SELECT count(*) FROM submissions s WHERE s.user_sub=a.account_sub AND s.kind='CLAIM' AND s.status='PENDING')::text pending_claims,
      (SELECT count(*) FROM submissions s WHERE s.user_sub=a.account_sub AND s.kind='REQUEST' AND s.status='PENDING')::text pending_requests,
      (SELECT count(*) FROM submissions s WHERE s.user_sub=a.account_sub AND s.kind='CLAIM')::text claim_count,
      (SELECT count(*) FROM submissions s WHERE s.user_sub=a.account_sub AND s.kind='REQUEST')::text request_count
      FROM accounts a CROSS JOIN params p WHERE a.active=true AND ($1::text IS NULL OR a.account_sub=$1)
      ORDER BY a.display_name,a.account_sub LIMIT 100`, [filter.accountSub ?? null, filter.date ?? null]);
    const count = counts.rows[0]!;
    return {
      date: employees.rows[0]?.view_date ?? filter.date ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date()),
      approvedClaimsAwaitingPayment: Number(count.approved), pendingClaims: Number(count.claims), pendingRequests: Number(count.requests),
      employees: employees.rows.map((row) => ({ accountSub: row.account_sub, displayName: row.display_name,
        claimCount: Number(row.claim_count), completedCount: Number(row.completed_count), currentWork: row.current_work.map(mapWork),
        overdueCount: Number(row.overdue_count), pendingClaims: Number(row.pending_claims), pendingRequests: Number(row.pending_requests),
        requestCount: Number(row.request_count), totalCount: Number(row.total_count) })),
    };
  }

  async listAudit(actor: Principal, limit: number, cursor?: string | null, type?: AuditFilterType | null, actorSub?: string | null): Promise<Page<AuditEntry>> {
    requireAdmin(actor);
    const resource = `audit:${type ?? "ALL"}:${actorSub ?? "ALL"}`;
    const sort = this.cursor(actor, resource, cursor);
    const result = await this.pool.query<{
      action: string; activity_type: AuditFilterType; actor_name: string; actor_sub: string; audit_id: string; entity_id: string; entity_type: string;
      occurred_at: Date; reason: string | null;
    }>(`SELECT l.*,a.display_name actor_name,
      CASE WHEN l.entity_type='SUBMISSION'
        THEN COALESCE(s.kind,l.new_state->>'kind',l.old_state->>'kind')
        ELSE l.entity_type END activity_type
      FROM audit_log l JOIN accounts a ON a.account_sub=l.actor_sub
      LEFT JOIN submissions s ON l.entity_type='SUBMISSION' AND s.submission_id::text=l.entity_id
      WHERE l.entity_type IN ('WORK','ACCOUNT','FILE','SUBMISSION')
      AND (l.entity_type<>'SUBMISSION' OR COALESCE(s.kind,l.new_state->>'kind',l.old_state->>'kind') IN ('CLAIM','REQUEST'))
      AND l.action IN ('account.seeded','account.created','account.updated','account.deleted','account.profile_updated',
        'work.created','work.updated','work.deleted','submission.created','submission.resubmitted','submission.decided','submission.paid','file.finalized')
      AND ($1::timestamptz IS NULL OR (l.occurred_at,l.audit_id)<($1::timestamptz,$2::uuid))
      AND ($3::text IS NULL OR ($3='WORK' AND l.entity_type='WORK') OR ($3='ACCOUNT' AND l.entity_type='ACCOUNT')
        OR ($3='FILE' AND l.entity_type='FILE') OR ($3 IN ('CLAIM','REQUEST') AND l.entity_type='SUBMISSION'
          AND COALESCE(s.kind,l.new_state->>'kind',l.old_state->>'kind')=$3))
      AND ($4::text IS NULL OR l.actor_sub=$4)
      ORDER BY l.occurred_at DESC,l.audit_id DESC LIMIT $5`,
    [sort?.[0] ?? null, sort?.[1] ?? null, type ?? null, actorSub ?? null, limit + 1]);
    const rows = result.rows.map((row): AuditEntry => ({ action: row.action, activityType: row.activity_type,
      actorName: row.actor_name, actorSub: row.actor_sub, entityId: row.entity_id,
      entityType: row.entity_type, id: row.audit_id, occurredAt: iso(row.occurred_at), reason: row.reason }));
    return this.page(actor, resource, limit, rows, (row) => [row.occurredAt, row.id]);
  }

  private async notify(client: PoolClient, actorSub: string, recipient: string, type: Notification["type"], entityType: Notification["entityType"], entityId: string): Promise<void> {
    await client.query(`INSERT INTO notifications (notification_id,actor_sub,recipient_sub,type,entity_type,entity_id)
      VALUES ($1,$2,$3,$4,$5,$6)`, [randomUUID(), actorSub, recipient, type, entityType, entityId]);
  }

  private async notifyAdmins(client: PoolClient, exceptSub: string, submissionId: string): Promise<void> {
    await client.query(`INSERT INTO notifications (notification_id,actor_sub,recipient_sub,type,entity_type,entity_id)
      SELECT gen_random_uuid(),$1,account_sub,'SUBMISSION_RECEIVED','SUBMISSION',$2::uuid
      FROM accounts WHERE active=true AND role='ADMIN' AND account_sub<>$1`, [exceptSub, submissionId]);
  }

  private async mutate<T, I>(actor: Principal, route: string, key: string, input: I, requestId: string,
    action: (client: PoolClient) => Promise<Mutation<T>>): Promise<T> {
    if (!key) throw new DomainError("CONFLICT", "Idempotency-Key is required");
    const hash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query<{ request_hash: string; response_body: T }>(
        "SELECT request_hash,response_body FROM idempotency_records WHERE actor_sub=$1 AND route=$2 AND idempotency_key=$3 FOR UPDATE",
        [actor.id, route, key],
      );
      if (existing.rows[0]) {
        if (existing.rows[0].request_hash !== hash) throw new DomainError("CONFLICT", "Idempotency key was reused with a different request");
        await client.query("COMMIT");
        return existing.rows[0].response_body;
      }
      const result = await action(client);
      await client.query(`INSERT INTO audit_log
        (audit_id,actor_sub,action,entity_type,entity_id,old_state,new_state,reason,request_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [randomUUID(), actor.id, result.action, result.entityType, result.entityId,
        result.oldState ? JSON.stringify(result.oldState) : null, JSON.stringify(result.data), result.reason ?? null, requestId]);
      await client.query(`INSERT INTO idempotency_records
        (actor_sub,route,idempotency_key,request_hash,response_status,response_body,expires_at)
        VALUES ($1,$2,$3,$4,200,$5,now()+interval '24 hours')`, [actor.id, route, key, hash, JSON.stringify(result.data)]);
      await client.query("COMMIT");
      return result.data;
    } catch (error) {
      await client.query("ROLLBACK");
      if (error instanceof DomainError) throw error;
      const code = (error as { code?: string }).code;
      if (code === "23505") throw new DomainError("CONFLICT", "A record with this value already exists");
      if (code === "23514" || code === "P0001") throw new DomainError("CONFLICT", "The submitted values violate a business rule");
      throw error;
    } finally {
      client.release();
    }
  }
}
