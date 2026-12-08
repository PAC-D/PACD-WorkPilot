import { randomUUID } from "node:crypto";

import { readRuntimeConfig } from "../config.ts";
import { createDatabasePool } from "./pool.ts";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for the one-time bootstrap`);
  return value;
}

const config = readRuntimeConfig();
if (config.nodeEnvironment !== "production" || config.localAuthEnabled) throw new Error("Admin bootstrap runs only in hosted production mode");
const subject = required("BOOTSTRAP_ADMIN_SUB");
const username = required("BOOTSTRAP_ADMIN_USERNAME");
const employeeCode = required("BOOTSTRAP_ADMIN_EMPLOYEE_CODE");
const displayName = required("BOOTSTRAP_ADMIN_DISPLAY_NAME");
const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim() || null;
const pool = createDatabasePool(config.database);
const client = await pool.connect();
try {
  await client.query("BEGIN");
  const existing = await client.query<{ count: string }>("SELECT count(*)::text count FROM accounts WHERE role='ADMIN'");
  if (Number(existing.rows[0]?.count ?? 0) !== 0) throw new Error("An Admin already exists; bootstrap is one-time only");
  await client.query(`INSERT INTO accounts (account_sub,employee_code,username,display_name,email,role)
    VALUES ($1,$2,$3,$4,$5,'ADMIN')`, [subject, employeeCode, username, displayName, email]);
  await client.query(`INSERT INTO audit_log (audit_id,actor_sub,action,entity_type,entity_id,new_state,reason,request_id)
    VALUES ($1,$2,'account.bootstrap','ACCOUNT',$2,$3,'Initial hosted Admin bootstrap',$4)`,
  [randomUUID(), subject, JSON.stringify({ role: "ADMIN", username }), `bootstrap-${randomUUID()}`]);
  await client.query("COMMIT");
  console.log(JSON.stringify({ event: "admin_bootstrap_complete", username }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
