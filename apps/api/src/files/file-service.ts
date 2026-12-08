import { createHash, randomUUID } from "node:crypto";

import type { DownloadAuthorization, FileRecord, Principal, UploadAuthorization, UploadIntent } from "@pacd/contracts";
import type { Pool, PoolClient } from "pg";

import { DomainError } from "../modules/dashboard-service.ts";
import type { ObjectStorage, StoredObjectMetadata } from "./s3-storage.ts";

interface FileRow {
  file_id: string; file_name: string; finalized_at: Date | null; mime_type: FileRecord["mimeType"];
  owner_sub: string; size_bytes: number; storage_key: string; submission_id: string;
}

function record(row: FileRow): FileRecord {
  return { fileName: row.file_name, finalizedAt: row.finalized_at?.toISOString() ?? null, id: row.file_id,
    mimeType: row.mime_type, sizeBytes: row.size_bytes };
}

export function matchesAuthorizedMetadata(expected: { mimeType: string; sizeBytes: number }, actual: { contentLength: number; contentType: string }): boolean {
  return actual.contentLength === expected.sizeBytes && actual.contentType === expected.mimeType;
}

export function matchesFileExtension(fileName: string, mimeType: string): boolean {
  const extension = fileName.toLowerCase().split(".").at(-1);
  const expected = mimeType === "application/pdf" ? ["pdf"] : mimeType === "image/png" ? ["png"]
    : mimeType === "image/jpeg" ? ["jpg", "jpeg"] : mimeType === "image/webp" ? ["webp"] : [];
  return extension !== undefined && expected.includes(extension);
}

export class FileService {
  private readonly pool: Pool;
  private readonly storage: ObjectStorage;
  constructor(pool: Pool, storage: ObjectStorage) { this.pool = pool; this.storage = storage; }

  async authorizeUpload(actor: Principal, input: UploadIntent, idempotencyKey: string, requestId: string): Promise<UploadAuthorization> {
    if (!matchesFileExtension(input.fileName, input.mimeType)) throw new DomainError("CONFLICT", "File extension and type must match");
    if (!idempotencyKey) throw new DomainError("CONFLICT", "Idempotency-Key is required");
    const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const existing = await this.pool.query<{ request_hash: string; response_body: UploadAuthorization }>(
      "SELECT request_hash,response_body FROM idempotency_records WHERE actor_sub=$1 AND route=$2 AND idempotency_key=$3 AND expires_at>now()",
      [actor.id, "/files/presign-upload", idempotencyKey],
    );
    if (existing.rows[0]) {
      if (existing.rows[0].request_hash !== requestHash) throw new DomainError("CONFLICT", "Idempotency key was reused with a different request");
      return existing.rows[0].response_body;
    }
    const target = await this.pool.query("SELECT 1 FROM submissions WHERE submission_id=$1 AND user_sub=$2 AND status='PENDING'", [input.submissionId, actor.id]);
    if (!target.rowCount) throw new DomainError("NOT_FOUND", "Editable submission not found");
    const count = await this.pool.query<{ count: string }>("SELECT count(*)::text count FROM files WHERE submission_id=$1", [input.submissionId]);
    if (Number(count.rows[0]?.count ?? 0) >= 3) throw new DomainError("CONFLICT", "A submission can have at most three files");
    const id = randomUUID();
    const storageKey = `submissions/${actor.id}/${id}`;
    const grant = await this.storage.authorizeUpload(storageKey, input.mimeType, input.sizeBytes);
    const data: UploadAuthorization = {
      expiresAt: grant.expiresAt,
      file: { fileName: input.fileName, finalizedAt: null, id, mimeType: input.mimeType, sizeBytes: input.sizeBytes },
      headers: { ...grant.headers }, method: "PUT", url: grant.url,
    };
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`INSERT INTO files (file_id,submission_id,owner_sub,file_name,mime_type,size_bytes,storage_key)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, input.submissionId, actor.id, input.fileName, input.mimeType, input.sizeBytes, storageKey]);
      await this.audit(client, actor, "file.upload_authorized", id, data.file, requestId);
      await client.query(`INSERT INTO idempotency_records
        (actor_sub,route,idempotency_key,request_hash,response_status,response_body,expires_at)
        VALUES ($1,$2,$3,$4,201,$5,$6)`, [actor.id, "/files/presign-upload", idempotencyKey, requestHash, JSON.stringify(data), data.expiresAt]);
      await client.query("COMMIT");
      return data;
    } catch (error) {
      await client.query("ROLLBACK");
      await this.storage.delete(storageKey).catch(() => undefined);
      throw error;
    } finally { client.release(); }
  }

  async finalize(actor: Principal, id: string, idempotencyKey: string, requestId: string): Promise<FileRecord> {
    if (!idempotencyKey) throw new DomainError("CONFLICT", "Idempotency-Key is required");
    const row = await this.ownedFile(actor, id);
    if (row.finalized_at) return record(row);
    let metadata: StoredObjectMetadata;
    try { metadata = await this.storage.metadata(row.storage_key); }
    catch { throw new DomainError("CONFLICT", "The authorized upload has not completed"); }
    if (!matchesAuthorizedMetadata({ mimeType: row.mime_type, sizeBytes: row.size_bytes }, metadata)) {
      await this.storage.delete(row.storage_key).catch(() => undefined);
      throw new DomainError("CONFLICT", "Uploaded file metadata does not match the authorized upload");
    }
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const updated = await client.query<FileRow>(`UPDATE files f SET finalized_at=now()
        FROM submissions s WHERE f.file_id=$1 AND f.owner_sub=$2 AND f.finalized_at IS NULL
          AND s.submission_id=f.submission_id AND s.user_sub=$2 AND s.status='PENDING' RETURNING f.*`, [id, actor.id]);
      if (!updated.rows[0]) throw new DomainError("CONFLICT", "Submission is no longer editable");
      await client.query("UPDATE submissions SET version=version+1,updated_at=now() WHERE submission_id=$1", [row.submission_id]);
      const data = record(updated.rows[0]);
      await this.audit(client, actor, "file.finalized", id, data, requestId);
      await client.query("COMMIT");
      return data;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  async authorizeDownload(actor: Principal, id: string): Promise<DownloadAuthorization> {
    const result = await this.pool.query<FileRow>(`SELECT f.* FROM files f JOIN submissions s ON s.submission_id=f.submission_id
      WHERE f.file_id=$1 AND f.finalized_at IS NOT NULL AND (f.owner_sub=$2 OR $3::boolean)`, [id, actor.id, actor.role === "ADMIN"]);
    const row = result.rows[0];
    if (!row) throw new DomainError("NOT_FOUND", "File not found");
    return this.storage.authorizeDownload(row.storage_key);
  }

  private async ownedFile(actor: Principal, id: string): Promise<FileRow> {
    const result = await this.pool.query<FileRow>(`SELECT f.* FROM files f JOIN submissions s ON s.submission_id=f.submission_id
      WHERE f.file_id=$1 AND f.owner_sub=$2 AND (f.finalized_at IS NOT NULL OR s.status='PENDING')`, [id, actor.id]);
    if (!result.rows[0]) throw new DomainError("NOT_FOUND", "File not found");
    return result.rows[0];
  }

  private async audit(client: PoolClient, actor: Principal, action: string, id: string, state: unknown, requestId: string): Promise<void> {
    await client.query(`INSERT INTO audit_log (audit_id,actor_sub,action,entity_type,entity_id,new_state,request_id)
      VALUES ($1,$2,$3,'FILE',$4,$5,$6)`, [randomUUID(), actor.id, action, id, JSON.stringify(state), requestId]);
  }
}
