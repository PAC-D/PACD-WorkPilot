import assert from "node:assert/strict";
import test from "node:test";

import { addBasePath, normalizeBasePath, stripBasePath } from "./base-path.ts";

test("normalizes root and nested deployment paths", () => {
  assert.equal(normalizeBasePath(undefined), "");
  assert.equal(normalizeBasePath("/"), "");
  assert.equal(normalizeBasePath("/pacd-dashboard/"), "/pacd-dashboard");
});

test("adds the deployment prefix without changing canonical application paths", () => {
  assert.equal(addBasePath("/dashboard", ""), "/dashboard");
  assert.equal(addBasePath("/dashboard", "/pacd-dashboard"), "/pacd-dashboard/dashboard");
  assert.equal(addBasePath("/logo_left.png", "/pacd-dashboard"), "/pacd-dashboard/logo_left.png");
  assert.equal(addBasePath("/", "/pacd-dashboard"), "/pacd-dashboard/");
});

test("strips only the configured deployment prefix", () => {
  assert.equal(stripBasePath("/pacd-dashboard/dashboard", "/pacd-dashboard"), "/dashboard");
  assert.equal(stripBasePath("/pacd-dashboard/", "/pacd-dashboard"), "/");
  assert.equal(stripBasePath("/other/dashboard", "/pacd-dashboard"), null);
});
