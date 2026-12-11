import {
  accountRecordSchema, auditEntrySchema, coreListResponseSchema, fileRecordSchema, notificationSchema,
  overviewSchema, principalSchema, submissionSchema, uploadAuthorizationSchema, workHistoryGroupSchema, workItemSchema,
  type AuditFilterType, type CreateAccountInput, type CreateHostedDashboardAccountInput, type CreateSubmissionInput, type CreateWorkInput,
  type OverviewFilter, type PaySubmissionInput, type Principal, type SubmissionDecisionInput, type UpdateAccountInput,
  type UpdateOwnProfileInput, type UpdateWorkInput, type WorkHistoryFilter, type WorkReportFilter,
} from "@pacd/contracts";
import { z } from "zod";

import { authMode, hostedAuthClient } from "../features/auth/auth-client";

const apiBase = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000/api/v1";
const identityKey = "pacd-dashboard.localIdentity";
export const fileUploadsEnabled = authMode === "local" || import.meta.env.VITE_FILE_UPLOADS_ENABLED === "true";

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

function parsePayload<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(502, "The server returned data in an unexpected format. Refresh the page and try again.");
  }
  return parsed.data;
}

function localIdentity(): string | null { return sessionStorage.getItem(identityKey); }

async function authorizedHeaders(accept: string, initial?: HeadersInit): Promise<Headers> {
  const headers = new Headers(initial);
  headers.set("Accept", accept);
  const identity = localIdentity();
  if (identity) headers.set("X-PACD-Dashboard-Local-User", identity);
  if (authMode === "cognito") {
    const token = await hostedAuthClient.accessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  return headers;
}

async function request(path: string, init: RequestInit = {}): Promise<unknown> {
  const headers = await authorizedHeaders("application/json", init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  let response: Response;
  try { response = await fetch(`${apiBase}${path}`, { ...init, headers }); }
  catch { throw new ApiError(0, `Cannot reach the PACD Dashboard API at ${apiBase}. Check the server connection, then retry.`); }
  let body: unknown;
  try { body = await response.json() as unknown; }
  catch { throw new ApiError(response.status || 502, "The server returned an unreadable response. Refresh the page and try again."); }
  if (!response.ok) {
    const parsed = z.object({ error: z.object({
      details: z.object({ fieldErrors: z.record(z.string(), z.array(z.string())).optional(), formErrors: z.array(z.string()).optional() }).optional(),
      message: z.string(),
    }) }).safeParse(body);
    if (!parsed.success) throw new ApiError(response.status, "Request failed");
    const fields = parsed.data.error.details?.fieldErrors;
    const firstField = fields ? Object.entries(fields).find(([, messages]) => messages.length > 0) : undefined;
    const fieldMessage = firstField ? `${firstField[0].replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}: ${firstField[1][0]}` : undefined;
    const formMessage = parsed.data.error.details?.formErrors?.[0];
    throw new ApiError(response.status, fieldMessage ?? formMessage ?? parsed.data.error.message);
  }
  return body;
}

async function write<T>(path: string, input: unknown, schema: z.ZodType<T>, method = "POST"): Promise<T> {
  const body = await request(path, {
    body: input === undefined ? undefined : JSON.stringify(input),
    headers: { "Idempotency-Key": crypto.randomUUID() }, method,
  });
  return parsePayload(z.object({ data: schema }), body).data;
}

const identitySchema = z.object({ displayName: z.string(), employeeCode: z.string(), id: z.string(), role: z.enum(["USER", "ADMIN"]), username: z.string() });

export const apiClient = {
  clearIdentity(): void { sessionStorage.removeItem(identityKey); },
  async listIdentities() { return parsePayload(z.object({ data: z.array(identitySchema) }), await request("/development/identities")).data; },
  async signInLocal(id: string): Promise<Principal> {
    sessionStorage.setItem(identityKey, id);
    try { return await this.me(); } catch (error) { this.clearIdentity(); throw error; }
  },
  async me() { return parsePayload(z.object({ data: principalSchema }), await request("/me")).data; },
  updateOwnProfile(input: UpdateOwnProfileInput) { return write("/me", input, principalSchema, "PATCH"); },

  async accounts(cursor?: string | null) {
    return parsePayload(coreListResponseSchema(accountRecordSchema), await request(`/accounts?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`));
  },
  createAccount(input: CreateAccountInput | CreateHostedDashboardAccountInput) { return write("/accounts", input, accountRecordSchema); },
  updateAccount(id: string, input: UpdateAccountInput) { return write(`/accounts/${encodeURIComponent(id)}`, input, accountRecordSchema, "PATCH"); },
  deleteAccount(id: string) { return write(`/accounts/${encodeURIComponent(id)}`, undefined, z.object({ id: z.string() }), "DELETE"); },

  async workMine(cursor?: string | null) {
    return parsePayload(coreListResponseSchema(workItemSchema), await request(`/work/mine?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`));
  },
  async workByEmployee(accountSub: string, cursor?: string | null) {
    return parsePayload(coreListResponseSchema(workItemSchema), await request(`/work/by-employee/${encodeURIComponent(accountSub)}?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`));
  },
  createWork(input: CreateWorkInput) { return write("/work", input, workItemSchema); },
  updateWork(id: string, input: UpdateWorkInput) { return write(`/work/${encodeURIComponent(id)}`, input, workItemSchema, "PATCH"); },
  deleteWork(id: string) { return write(`/work/${encodeURIComponent(id)}`, undefined, z.object({ id: z.string().uuid() }), "DELETE"); },
  async workHistory(filters: WorkHistoryFilter = {}, cursor?: string | null) {
    const query = new URLSearchParams({ limit: "10" });
    if (filters.accountSub) query.set("accountSub", filters.accountSub);
    if (filters.date) query.set("date", filters.date);
    if (cursor) query.set("cursor", cursor);
    return parsePayload(coreListResponseSchema(workHistoryGroupSchema), await request(`/work/history?${query.toString()}`));
  },
  async downloadWorkReport(filters: WorkReportFilter) {
    const query = new URLSearchParams(filters);
    let response: Response;
    try { response = await fetch(`${apiBase}/work/report.xlsx?${query.toString()}`, { headers: await authorizedHeaders("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") }); }
    catch { throw new ApiError(0, "Cannot reach the PACD Dashboard API. Check the connection, then retry."); }
    if (!response.ok) {
      let message = "Report generation failed";
      try { const body = z.object({ error: z.object({ message: z.string() }) }).parse(await response.json()); message = body.error.message; } catch { /* use concise fallback */ }
      throw new ApiError(response.status, message);
    }
    return response.blob();
  },

  async submissions(cursor?: string | null) {
    return parsePayload(coreListResponseSchema(submissionSchema), await request(`/submissions?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`));
  },
  createSubmission(input: CreateSubmissionInput) { return write("/submissions", input, submissionSchema); },
  resubmitSubmission(id: string, version: number) { return write(`/submissions/${encodeURIComponent(id)}/resubmit`, { version }, submissionSchema, "PATCH"); },
  decideSubmission(id: string, input: SubmissionDecisionInput) { return write(`/submissions/${encodeURIComponent(id)}/decision`, input, submissionSchema); },
  paySubmission(id: string, input: PaySubmissionInput) { return write(`/submissions/${encodeURIComponent(id)}/pay`, input, submissionSchema); },

  async notifications(cursor?: string | null) {
    return parsePayload(coreListResponseSchema(notificationSchema), await request(`/notifications?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`));
  },
  deleteNotification(id: string) { return write(`/notifications/${encodeURIComponent(id)}`, undefined, z.object({ id: z.string().uuid() }), "DELETE"); },
  markNotificationRead(id: string) { return write(`/notifications/${encodeURIComponent(id)}/read`, undefined, z.object({ id: z.string().uuid() }), "PATCH"); },
  async overview(filters: OverviewFilter = {}) {
    const query = new URLSearchParams();
    if (filters.accountSub) query.set("accountSub", filters.accountSub);
    if (filters.date) query.set("date", filters.date);
    return parsePayload(z.object({ data: overviewSchema }), await request(`/overview${query.size ? `?${query.toString()}` : ""}`)).data;
  },
  async audit(filters: { actorSub?: string; cursor?: string | null; type?: AuditFilterType } = {}) {
    const query = new URLSearchParams({ limit: "100" });
    if (filters.cursor) query.set("cursor", filters.cursor);
    if (filters.type) query.set("type", filters.type);
    if (filters.actorSub) query.set("actorSub", filters.actorSub);
    return parsePayload(coreListResponseSchema(auditEntrySchema), await request(`/audit?${query.toString()}`));
  },

  async uploadSubmissionFile(submissionId: string, file: File) {
    const authorization = await write("/files/presign-upload", {
      fileName: file.name, mimeType: file.type, sizeBytes: file.size, submissionId,
    }, uploadAuthorizationSchema);
    const uploaded = await fetch(authorization.url, { body: file, headers: authorization.headers, method: "PUT" });
    if (!uploaded.ok) throw new ApiError(uploaded.status, "File upload failed");
    return write(`/files/${encodeURIComponent(authorization.file.id)}/finalize`, undefined, fileRecordSchema);
  },
  async downloadFile(id: string) {
    return parsePayload(z.object({ data: z.object({ expiresAt: z.string().datetime(), url: z.string().url() }) }), await request(`/files/${encodeURIComponent(id)}/download`)).data;
  },
};
