import { z } from "zod";

export const roleSchema = z.enum(["USER", "ADMIN"]);
export type Role = z.infer<typeof roleSchema>;

export const principalSchema = z.object({
  email: z.string().nullable(),
  id: z.string().min(1),
  displayName: z.string().min(1),
  employeeCode: z.string().min(1),
  role: roleSchema,
  policyVersion: z.number().int().positive(),
  username: z.string().min(1),
  version: z.number().int().positive(),
}).strict();
export type Principal = z.infer<typeof principalSchema>;

