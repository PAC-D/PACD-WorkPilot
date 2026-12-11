import assert from "node:assert/strict";
import test from "node:test";

import type { Principal } from "@pacd/contracts";

import { createApi } from "../app.ts";
import type { DashboardService } from "../modules/dashboard-service.ts";

const principal: Principal = {
  displayName: "Test User",
  email: null,
  employeeCode: "EMP-001",
  id: "sub-1",
  policyVersion: 1,
  role: "USER",
  username: "test.user",
  version: 1,
};

function testApi(authenticate: () => Promise<Principal | null>, platform?: DashboardService) {
  return createApi({ authenticate, platform, webOrigin: "http://127.0.0.1:5173" });
}

test("GET /me returns the authenticated principal", async () => {
  const response = await testApi(async () => principal).request("/api/v1/me");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { data: principal });
});

test("GET /me returns the standard unauthenticated envelope", async () => {
  const response = await testApi(async () => null).request("/api/v1/me");
  const body = await response.json() as { error: { code: string; requestId: string } };
  assert.equal(response.status, 401);
  assert.equal(body.error.code, "UNAUTHENTICATED");
  assert.equal(body.error.requestId.length > 0, true);
});

test("local browser origin and identity header pass CORS preflight", async () => {
  const response = await testApi(async () => null).request("/api/v1/me", {
    headers: {
      "Access-Control-Request-Headers": "x-pacd-dashboard-local-user",
      "Access-Control-Request-Method": "GET",
      Origin: "http://127.0.0.1:5173",
    },
    method: "OPTIONS",
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), "http://127.0.0.1:5173");
  assert.match(response.headers.get("access-control-allow-headers") ?? "", /X-PACD-Dashboard-Local-User/i);
  assert.match(response.headers.get("access-control-allow-headers") ?? "", /Authorization/i);
});

test("GET /overview rejects a non-ISO date before querying data", async () => {
  const platform = {} as unknown as DashboardService;
  const response = await testApi(async () => principal, platform).request("/api/v1/overview?date=12%2F08%2F2026");
  const body = await response.json() as { error: { code: string; details: unknown } };
  assert.equal(response.status, 400);
  assert.equal(body.error.code, "VALIDATION_ERROR");
  assert.notEqual(body.error.details, null);
});

test("work history requires authentication and report dates are validated", async () => {
  const platform = {} as unknown as DashboardService;
  assert.equal((await testApi(async () => null, platform).request("/api/v1/work/history")).status, 401);
  const response = await testApi(async () => principal, platform).request("/api/v1/work/report.xlsx?from=2026-12-10&to=2026-12-01");
  assert.equal(response.status, 400);
});
