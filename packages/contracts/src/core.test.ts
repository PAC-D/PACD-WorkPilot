import assert from "node:assert/strict";
import test from "node:test";

import { auditEntrySchema, createAccountInputSchema, createHostedDashboardAccountInputSchema, createSubmissionInputSchema, createWorkInputSchema, overviewFilterSchema, submissionDecisionInputSchema, workHistoryFilterSchema, workReportFilterSchema } from "./core.ts";

const id = "11111111-1111-4111-8111-111111111111";

test("claim and request inputs enforce mutually exclusive fields", () => {
  assert.equal(createSubmissionInputSchema.safeParse({ id, kind: "CLAIM", category: "INTERNET_ALLOWANCE", billingMonth: "2026-12", amountMinor: 1000 }).success, true);
  assert.equal(createSubmissionInputSchema.safeParse({ id, kind: "CLAIM", category: "INTERNET_ALLOWANCE", billingMonth: "2026-12", amountMinor: 1000, title: "Not allowed" }).success, false);
  assert.equal(createSubmissionInputSchema.safeParse({ id, kind: "REQUEST", category: "IT_SUPPORT", title: "Laptop issue", details: "The device will not start" }).success, true);
  assert.equal(createSubmissionInputSchema.safeParse({ id, kind: "REQUEST", category: "IT_SUPPORT", title: "Laptop issue", details: "The device will not start", amountMinor: 1000 }).success, false);
});

test("Other requires a custom category and fixed categories reject it", () => {
  assert.equal(createSubmissionInputSchema.safeParse({ id, kind: "CLAIM", category: "OTHER", customCategory: "Training", billingMonth: "2026-12", amountMinor: 1000 }).success, true);
  assert.equal(createSubmissionInputSchema.safeParse({ id, kind: "CLAIM", category: "OTHER", billingMonth: "2026-12", amountMinor: 1000 }).success, false);
  assert.equal(createSubmissionInputSchema.safeParse({ id, kind: "CLAIM", category: "MOBILE_ALLOWANCE", customCategory: "Phone", billingMonth: "2026-12", amountMinor: 1000 }).success, false);
});

test("rejection requires a reason and approval rejects one", () => {
  assert.equal(submissionDecisionInputSchema.safeParse({ decision: "REJECT", version: 1 }).success, false);
  assert.equal(submissionDecisionInputSchema.safeParse({ decision: "REJECT", reason: "Receipt is unreadable", version: 1 }).success, true);
  assert.equal(submissionDecisionInputSchema.safeParse({ decision: "APPROVE", reason: "unused", version: 1 }).success, false);
});

test("work creation requires a client UUID and approximate due date", () => {
  assert.equal(createWorkInputSchema.safeParse({ dueDate: "2026-12-31", id, title: "Prepare report" }).success, true);
  assert.equal(createWorkInputSchema.safeParse({ id, title: "Prepare report" }).success, false);
  assert.equal(createWorkInputSchema.safeParse({ dueDate: "2026-12-31", id: "work-1", title: "Prepare report" }).success, false);
});

test("account validation explains username and email formats", () => {
  const username = createAccountInputSchema.safeParse({ displayName: "Example User", employeeCode: "E-1", role: "USER", username: "Upper Case" });
  assert.equal(username.success, false);
  if (!username.success) assert.match(username.error.issues[0]?.message ?? "", /lowercase letters/);
  const email = createAccountInputSchema.safeParse({ displayName: "Example User", email: "not-an-email", employeeCode: "E-1", role: "USER", username: "example.user" });
  assert.equal(email.success, false);
  if (!email.success) assert.match(email.error.issues[0]?.message ?? "", /valid email address/);
});

test("hosted account creation explains temporary password requirements", () => {
  const base = { displayName: "Example User", employeeCode: "E-1", role: "USER", username: "example.user" };
  assert.equal(createHostedDashboardAccountInputSchema.safeParse({ ...base, temporaryPassword: "Temporary-42!" }).success, true);
  const weak = createHostedDashboardAccountInputSchema.safeParse({ ...base, temporaryPassword: "lowercase-only" });
  assert.equal(weak.success, false);
  if (!weak.success) assert.match(weak.error.issues[0]?.message ?? "", /uppercase letter/);
});

test("audit activity type distinguishes claim and request presentation", () => {
  const base = { action: "submission.created", actorName: "Amina", actorSub: "user-1", entityId: id,
    entityType: "SUBMISSION", id, occurredAt: "2026-12-06T10:00:00.000Z", reason: null };
  assert.equal(auditEntrySchema.safeParse({ ...base, activityType: "CLAIM" }).success, true);
  assert.equal(auditEntrySchema.safeParse({ ...base, activityType: "SUBMISSION" }).success, false);
});

test("overview filters accept one account and an ISO creation-date cutoff", () => {
  assert.equal(overviewFilterSchema.safeParse({ accountSub: "user-1", date: "2026-12-08" }).success, true);
  assert.equal(overviewFilterSchema.safeParse({ date: "12/08/2026" }).success, false);
  assert.equal(overviewFilterSchema.safeParse({ from: "2026-12-01", to: "2026-12-08" }).success, false);
});

test("work history and report filters require valid bounded date shapes", () => {
  assert.equal(workHistoryFilterSchema.safeParse({ accountSub: "user-1", date: "2026-12-10" }).success, true);
  assert.equal(workHistoryFilterSchema.safeParse({ from: "2026-12-01" }).success, false);
  assert.equal(workReportFilterSchema.safeParse({ from: "2026-12-01", to: "2026-12-10" }).success, true);
  assert.equal(workReportFilterSchema.safeParse({ from: "2026-12-10", to: "2026-12-01" }).success, false);
});
