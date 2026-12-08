import assert from "node:assert/strict";
import test from "node:test";

import type { Principal } from "@pacd/contracts";

import { canAssignWork, canDecideSubmission, canReadOwnedOrAdmin } from "./policy.ts";

const user: Principal = { displayName: "User", email: null, employeeCode: "U-1", id: "user-1", policyVersion: 1, role: "USER", username: "user", version: 1 };
const admin: Principal = { displayName: "Admin", email: null, employeeCode: "A-1", id: "admin-1", policyVersion: 1, role: "ADMIN", username: "admin", version: 1 };

test("users read only their own records while Admin reads organization records", () => {
  assert.equal(canReadOwnedOrAdmin(user, user.id), true);
  assert.equal(canReadOwnedOrAdmin(user, "user-2"), false);
  assert.equal(canReadOwnedOrAdmin(admin, "user-2"), true);
});

test("users assign work only to themselves while Admin may assign others", () => {
  assert.equal(canAssignWork(user, user.id), true);
  assert.equal(canAssignWork(user, "user-2"), false);
  assert.equal(canAssignWork(admin, "user-2"), true);
});

test("self-approval is denied for every actor", () => {
  assert.equal(canDecideSubmission(user, "user-2"), false);
  assert.equal(canDecideSubmission(admin, admin.id), false);
  assert.equal(canDecideSubmission(admin, "user-2"), true);
});
