import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import test from "node:test";

import type { Principal } from "@pacd/contracts";

import { CursorCodec } from "../common/cursor.ts";
import { DashboardService, DomainError } from "../modules/dashboard-service.ts";
import { readRuntimeConfig } from "../config.ts";
import { createDatabasePool } from "./pool.ts";

const config = readRuntimeConfig();
const pool = createDatabasePool(config.database);

test.after(async () => pool.end());

test("migration history contains the baseline and forward refinements", async () => {
  const files = (await readdir(new URL("../../migrations/", import.meta.url))).filter((file) => file.endsWith(".sql"));
  assert.deepEqual(files, ["0001_baseline.sql", "0002_functional_refinements.sql", "0003_work_rules.sql", "0004_overview_filters.sql", "0005_overview_created_work.sql", "0006_work_status_history.sql"]);
});

test("baseline contains the simplified tables", async () => {
  const result = await pool.query<{ table_name: string }>(`SELECT table_name FROM information_schema.tables
    WHERE table_schema='public' ORDER BY table_name`);
  const names = new Set(result.rows.map((row) => row.table_name));
  for (const name of ["accounts", "work", "submissions", "files", "notifications", "audit_log", "idempotency_records"]) {
    assert.equal(names.has(name), true, `${name} is missing`);
  }
  for (const removed of ["departments", "projects", "activities", "claims", "requests", "outbox_events"]) {
    assert.equal(names.has(removed), false, `${removed} should not exist`);
  }
});

test("database rejects the removed role", async () => {
  await assert.rejects(
    pool.query(`INSERT INTO accounts (account_sub,employee_code,username,display_name,role)
      VALUES ($1,$1,$1,$1,'SUPER_ADMIN')`, [`removed-role-${randomUUID()}`]),
    /accounts_role_check/,
  );
});

test("work nesting is limited to one subwork level", async () => {
  const suffix = randomUUID();
  const account = `depth-${suffix}`;
  const parent = randomUUID();
  const child = randomUUID();
  const grandchild = randomUUID();
  try {
    await pool.query(`INSERT INTO accounts (account_sub,employee_code,username,display_name,role)
      VALUES ($1,$1,$1,$1,'USER')`, [account]);
    await pool.query("INSERT INTO work (work_id,title,assignee_sub,created_by,due_date) VALUES ($1,'Parent work',$2,$2,CURRENT_DATE+7)", [parent, account]);
    await pool.query("INSERT INTO work (work_id,parent_id,title,assignee_sub,created_by,due_date) VALUES ($1,$2,'Child work',$3,$3,CURRENT_DATE+7)", [child, parent, account]);
    await assert.rejects(
      pool.query("INSERT INTO work (work_id,parent_id,title,assignee_sub,created_by,due_date) VALUES ($1,$2,'Grandchild work',$3,$3,CURRENT_DATE+7)", [grandchild, child, account]),
      /one subwork level/,
    );
  } finally {
    await pool.query("DELETE FROM work WHERE work_id IN ($1,$2,$3)", [grandchild, child, parent]);
    await pool.query("DELETE FROM accounts WHERE account_sub=$1", [account]);
  }
});

test("authorization, self-approval, idempotency and notifications work together", async () => {
  const suffix = randomUUID();
  const adminId = `admin-${suffix}`;
  const otherAdminId = `admin-other-${suffix}`;
  const userId = `user-${suffix}`;
  const submissionId = randomUUID();
  const workId = randomUUID();
  const service = new DashboardService(pool, new CursorCodec("integration-secret-that-is-long-enough"));
  const principal = (id: string, role: "USER" | "ADMIN"): Principal => ({
    displayName: id, email: null, employeeCode: id, id, policyVersion: 1, role, username: id, version: 1,
  });
  try {
    for (const [id, role] of [[adminId, "ADMIN"], [otherAdminId, "ADMIN"], [userId, "USER"]] as const) {
      await pool.query(`INSERT INTO accounts (account_sub,employee_code,username,display_name,role)
        VALUES ($1,$1,$1,$1,$2)`, [id, role]);
    }
    const createdWork = await service.createWork(principal(userId, "USER"), {
      dueDate: "2026-12-31", id: workId, notes: "", title: "Track active time",
    }, "create-work", "integration-work");
    assert.equal(createdWork.dueDate, "2026-12-31");
    await assert.rejects(
      service.updateWork(principal(userId, "USER"), workId, { ...createdWork, dueDate: "2027-01-15", status: "TODO", version: 1 }, "bad-date", "integration-date"),
      (error: unknown) => error instanceof DomainError && error.code === "CONFLICT",
    );
    const doing = await service.updateWork(principal(userId, "USER"), workId, {
      dueDate: createdWork.dueDate, dueDateChangeReason: null, notes: "", status: "DOING", title: createdWork.title, version: 1,
    }, "start-work", "integration-start");
    await pool.query("UPDATE work SET doing_started_at=now()-interval '1 hour' WHERE work_id=$1", [workId]);
    const done = await service.updateWork(principal(userId, "USER"), workId, {
      dueDate: doing.dueDate, dueDateChangeReason: null, notes: "", status: "DONE", title: doing.title, version: 2,
    }, "finish-work", "integration-finish");
    assert.equal(done.activeSeconds >= 3600, true);
    const created = await service.createSubmission(principal(userId, "USER"), {
      amountMinor: 12500, billingMonth: "2026-12", category: "INTERNET_ALLOWANCE", id: submissionId, kind: "CLAIM",
    }, "create-one", "integration-create");
    assert.equal(created.status, "PENDING");
    const replay = await service.createSubmission(principal(userId, "USER"), {
      amountMinor: 12500, billingMonth: "2026-12", category: "INTERNET_ALLOWANCE", id: submissionId, kind: "CLAIM",
    }, "create-one", "integration-replay");
    assert.equal(replay.id, submissionId);

    await assert.rejects(
      service.decide(principal(userId, "USER"), submissionId, { decision: "APPROVE", version: 1 }, "user-decision", "integration-user"),
      (error: unknown) => error instanceof DomainError && error.code === "FORBIDDEN",
    );
    const approved = await service.decide(principal(adminId, "ADMIN"), submissionId, { decision: "APPROVE", version: 1 }, "admin-decision", "integration-admin");
    assert.equal(approved.status, "APPROVED");

    const ownerNotifications = await service.listNotifications(principal(userId, "USER"), 20);
    assert.equal(ownerNotifications.data.some((item) => item.type === "SUBMISSION_UPDATED"), true);
    assert.equal(ownerNotifications.data.some((item) => item.actorName === adminId && item.subjectKind === "CLAIM"), true);
    const adminNotifications = await service.listNotifications(principal(adminId, "ADMIN"), 20);
    assert.equal(adminNotifications.data.some((item) => item.type === "SUBMISSION_RECEIVED"), true);
    const adminNotification = adminNotifications.data[0]!;
    await assert.rejects(service.deleteNotification(principal(otherAdminId, "ADMIN"), adminNotification.id),
      (error: unknown) => error instanceof DomainError && error.code === "NOT_FOUND");
    await assert.rejects(service.markNotificationRead(principal(otherAdminId, "ADMIN"), adminNotification.id),
      (error: unknown) => error instanceof DomainError && error.code === "NOT_FOUND");
    assert.deepEqual(await service.markNotificationRead(principal(adminId, "ADMIN"), adminNotification.id), { id: adminNotification.id });
    assert.notEqual((await service.listNotifications(principal(adminId, "ADMIN"), 20)).data.find((item) => item.id === adminNotification.id)?.readAt, null);
    assert.deepEqual(await service.deleteNotification(principal(adminId, "ADMIN"), adminNotification.id), { id: adminNotification.id });

    await pool.query("DELETE FROM submissions WHERE submission_id=$1", [submissionId]);
    const retainedAudit = await service.listAudit(principal(adminId, "ADMIN"), 100, null, "CLAIM", userId);
    assert.equal(retainedAudit.data.some((entry) => entry.entityId === submissionId && entry.activityType === "CLAIM"), true);
    const auditPageOne = await service.listAudit(principal(adminId, "ADMIN"), 1);
    assert.equal(auditPageOne.data.length, 1);
    assert.equal(auditPageOne.page.hasMore, true);
    assert.notEqual(auditPageOne.page.nextCursor, null);
    const auditPageTwo = await service.listAudit(principal(adminId, "ADMIN"), 1, auditPageOne.page.nextCursor);
    assert.equal(auditPageTwo.data.length, 1);
    assert.notEqual(auditPageTwo.data[0]?.id, auditPageOne.data[0]?.id);

    const removable = await service.createAccount(principal(adminId, "ADMIN"), {
      displayName: "Temporary User", employeeCode: `temp-${suffix}`, role: "USER", username: `temp-${suffix}`,
    }, `temp-${suffix}`, "create-temp", "integration-temp");
    assert.deepEqual(await service.deleteAccount(principal(adminId, "ADMIN"), removable.id, "delete-temp", "integration-delete-temp"), { id: removable.id });
  } finally {
    await pool.query("DELETE FROM idempotency_records WHERE actor_sub IN ($1,$2,$3)", [adminId, otherAdminId, userId]);
    await pool.query("DELETE FROM notifications WHERE recipient_sub IN ($1,$2,$3)", [adminId, otherAdminId, userId]);
    await pool.query("DELETE FROM work WHERE work_id=$1", [workId]);
    await pool.query("DELETE FROM submissions WHERE submission_id=$1", [submissionId]);
    await pool.query("UPDATE accounts SET active=false WHERE account_sub IN ($1,$2,$3)", [adminId, otherAdminId, userId]);
  }
});

test("work creator editing, assignee status, stable order and parent completion are enforced", async () => {
  const suffix = randomUUID();
  const adminId = `rules-admin-${suffix}`;
  const userId = `rules-user-${suffix}`;
  const firstId = randomUUID();
  const parentId = randomUUID();
  const childId = randomUUID();
  const service = new DashboardService(pool, new CursorCodec("work-rules-secret-that-is-long-enough"));
  const principal = (id: string, role: "USER" | "ADMIN"): Principal => ({
    displayName: id, email: null, employeeCode: id, id, policyVersion: 1, role, username: id, version: 1,
  });
  try {
    await pool.query(`INSERT INTO accounts (account_sub,employee_code,username,display_name,role) VALUES ($1,$1,$1,$1,'ADMIN'),($2,$2,$2,$2,'USER')`, [adminId, userId]);
    const first = await service.createWork(principal(adminId, "ADMIN"), { assigneeSub: userId, dueDate: "2027-01-10", id: firstId, notes: "", title: "First work" }, "rules-first", "rules-first");
    const parent = await service.createWork(principal(adminId, "ADMIN"), { assigneeSub: userId, dueDate: "2027-01-11", id: parentId, notes: "", title: "Parent work" }, "rules-parent", "rules-parent");
    const child = await service.createWork(principal(adminId, "ADMIN"), { assigneeSub: userId, dueDate: "2027-01-12", id: childId, notes: "", parentId, title: "Child work" }, "rules-child", "rules-child");
    await pool.query(`UPDATE work SET created_at=CASE work_id
      WHEN $1 THEN '2025-01-10T04:00:00Z'::timestamptz
      WHEN $2 THEN '2025-01-11T04:00:00Z'::timestamptz
      WHEN $3 THEN '2025-01-12T04:00:00Z'::timestamptz END,
      due_date=CASE WHEN work_id=$2 THEN '2025-01-10'::date ELSE due_date END
      WHERE work_id IN ($1,$2,$3)`, [firstId, parentId, childId]);
    await pool.query("UPDATE work_status_history h SET started_at=w.created_at FROM work w WHERE h.work_id=w.work_id AND h.work_id IN ($1,$2,$3)", [firstId, parentId, childId]);

    const edited = await service.updateWork(principal(adminId, "ADMIN"), firstId, { dueDate: first.dueDate, notes: "Creator edit", status: first.status, title: first.title, version: first.version }, "rules-edit", "rules-edit");
    await assert.rejects(service.updateWork(principal(adminId, "ADMIN"), firstId, { dueDate: edited.dueDate, notes: edited.notes, status: "DOING", title: edited.title, version: edited.version }, "rules-admin-status", "rules-admin-status"), (error: unknown) => error instanceof DomainError && error.code === "FORBIDDEN");
    await assert.rejects(service.updateWork(principal(userId, "USER"), firstId, { dueDate: edited.dueDate, notes: "Assignee edit", status: edited.status, title: edited.title, version: edited.version }, "rules-user-edit", "rules-user-edit"), (error: unknown) => error instanceof DomainError && error.code === "FORBIDDEN");
    await service.updateWork(principal(userId, "USER"), firstId, { dueDate: edited.dueDate, notes: edited.notes, status: "DOING", title: edited.title, version: edited.version }, "rules-user-status", "rules-user-status");

    await assert.rejects(service.overview(principal(userId, "USER"), { accountSub: userId }),
      (error: unknown) => error instanceof DomainError && error.code === "FORBIDDEN");
    await assert.rejects(service.listWorkHistory(principal(userId, "USER"), { accountSub: adminId }, 10),
      (error: unknown) => error instanceof DomainError && error.code === "FORBIDDEN");
    const ownHistory = await service.listWorkHistory(principal(userId, "USER"), {}, 10);
    assert.equal(ownHistory.data.some((group) => group.parent.id === firstId), true);
    const adminHistory = await service.listWorkHistory(principal(adminId, "ADMIN"), { accountSub: userId }, 10);
    assert.equal(adminHistory.data.some((group) => group.parent.id === parentId && group.children.some((item) => item.id === childId)), true);
    await assert.rejects(service.listWorkReport(principal(userId, "USER"), { from: "2025-01-01", to: "2025-01-31" }),
      (error: unknown) => error instanceof DomainError && error.code === "FORBIDDEN");
    assert.equal((await service.listWorkReport(principal(adminId, "ADMIN"), { from: "2025-01-01", to: "2025-01-31" })).length >= 3, true);
    const currentOverview = await service.overview(principal(adminId, "ADMIN"), { accountSub: userId });
    assert.deepEqual(currentOverview.employees.map((employee) => employee.accountSub), [userId]);
    assert.equal(currentOverview.employees[0]?.currentWork.some((item) => item.id === firstId), true);
    const beforeCreation = await service.overview(principal(adminId, "ADMIN"), { accountSub: userId, date: "2025-01-09" });
    assert.equal(beforeCreation.employees[0]?.currentWork.length, 0);
    const createdDateOverview = await service.overview(principal(adminId, "ADMIN"), { accountSub: userId, date: "2025-01-10" });
    assert.deepEqual(createdDateOverview.employees[0]?.currentWork.map((item) => item.id), [firstId]);
    const carryForwardOverview = await service.overview(principal(adminId, "ADMIN"), { accountSub: userId, date: "2025-01-11" });
    assert.deepEqual(carryForwardOverview.employees[0]?.currentWork.map((item) => item.id), [firstId, parentId]);
    assert.equal(carryForwardOverview.employees[0]?.overdueCount, 1);

    await assert.rejects(service.updateWork(principal(userId, "USER"), parentId, { dueDate: "2025-01-10", notes: parent.notes, status: "DONE", title: parent.title, version: parent.version }, "rules-parent-early", "rules-parent-early"), (error: unknown) => error instanceof DomainError && error.code === "CONFLICT");
    const childDone = await service.updateWork(principal(userId, "USER"), childId, { dueDate: child.dueDate, notes: child.notes, status: "DONE", title: child.title, version: child.version }, "rules-child-done", "rules-child-done");
    assert.equal(childDone.status, "DONE");
    const parentDone = await service.updateWork(principal(userId, "USER"), parentId, { dueDate: "2025-01-10", notes: parent.notes, status: "DONE", title: parent.title, version: parent.version }, "rules-parent-done", "rules-parent-done");
    assert.equal(parentDone.status, "DONE");
    assert.deepEqual((await service.listByEmployee(principal(adminId, "ADMIN"), userId, 20)).data.map((item) => item.id), [firstId, parentId, childId]);
  } finally {
    await pool.query("DELETE FROM idempotency_records WHERE actor_sub IN ($1,$2)", [adminId, userId]);
    await pool.query("DELETE FROM notifications WHERE recipient_sub IN ($1,$2) OR actor_sub IN ($1,$2)", [adminId, userId]);
    await pool.query("DELETE FROM work WHERE work_id IN ($1,$2,$3)", [childId, parentId, firstId]);
    await pool.query("UPDATE accounts SET active=false WHERE account_sub IN ($1,$2)", [adminId, userId]);
  }
});
