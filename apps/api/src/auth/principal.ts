import type { Principal, Role } from "@pacd/contracts";
import type { Pool } from "pg";

interface PrincipalRow {
  account_sub: string;
  display_name: string;
  email: string | null;
  employee_code: string;
  role: Role;
  username: string;
  version: number;
}

export async function loadActivePrincipal(pool: Pool, accountSub: string): Promise<Principal | null> {
  const result = await pool.query<PrincipalRow>(
    `SELECT account_sub,display_name,email,employee_code,role,username,version
       FROM accounts WHERE account_sub=$1 AND active=true`,
    [accountSub],
  );
  const first = result.rows[0];
  if (!first) return null;

  return {
    displayName: first.display_name,
    email: first.email,
    employeeCode: first.employee_code,
    id: first.account_sub,
    policyVersion: 1,
    role: first.role,
    username: first.username,
    version: first.version,
  };
}
