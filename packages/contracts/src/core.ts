import { z } from "zod";

import { dateOnlySchema, pageSchema, periodMonthSchema } from "./common.ts";
import { fileRecordSchema } from "./files.ts";

export const accountRoleSchema = z.enum(["USER", "ADMIN"]);
export type AccountRole = z.infer<typeof accountRoleSchema>;

export const accountRecordSchema = z.object({
  active: z.boolean(),
  createdAt: z.string().datetime(),
  displayName: z.string(),
  email: z.string().nullable(),
  employeeCode: z.string(),
  id: z.string(),
  role: accountRoleSchema,
  username: z.string(),
  version: z.number().int().positive(),
});
export type AccountRecord = z.infer<typeof accountRecordSchema>;

export const createAccountInputSchema = z.object({
  displayName: z.string().trim().min(2, "Display name must contain at least 2 characters").max(120, "Display name must not exceed 120 characters"),
  email: z.string().trim().email("Enter a valid email address, for example name@company.com").nullable().optional(),
  employeeCode: z.string().trim().min(2, "Employee code must contain at least 2 characters").max(40, "Employee code must not exceed 40 characters"),
  role: accountRoleSchema,
  username: z.string().trim().min(2, "Username must contain at least 2 characters").max(80, "Username must not exceed 80 characters")
    .regex(/^[a-z0-9._-]+$/, "Username may use lowercase letters, numbers, dots, underscores, and hyphens only"),
}).strict();
export type CreateAccountInput = z.infer<typeof createAccountInputSchema>;

export const createHostedDashboardAccountInputSchema = createAccountInputSchema.extend({
  temporaryPassword: z.string()
    .min(12, "Temporary password must contain at least 12 characters")
    .max(256, "Temporary password must not exceed 256 characters")
    .regex(/[a-z]/, "Temporary password must include a lowercase letter")
    .regex(/[A-Z]/, "Temporary password must include an uppercase letter")
    .regex(/[0-9]/, "Temporary password must include a number")
    .regex(/[^A-Za-z0-9]/, "Temporary password must include a special character")
    .regex(/^\S+$/, "Temporary password must not contain spaces"),
});
export type CreateHostedDashboardAccountInput = z.infer<typeof createHostedDashboardAccountInputSchema>;

export const updateAccountInputSchema = z.object({
  active: z.boolean(),
  displayName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().nullable(),
  role: accountRoleSchema,
  version: z.number().int().positive(),
}).strict();
export type UpdateAccountInput = z.infer<typeof updateAccountInputSchema>;

export const workStatusSchema = z.enum(["TODO", "DOING", "DONE"]);
export type WorkStatus = z.infer<typeof workStatusSchema>;

export const workItemSchema = z.object({
  activeSeconds: z.number().int().nonnegative(),
  assigneeName: z.string(),
  assigneeSub: z.string(),
  childCount: z.number().int().nonnegative(),
  completedChildCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  createdBy: z.string(),
  doingStartedAt: z.string().datetime().nullable(),
  dueDate: z.string().date(),
  id: z.string().uuid(),
  notes: z.string(),
  parentId: z.string().uuid().nullable(),
  parentTitle: z.string().nullable(),
  status: workStatusSchema,
  title: z.string(),
  updatedAt: z.string().datetime(),
  version: z.number().int().positive(),
});
export type WorkItem = z.infer<typeof workItemSchema>;

export const workHistoryFilterSchema = z.object({
  accountSub: z.string().trim().min(1).optional(),
  date: dateOnlySchema.optional(),
}).strict();
export type WorkHistoryFilter = z.infer<typeof workHistoryFilterSchema>;

export const workHistoryGroupSchema = z.object({
  children: z.array(workItemSchema).max(50),
  childrenTruncated: z.boolean(),
  lastActivityAt: z.string().datetime(),
  parent: workItemSchema,
});
export type WorkHistoryGroup = z.infer<typeof workHistoryGroupSchema>;

export const workReportFilterSchema = z.object({
  from: dateOnlySchema,
  to: dateOnlySchema,
}).strict().refine(({ from, to }) => from <= to, {
  message: "The start date must not be after the end date",
  path: ["to"],
});
export type WorkReportFilter = z.infer<typeof workReportFilterSchema>;

export const createWorkInputSchema = z.object({
  assigneeSub: z.string().min(1).optional(),
  dueDate: z.string().date(),
  id: z.string().uuid(),
  notes: z.string().trim().max(5000).default(""),
  parentId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(200),
}).strict();
export type CreateWorkInput = z.infer<typeof createWorkInputSchema>;

export const updateWorkInputSchema = z.object({
  dueDate: z.string().date(),
  dueDateChangeReason: z.string().trim().min(3).max(500).nullable().optional(),
  notes: z.string().trim().max(5000),
  status: workStatusSchema,
  title: z.string().trim().min(2).max(200),
  version: z.number().int().positive(),
}).strict();
export type UpdateWorkInput = z.infer<typeof updateWorkInputSchema>;

export const updateOwnProfileInputSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  version: z.number().int().positive(),
}).strict();
export type UpdateOwnProfileInput = z.infer<typeof updateOwnProfileInputSchema>;

export const submissionKindSchema = z.enum(["CLAIM", "REQUEST"]);
export type SubmissionKind = z.infer<typeof submissionKindSchema>;
export const claimCategorySchema = z.enum(["INTERNET_ALLOWANCE", "TRAVEL_ALLOWANCE", "MOBILE_ALLOWANCE", "OTHER"]);
export const requestCategorySchema = z.enum(["SOFTWARE_INSTALL", "LEAVE", "API_ACCESS", "PURCHASE", "IT_SUPPORT", "GENERAL", "OTHER"]);
export const submissionStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED", "PAID"]);
export type SubmissionStatus = z.infer<typeof submissionStatusSchema>;

const customCategoryRule = <T extends { category: string; customCategory?: string | null }>(value: T) =>
  value.category === "OTHER" ? Boolean(value.customCategory?.trim()) : value.customCategory == null;

const claimInputSchema = z.object({
  amountMinor: z.number().int().positive(),
  billingMonth: periodMonthSchema,
  category: claimCategorySchema,
  customCategory: z.string().trim().min(2).max(80).nullable().optional(),
  id: z.string().uuid(),
  kind: z.literal("CLAIM"),
}).strict().refine(customCategoryRule, { message: "Custom category is allowed and required only for Other", path: ["customCategory"] });

const requestInputSchema = z.object({
  category: requestCategorySchema,
  customCategory: z.string().trim().min(2).max(80).nullable().optional(),
  details: z.string().trim().min(2).max(5000),
  id: z.string().uuid(),
  kind: z.literal("REQUEST"),
  title: z.string().trim().min(2).max(200),
}).strict().refine(customCategoryRule, { message: "Custom category is allowed and required only for Other", path: ["customCategory"] });

export const createSubmissionInputSchema = z.discriminatedUnion("kind", [claimInputSchema, requestInputSchema]);
export type CreateSubmissionInput = z.infer<typeof createSubmissionInputSchema>;

export const submissionSchema = z.object({
  amountMinor: z.number().int().positive().nullable(),
  billingMonth: z.string().nullable(),
  category: z.string(),
  createdAt: z.string().datetime(),
  customCategory: z.string().nullable(),
  details: z.string().nullable(),
  files: z.array(fileRecordSchema),
  id: z.string().uuid(),
  kind: submissionKindSchema,
  ownerName: z.string(),
  paymentRef: z.string().nullable(),
  rejectReason: z.string().nullable(),
  status: submissionStatusSchema,
  title: z.string().nullable(),
  updatedAt: z.string().datetime(),
  userSub: z.string(),
  version: z.number().int().positive(),
});
export type Submission = z.infer<typeof submissionSchema>;

export const submissionDecisionInputSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().min(2).max(2000).optional(),
  version: z.number().int().positive(),
}).strict().superRefine((value, context) => {
  if (value.decision === "REJECT" && !value.reason) context.addIssue({ code: "custom", message: "A rejection reason is required", path: ["reason"] });
  if (value.decision === "APPROVE" && value.reason) context.addIssue({ code: "custom", message: "Approval does not accept a reason", path: ["reason"] });
});
export type SubmissionDecisionInput = z.infer<typeof submissionDecisionInputSchema>;

export const paySubmissionInputSchema = z.object({
  paymentRef: z.string().trim().max(200).nullable().optional(),
  version: z.number().int().positive(),
}).strict();
export type PaySubmissionInput = z.infer<typeof paySubmissionInputSchema>;

export const resubmitSubmissionInputSchema = z.object({ version: z.number().int().positive() }).strict();

export const notificationTypeSchema = z.enum(["WORK_ASSIGNED", "SUBMISSION_RECEIVED", "SUBMISSION_UPDATED"]);
export const notificationSchema = z.object({
  actorName: z.string(),
  createdAt: z.string().datetime(),
  entityId: z.string().uuid(),
  entityType: z.enum(["WORK", "SUBMISSION"]),
  id: z.string().uuid(),
  readAt: z.string().datetime().nullable(),
  subjectKind: z.enum(["WORK", "CLAIM", "REQUEST"]),
  type: notificationTypeSchema,
});
export type Notification = z.infer<typeof notificationSchema>;

export const auditEntrySchema = z.object({
  action: z.string(), activityType: z.enum(["WORK", "CLAIM", "REQUEST", "ACCOUNT", "FILE"]),
  actorName: z.string(), actorSub: z.string(), entityId: z.string(), entityType: z.string(),
  id: z.string().uuid(), occurredAt: z.string().datetime(), reason: z.string().nullable(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const auditFilterTypeSchema = z.enum(["WORK", "CLAIM", "REQUEST", "ACCOUNT", "FILE"]);
export type AuditFilterType = z.infer<typeof auditFilterTypeSchema>;

export const overviewFilterSchema = z.object({
  accountSub: z.string().trim().min(1).optional(),
  date: z.string().date().optional(),
}).strict();
export type OverviewFilter = z.infer<typeof overviewFilterSchema>;

export const overviewSchema = z.object({
  approvedClaimsAwaitingPayment: z.number().int().nonnegative(),
  date: z.string().date(),
  employees: z.array(z.object({
    accountSub: z.string(), claimCount: z.number().int().nonnegative(), completedCount: z.number().int().nonnegative(),
    currentWork: z.array(workItemSchema), displayName: z.string(), overdueCount: z.number().int().nonnegative(),
    pendingClaims: z.number().int().nonnegative(), pendingRequests: z.number().int().nonnegative(),
    requestCount: z.number().int().nonnegative(), totalCount: z.number().int().nonnegative(),
  })),
  pendingClaims: z.number().int().nonnegative(),
  pendingRequests: z.number().int().nonnegative(),
});
export type Overview = z.infer<typeof overviewSchema>;

export function coreListResponseSchema<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item), page: pageSchema });
}
