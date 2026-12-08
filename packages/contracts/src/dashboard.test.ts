import assert from "node:assert/strict";
import test from "node:test";

import { principalSchema, roleSchema } from "./dashboard.ts";

test("accepts only the two contracted roles", () => {
  assert.equal(roleSchema.safeParse("USER").success, true);
  assert.equal(roleSchema.safeParse("ADMIN").success, true);
  assert.equal(roleSchema.safeParse("SUPER_ADMIN").success, false);
  assert.equal(roleSchema.safeParse("MANAGER").success, false);
});

test("principal rejects removed permission and department fields", () => {
  const result = principalSchema.safeParse({
    id: "demo-user",
    displayName: "Demo User",
    employeeCode: "EMP-001",
    permissions: ["claims.approve.scope"],
    role: "USER",
    policyVersion: 1,
  });

  assert.equal(result.success, false);
});

