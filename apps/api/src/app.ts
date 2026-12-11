import {
  auditFilterTypeSchema, createAccountInputSchema, createHostedDashboardAccountInputSchema, createSubmissionInputSchema,
  createWorkInputSchema, paySubmissionInputSchema, resubmitSubmissionInputSchema,
  overviewFilterSchema,
  submissionDecisionInputSchema, updateAccountInputSchema, updateOwnProfileInputSchema, updateWorkInputSchema,
  uploadIntentSchema, workHistoryFilterSchema, workReportFilterSchema, type AccountRecord, type CreateAccountInput, type CreateHostedDashboardAccountInput,
  type Principal,
} from "@pacd/contracts";
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { requestId } from "hono/request-id";

import { CursorError } from "./common/cursor.ts";
import { DomainError, type DashboardService } from "./modules/dashboard-service.ts";
import { buildWorkReport } from "./reports/work-report.ts";
import type { FileService } from "./files/file-service.ts";
import type { LocalObjectStorage } from "./files/local-storage.ts";

export interface ApiDependencies {
  authenticate: (request: Request) => Promise<Principal | null>;
  createUser?: (actor: Principal, input: CreateHostedDashboardAccountInput, idempotencyKey: string, requestId: string) => Promise<AccountRecord>;
  files?: FileService;
  listLocalIdentities?: () => Promise<ReadonlyArray<{
    displayName: string; employeeCode: string; id: string; role: Principal["role"]; username: string;
  }>>;
  localFiles?: LocalObjectStorage;
  platform?: DashboardService;
  webOrigin: string;
}

export function createApi(dependencies: ApiDependencies) {
  const app = new Hono();
  app.use("*", requestId());
  app.use("/api/*", cors({
    allowHeaders: ["Authorization", "Content-Type", "Idempotency-Key", "If-Match", "X-PACD-Dashboard-Local-User"],
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"], credentials: false, origin: dependencies.webOrigin,
  }));

  app.get("/health", (context) => context.json({ status: "ok" }));
  app.get("/api/v1/me", async (context) => {
    const actor = await dependencies.authenticate(context.req.raw);
    return actor ? context.json({ data: actor }) : unauthenticated(context);
  });

  if (dependencies.listLocalIdentities) {
    app.get("/api/v1/development/identities", async (context) => context.json({ data: await dependencies.listLocalIdentities?.() }));
  }

  if (dependencies.platform) {
    const platform = dependencies.platform;
    const authenticate = (request: Request) => dependencies.authenticate(request);
    const limit = (value: string | undefined) => Math.min(100, Math.max(1, Number.parseInt(value ?? "20", 10) || 20));
    const invalid = (context: Context, details: unknown) => context.json({
      error: { code: "VALIDATION_ERROR" as const, details, message: "Check the submitted fields", requestId: context.get("requestId") },
    }, 400);
    const key = (context: Context) => context.req.header("Idempotency-Key") ?? "";

    app.patch("/api/v1/me", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = updateOwnProfileInputSchema.safeParse(await context.req.json()); if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json({ data: await platform.updateOwnProfile(actor, parsed.data, key(context), context.get("requestId")) });
    });

    app.get("/api/v1/accounts", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json(await platform.listAccounts(actor, limit(context.req.query("limit")), context.req.query("cursor")));
    });
    app.post("/api/v1/accounts", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const body: unknown = await context.req.json();
      if (dependencies.createUser) {
        const parsed = createHostedDashboardAccountInputSchema.safeParse(body); if (!parsed.success) return invalid(context, parsed.error.flatten());
        return context.json({ data: await dependencies.createUser(actor, parsed.data, key(context), context.get("requestId")) }, 201);
      }
      const parsed = createAccountInputSchema.safeParse(body); if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json({ data: await platform.createLocalAccount(actor, parsed.data, key(context), context.get("requestId")) }, 201);
    });
    app.patch("/api/v1/accounts/:id", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = updateAccountInputSchema.safeParse(await context.req.json()); if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json({ data: await platform.updateAccount(actor, context.req.param("id"), parsed.data, key(context), context.get("requestId")) });
    });
    app.delete("/api/v1/accounts/:id", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json({ data: await platform.deleteAccount(actor, context.req.param("id"), key(context), context.get("requestId")) });
    });

    app.get("/api/v1/work/mine", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json(await platform.listMine(actor, limit(context.req.query("limit")), context.req.query("cursor")));
    });
    app.get("/api/v1/work/by-employee/:id", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json(await platform.listByEmployee(actor, context.req.param("id"), limit(context.req.query("limit")), context.req.query("cursor")));
    });
    app.get("/api/v1/work/history", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = workHistoryFilterSchema.safeParse({ accountSub: context.req.query("accountSub") || undefined, date: context.req.query("date") || undefined });
      if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json(await platform.listWorkHistory(actor, parsed.data, limit(context.req.query("limit")), context.req.query("cursor")));
    });
    app.get("/api/v1/work/report.xlsx", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = workReportFilterSchema.safeParse({ from: context.req.query("from"), to: context.req.query("to") });
      if (!parsed.success) return invalid(context, parsed.error.flatten());
      const bytes = await buildWorkReport(await platform.listWorkReport(actor, parsed.data), parsed.data);
      return new Response(bytes, { headers: { "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="pacd-work-report-${parsed.data.from}-to-${parsed.data.to}.xlsx"`,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
    });
    app.post("/api/v1/work", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = createWorkInputSchema.safeParse(await context.req.json()); if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json({ data: await platform.createWork(actor, parsed.data, key(context), context.get("requestId")) }, 201);
    });
    app.patch("/api/v1/work/:id", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = updateWorkInputSchema.safeParse(await context.req.json()); if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json({ data: await platform.updateWork(actor, context.req.param("id"), parsed.data, key(context), context.get("requestId")) });
    });
    app.delete("/api/v1/work/:id", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json({ data: await platform.deleteWork(actor, context.req.param("id"), key(context), context.get("requestId")) });
    });

    app.get("/api/v1/submissions", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json(await platform.listSubmissions(actor, limit(context.req.query("limit")), context.req.query("cursor")));
    });
    app.post("/api/v1/submissions", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = createSubmissionInputSchema.safeParse(await context.req.json()); if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json({ data: await platform.createSubmission(actor, parsed.data, key(context), context.get("requestId")) }, 201);
    });
    app.patch("/api/v1/submissions/:id/resubmit", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = resubmitSubmissionInputSchema.safeParse(await context.req.json()); if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json({ data: await platform.resubmit(actor, context.req.param("id"), parsed.data.version, key(context), context.get("requestId")) });
    });
    app.post("/api/v1/submissions/:id/decision", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = submissionDecisionInputSchema.safeParse(await context.req.json()); if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json({ data: await platform.decide(actor, context.req.param("id"), parsed.data, key(context), context.get("requestId")) });
    });
    app.post("/api/v1/submissions/:id/pay", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = paySubmissionInputSchema.safeParse(await context.req.json()); if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json({ data: await platform.pay(actor, context.req.param("id"), parsed.data, key(context), context.get("requestId")) });
    });

    app.get("/api/v1/notifications", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json(await platform.listNotifications(actor, limit(context.req.query("limit")), context.req.query("cursor")));
    });
    app.delete("/api/v1/notifications/:id", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json({ data: await platform.deleteNotification(actor, context.req.param("id")) });
    });
    app.patch("/api/v1/notifications/:id/read", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json({ data: await platform.markNotificationRead(actor, context.req.param("id")) });
    });
    app.get("/api/v1/overview", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = overviewFilterSchema.safeParse({ accountSub: context.req.query("accountSub") || undefined, date: context.req.query("date") || undefined });
      if (!parsed.success) return invalid(context, parsed.error.flatten());
      return context.json({ data: await platform.overview(actor, parsed.data) });
    });
    app.get("/api/v1/audit", async (context) => {
      const actor = await authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const rawType = context.req.query("type");
      const parsedType = rawType ? auditFilterTypeSchema.safeParse(rawType) : null;
      if (parsedType && !parsedType.success) return invalid(context, parsedType.error.flatten());
      return context.json(await platform.listAudit(actor, limit(context.req.query("limit")), context.req.query("cursor"),
        parsedType?.data, context.req.query("actorSub")));
    });
  }

  if (dependencies.files) {
    const files = dependencies.files;
    app.post("/api/v1/files/presign-upload", async (context) => {
      const actor = await dependencies.authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      const parsed = uploadIntentSchema.safeParse(await context.req.json());
      if (!parsed.success) return context.json({ error: { code: "VALIDATION_ERROR", details: parsed.error.flatten(), message: "Check the submitted fields", requestId: context.get("requestId") } }, 400);
      return context.json({ data: await files.authorizeUpload(actor, parsed.data, context.req.header("Idempotency-Key") ?? "", context.get("requestId")) }, 201);
    });
    app.post("/api/v1/files/:id/finalize", async (context) => {
      const actor = await dependencies.authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json({ data: await files.finalize(actor, context.req.param("id"), context.req.header("Idempotency-Key") ?? "", context.get("requestId")) });
    });
    app.get("/api/v1/files/:id/download", async (context) => {
      const actor = await dependencies.authenticate(context.req.raw); if (!actor) return unauthenticated(context);
      return context.json({ data: await files.authorizeDownload(actor, context.req.param("id")) });
    });
  }

  if (dependencies.localFiles) {
    const local = dependencies.localFiles;
    app.put("/api/v1/local-files/:ticket", async (context) => {
      try { await local.put(context.req.param("ticket"), context.req.raw.body, context.req.header("Content-Type") ?? ""); return context.body(null, 204); }
      catch { return context.json({ error: { code: "VALIDATION_ERROR", message: "Invalid or expired file upload", requestId: context.get("requestId") } }, 400); }
    });
    app.get("/api/v1/local-files/:ticket", async (context) => {
      try { const file = await local.get(context.req.param("ticket")); return new Response(Buffer.from(file.bytes), { headers: { "Cache-Control": "private, no-store", "Content-Disposition": "inline", "Content-Type": file.mimeType, "X-Content-Type-Options": "nosniff" } }); }
      catch { return context.json({ error: { code: "NOT_FOUND", message: "File unavailable", requestId: context.get("requestId") } }, 404); }
    });
  }

  app.notFound((context) => context.json({ error: { code: "NOT_FOUND", message: "Resource not found", requestId: context.get("requestId") } }, 404));
  app.onError((error, context) => {
    if (error instanceof CursorError) return context.json({ error: { code: "INVALID_CURSOR", message: error.message, requestId: context.get("requestId") } }, 400);
    if (error instanceof DomainError) {
      const status = error.code === "FORBIDDEN" ? 403 : error.code === "NOT_FOUND" ? 404 : 409;
      return context.json({ error: { code: error.code, message: error.message, requestId: context.get("requestId") } }, status);
    }
    return context.json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred", requestId: context.get("requestId") } }, 500);
  });
  return app;
}

function unauthenticated(context: Context) {
  return context.json({ error: { code: "UNAUTHENTICATED", message: "Authentication required", requestId: context.get("requestId") } }, 401);
}
