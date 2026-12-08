import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import { readRuntimeConfig } from "../config.ts";
import { createDatabasePool } from "./pool.ts";

async function insertSeed(client: PoolClient): Promise<void> {
  await client.query(`INSERT INTO accounts (account_sub,employee_code,username,display_name,email,role)
    VALUES ('local-admin','LOCAL-001','admin','Local Admin','admin@pacd','ADMIN')
    ON CONFLICT (account_sub) DO UPDATE SET display_name=EXCLUDED.display_name,email=EXCLUDED.email,
      role='ADMIN',active=true,updated_at=now(),version=accounts.version+1`);
  await client.query(`INSERT INTO audit_log (audit_id,actor_sub,action,entity_type,entity_id,new_state,request_id)
    VALUES ($1,'local-admin','account.seeded','ACCOUNT','local-admin',$2,$3)`,
  [randomUUID(), JSON.stringify({ role: "ADMIN", username: "admin" }), `seed-${randomUUID()}`]);
}

const config = readRuntimeConfig();
if (!config.localAuthEnabled || config.nodeEnvironment === "production") throw new Error("Local seed requires local authentication outside production");
const pool = createDatabasePool(config.database);
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await insertSeed(client);
  await client.query("COMMIT");
  console.log(JSON.stringify({ event: "local_seed_complete", accounts: 1 }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
