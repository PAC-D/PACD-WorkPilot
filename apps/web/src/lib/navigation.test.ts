import assert from "node:assert/strict";
import test from "node:test";

import type { Principal } from "@pacd/contracts";

import { getNavigation, getNavigationPath, resolveRoute } from "./navigation.ts";

const admin: Principal = {
  displayName: "Admin Demo",
  email: null,
  employeeCode: "EMP-014",
  id: "demo-admin",
  policyVersion: 3,
  role: "ADMIN",
  username: "admin.demo",
  version: 1,
};

test("Admin navigation contains no duplicate areas", () => {
  const ids = getNavigation(admin).map((item) => item.id);

  assert.deepEqual(ids, ["overview", "work", "submissions", "accounts", "audit", "profile"]);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(getNavigation(admin).find((item) => item.id === "work")?.label, "Work & Reports");
});

test("navigation uses stable production-style paths", () => {
  assert.equal(getNavigationPath("overview", admin), "/dashboard");
  assert.equal(getNavigationPath("submissions", admin), "/submissions");
  assert.equal(getNavigationPath("configuration", admin), null);
});

test("direct routes enforce role and permission visibility", () => {
  assert.deepEqual(resolveRoute("/reports", admin), { kind: "not-found" });
  assert.deepEqual(resolveRoute("/admin", admin), { kind: "not-found" });
  assert.deepEqual(resolveRoute("/settings", admin), { kind: "not-found" });
  assert.deepEqual(resolveRoute("/missing", admin), { kind: "not-found" });
});

test("User navigation excludes admin-only areas and redirects to work", () => {
  const user: Principal = { ...admin, id: "demo-user", role: "USER" };

  assert.deepEqual(getNavigation(user).map((item) => item.id), ["work", "submissions", "profile"]);
  assert.equal(getNavigation(user).find((item) => item.id === "work")?.label, "My Work");
  assert.deepEqual(resolveRoute("/dashboard", user), { kind: "forbidden" });
  assert.deepEqual(resolveRoute("/", user), { kind: "redirect", path: "/work" });
});

test("root and login redirect authenticated users to dashboard", () => {
  assert.deepEqual(resolveRoute("/", admin), { kind: "redirect", path: "/dashboard" });
  assert.deepEqual(resolveRoute("/login", admin), { kind: "redirect", path: "/dashboard" });
});

