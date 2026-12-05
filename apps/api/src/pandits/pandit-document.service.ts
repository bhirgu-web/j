import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException, Inject } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import { ClamAvScanner } from "./document-scanner";
import { PrivateObjectStorage } from "./document-storage";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["application/pdf","image/jpeg","image/png","image/webp"]);
const ALLOWED_DOCUMENTS = new Set(["identity","address","qualification","experience","other"]);
type UploadIntentInput = { documentType?: unknown; filename?: unknown; mimeType?: unknown; sizeBytes?: unknown };

function detectMime(bytes: Buffer): string | null {
  if (bytes.length >= 5 && bytes.subarray(0,5).toString("ascii") === "%PDF-") return "application/pdf";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))) return "image/png";
  if (bytes.length >= 12 && bytes.subarray(0,4).toString("ascii") === "RIFF" && bytes.subarray(8,12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}
function safeFilename(value: unknown): string {
  if (typeof value !== "string") throw new BadRequestException("A document filename is required.");
  const name = value.trim();
  if (!name || name.length > 160 || /[\\/\u0000-\u001f\u007f]/.test(name) || !/^[\p{L}\p{N} ._()-]+$/u.test(name)) {
    throw new BadRequestException("The document filename contains unsupported characters.");
  }
  return name;
}
async function readBounded(source: AsyncIterable<Uint8Array>, maxBytes = MAX_BYTES): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of source) {
    if (!(chunk instanceof Uint8Array)) throw new BadRequestException("Invalid upload stream.");
    total += chunk.byteLength;
    if (total > maxBytes) throw new BadRequestException("Upload exceeds the declared document size or the 10 MiB limit.");
    if (chunk.byteLength) chunks.push(Buffer.from(chunk));
  }
  if (!total) throw new BadRequestException("The uploaded document is empty.");
  return Buffer.concat(chunks,total);
}

@Injectable()
export class PanditDocumentService {
  constructor(
    private readonly db: DatabaseService,
    @Inject("PRIVATE_OBJECT_STORAGE") private readonly storage: PrivateObjectStorage,
    private readonly scanner: ClamAvScanner,
  ) {}

  private assertUploadsEnabled(): void {
    if (process.env.PANDIT_DOCUMENT_UPLOADS_ENABLED !== "true") {
      throw new ServiceUnavailableException("Pandit document uploads are not enabled.");
    }
    if (process.env.PANDIT_DOCUMENT_SCANNER_APPROVED !== "true" || process.env.PANDIT_DOCUMENT_SCANNER_PROVIDER !== "clamav" || !this.storage.isConfigured() || !this.scanner.isConfigured()) {
      throw new ServiceUnavailableException("Private storage and an explicitly configured malware scanner are required before uploads can be enabled.");
    }
  }

  async createUploadIntent(userId: string, input: UploadIntentInput) {
    this.assertUploadsEnabled();
    const documentType = typeof input.documentType === "string" ? input.documentType : "";
    const mimeType = typeof input.mimeType === "string" ? input.mimeType.toLowerCase() : "";
    const filename = safeFilename(input.filename);
    const sizeBytes = Number(input.sizeBytes);
    if (!ALLOWED_DOCUMENTS.has(documentType)) throw new BadRequestException("Unsupported document type.");
    if (!ALLOWED_TYPES.has(mimeType)) throw new BadRequestException("Only PDF, JPEG, PNG and WebP documents are accepted.");
    if (!Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > MAX_BYTES) throw new BadRequestException("Document size must be between 1 byte and 10 MiB.");
    const extension = filename.toLowerCase().split(".").pop();
    const expectedExtension: Record<string,string> = {"application/pdf":"pdf","image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
    if (extension !== expectedExtension[mimeType] && !(mimeType === "image/jpeg" && extension === "jpeg")) {
      throw new BadRequestException("Filename extension does not match the declared document type.");
    }

    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const profile = await client.query<{id:string}>("SELECT id FROM pandit_profiles WHERE user_id=$1 FOR UPDATE",[userId]);
      if (!profile.rowCount) throw new NotFoundException("Submit your Pandit application before uploading documents.");
      const rate = await client.query<{intent_count:number}>(
        "INSERT INTO pandit_document_upload_limits(pandit_profile_id,window_started_at,intent_count,updated_at) VALUES($1,now(),1,now()) ON CONFLICT(pandit_profile_id) DO UPDATE SET window_started_at=CASE WHEN pandit_document_upload_limits.window_started_at<=now()-interval '1 hour' THEN now() ELSE pandit_document_upload_limits.window_started_at END,intent_count=CASE WHEN pandit_document_upload_limits.window_started_at<=now()-interval '1 hour' THEN 1 ELSE pandit_document_upload_limits.intent_count+1 END,updated_at=now() RETURNING intent_count",
        [profile.rows[0].id],
      );
      if(rate.rows[0].intent_count>10)throw new BadRequestException("You can request at most ten document uploads per hour.");
      const pending = await client.query<{count:number}>(
        "SELECT count(*)::int AS count FROM pandit_verification_documents WHERE pandit_profile_id=$1 AND upload_status IN ('intent_created','uploaded') AND upload_intent_expires_at>now()",
        [profile.rows[0].id],
      );
      if (pending.rows[0].count >= 5) throw new BadRequestException("You have reached the limit of five pending document uploads.");
      const documentId = randomUUID();
      const storageKey = "pandit-documents/" + documentId;
      const expiresAt = new Date(Date.now()+15*60*1000);
      await client.query(
        "INSERT INTO pandit_verification_documents(id,pandit_profile_id,document_type,storage_key,original_filename,mime_type,size_bytes,upload_status,scan_status,upload_intent_expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,'intent_created','pending',$8)",
        [documentId,profile.rows[0].id,documentType,storageKey,filename,mimeType,sizeBytes,expiresAt],
      );
      await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'pandit.document_upload_intent_created','pandit_verification_document',$2,$3)",
        [userId,documentId,JSON.stringify({documentType,sizeBytes,mimeType})]);
      await client.query("COMMIT");
      return {documentId,expiresAt:expiresAt.toISOString(),maxBytes:MAX_BYTES,uploadPath:"/api/v1/pandit/documents/"+documentId+"/content",contentType:"application/octet-stream"};
    } catch(error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  /**
   * Recovery hook for a private scheduled worker. Claims expired intents and uploads
   * interrupted for 30+ minutes; deletes their private object before finalizing state.
   * Failed deletes remain cleanup_pending so a later worker run can retry safely.
   */
  async cleanupStaleUploads(batchSize = 50) {
    const limit = Math.max(1, Math.min(100, Math.trunc(batchSize)));
    const claimed = await this.db.query<{
      id:string; storage_key:string; previous_status:"intent_created"|"uploaded";
    }>(
      `WITH candidates AS (
         SELECT id FROM pandit_verification_documents
         WHERE (upload_status='cleanup_pending' AND (cleanup_attempted_at IS NULL OR cleanup_attempted_at<=now()-interval '5 minutes'))
            OR (upload_status='intent_created' AND upload_intent_expires_at<=now())
            OR (upload_status='uploaded' AND scan_started_at<=now()-interval '30 minutes')
         ORDER BY COALESCE(upload_intent_expires_at,scan_started_at),id
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE pandit_verification_documents d
       SET upload_status='cleanup_pending',cleanup_attempted_at=now()
       FROM candidates c
       WHERE d.id=c.id
       RETURNING d.id,d.storage_key,
         CASE WHEN d.scan_started_at IS NULL THEN 'intent_created' ELSE 'uploaded' END AS previous_status`,
      [limit],
    );
    let deleted=0,failed=0;
    for (const item of claimed.rows) {
      try {
        const object = await this.storage.headObject(item.storage_key);
        await this.storage.deleteObject(item.storage_key, object?.versionId ?? null);
        const terminalStatus=item.previous_status==="intent_created"?"expired":"rejected";
        const client = await this.db.getPool().connect();
        try {
          await client.query("BEGIN");
          const finalized = await client.query(
            "UPDATE pandit_verification_documents SET upload_status=$1,scan_status=CASE WHEN $1='rejected' THEN 'scan_failed' ELSE scan_status END,review_status=CASE WHEN $1='rejected' THEN 'rejected' ELSE review_status END,reviewed_at=CASE WHEN $1='rejected' THEN now() ELSE reviewed_at END,review_note=CASE WHEN $1='rejected' THEN 'Upload interrupted; quarantined object was removed during recovery.' ELSE review_note END,deleted_at=now(),scan_engine=CASE WHEN $1='rejected' THEN 'recovery-cleanup' ELSE scan_engine END,scan_result_reference=CASE WHEN $1='rejected' THEN 'interrupted_upload_object_deleted' ELSE scan_result_reference END WHERE id=$2 AND upload_status='cleanup_pending' RETURNING id",
            [terminalStatus,item.id],
          );
          if (finalized.rowCount) {
            await client.query(
              "INSERT INTO audit_logs(action,entity_type,entity_id,metadata) VALUES('pandit.document_cleanup_completed','pandit_verification_document',$1,$2)",
              [item.id,JSON.stringify({previousStatus:item.previous_status,terminalStatus})],
            );
          }
          await client.query("COMMIT");
          deleted++;
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      } catch {
        // Keep cleanup_pending: a later worker invocation retries object deletion.
        failed++;
      }
    }
    return {claimed:claimed.rowCount??0,deleted,failed};
  }

  async getAdminDocumentDownload(actorId:string,profileId:string,documentId:string) {
    const found=await this.db.query<{
      id:string;storage_key:string;original_filename:string;mime_type:string;size_bytes:string|number;
      sha256_checksum:string|null;object_version:string|null;upload_status:string;scan_status:string;
    }>(
      "SELECT id,storage_key,original_filename,mime_type,size_bytes,sha256_checksum,object_version,upload_status,scan_status FROM pandit_verification_documents WHERE id=$1 AND pandit_profile_id=$2",
      [documentId,profileId],
    );
    const document=found.rows[0];
    if(!document)throw new NotFoundException("Verification document not found.");
    if(document.upload_status!=="finalized"||document.scan_status!=="clean"||!document.sha256_checksum) {
      throw new BadRequestException("Only finalized documents with a clean malware scan can be downloaded for review.");
    }
    const expectedSize=Number(document.size_bytes);
    const metadata=await this.storage.headObject(document.storage_key);
    if(!metadata||metadata.sizeBytes!==expectedSize||metadata.sha256Checksum!==document.sha256_checksum||
      metadata.contentType!==document.mime_type||metadata.versionId!==document.object_version) {
      throw new ServiceUnavailableException("Stored document integrity could not be verified.");
    }
    let bytes:Buffer;
    try { bytes=await readBounded(await this.storage.openReadStream(document.storage_key,document.object_version),expectedSize); }
    catch { throw new ServiceUnavailableException("Stored document could not be read safely."); }
    const checksum=createHash("sha256").update(bytes).digest("hex");
    if(bytes.byteLength!==expectedSize||checksum!==document.sha256_checksum) {
      throw new ServiceUnavailableException("Downloaded document failed its integrity check.");
    }
    await this.db.query(
      "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'pandit.document_downloaded','pandit_verification_document',$2,$3)",
      [actorId,documentId,JSON.stringify({profileId,sha256:checksum,sizeBytes:expectedSize})],
    );
    return {bytes,mimeType:document.mime_type,filename:document.original_filename};
  }

  async uploadDocument(userId:string,documentId:string,source:AsyncIterable<Uint8Array>) {
    this.assertUploadsEnabled();
    const preflight = await this.db.query<{storage_key:string;size_bytes:string|number;mime_type:string;upload_status:string;upload_intent_expires_at:Date}>(
      "SELECT d.storage_key,d.size_bytes,d.mime_type,d.upload_status,d.upload_intent_expires_at FROM pandit_verification_documents d JOIN pandit_profiles p ON p.id=d.pandit_profile_id WHERE d.id=$1 AND p.user_id=$2",
      [documentId,userId],
    );
    const intent = preflight.rows[0];
    if(!intent)throw new NotFoundException("Upload intent not found.");
    if(intent.upload_status!=="intent_created"||new Date(intent.upload_intent_expires_at).getTime()<=Date.now())throw new BadRequestException("Upload intent is expired or already used.");
    const expectedSize = Number(intent.size_bytes);
    const expectedMime = intent.mime_type;
    const storageKey = intent.storage_key;
    const bytes = await readBounded(source,Math.min(MAX_BYTES,expectedSize));
    const checksum = createHash("sha256").update(bytes).digest("hex");
    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const found = await client.query<{
        id:string;storage_key:string;size_bytes:string|number;mime_type:string;upload_status:string;upload_intent_expires_at:Date;
      }>(
        "SELECT d.id,d.storage_key,d.size_bytes,d.mime_type,d.upload_status,d.upload_intent_expires_at FROM pandit_verification_documents d JOIN pandit_profiles p ON p.id=d.pandit_profile_id WHERE d.id=$1 AND p.user_id=$2 FOR UPDATE OF d",
        [documentId,userId],
      );
      const row=found.rows[0];
      if(!row)throw new NotFoundException("Upload intent not found.");
      if(row.upload_status!=="intent_created"||new Date(row.upload_intent_expires_at).getTime()<=Date.now())throw new BadRequestException("Upload intent is expired or already used.");
      if(Number(row.size_bytes)!==expectedSize||row.mime_type!==expectedMime||row.storage_key!==storageKey)throw new BadRequestException("Upload intent metadata changed; request a new upload intent.");
      if(bytes.byteLength!==expectedSize)throw new BadRequestException("Uploaded size does not match the declared size.");
      if(detectMime(bytes)!==expectedMime)throw new BadRequestException("The actual file signature does not match the declared file type.");
      await client.query("UPDATE pandit_verification_documents SET upload_status='uploaded',scan_status='scanning',scan_started_at=now() WHERE id=$1",[documentId]);
      await client.query("COMMIT");
    } catch(error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }

    let objectVersion: string | null = null;
    try {
      await this.storage.putObject(storageKey,bytes,expectedMime,checksum);
      const metadata=await this.storage.headObject(storageKey);
      if(!metadata||metadata.sizeBytes!==expectedSize||metadata.sha256Checksum!==checksum||metadata.contentType!==expectedMime) {
        await this.storage.deleteObject(storageKey,metadata?.versionId??null);
        throw new Error("r2_object_integrity_check_failed");
      }
      objectVersion=metadata.versionId;
    } catch(error) {
      const recoveryClient=await this.db.getPool().connect();
      try {
        await recoveryClient.query("BEGIN");
        const marked=await recoveryClient.query(
          "UPDATE pandit_verification_documents SET upload_status='cleanup_pending',scan_status='scan_failed',scan_engine='cloudflare-r2',scan_result_reference='storage_write_or_integrity_failure',cleanup_attempted_at=NULL WHERE id=$1 AND upload_status='uploaded' RETURNING id",
          [documentId],
        );
        if(marked.rowCount) {
          await recoveryClient.query(
            "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'pandit.document_storage_failed','pandit_verification_document',$2,$3)",
            [userId,documentId,JSON.stringify({reason:"storage_write_or_integrity_failure"})],
          );
        }
        await recoveryClient.query("COMMIT");
      } catch(recoveryError) {
        await recoveryClient.query("ROLLBACK");
        throw recoveryError;
      } finally {
        recoveryClient.release();
      }
      throw new ServiceUnavailableException("Private document storage could not safely accept this upload.");
    }

    let verdict: Awaited<ReturnType<ClamAvScanner["scan"]>>;
    try {
      const stream=await this.storage.openReadStream(storageKey,objectVersion);
      verdict=await this.scanner.scan(stream);
    } catch {
      verdict={status:"scan_failed",engine:"clamav",reason:"scanner_or_storage_read_failed"};
    }
    const finalizeClient=await this.db.getPool().connect();
    try {
      await finalizeClient.query("BEGIN");
      const finalized=await finalizeClient.query(
        "UPDATE pandit_verification_documents SET upload_status='finalized',storage_provider='cloudflare-r2',object_version=$1,sha256_checksum=$2,scan_status=$3,scanned_at=now(),scan_engine=$4,scan_result_reference=$5,finalized_at=now() WHERE id=$6 AND upload_status='uploaded' RETURNING id",
        [objectVersion,checksum,verdict.status,verdict.engine,verdict.status==="clean"?"clean":verdict.status==="infected"?verdict.signature:verdict.reason,documentId],
      );
      if(!finalized.rowCount) throw new ServiceUnavailableException("The upload was claimed for recovery before finalization; retry with a new upload intent.");
      await finalizeClient.query(
        "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'pandit.document_upload_scanned','pandit_verification_document',$2,$3)",
        [userId,documentId,JSON.stringify({scanStatus:verdict.status,engine:verdict.engine,sha256:checksum,objectVersion,sizeBytes:expectedSize})],
      );
      await finalizeClient.query("COMMIT");
    } catch(error) {
      await finalizeClient.query("ROLLBACK");
      throw error;
    } finally {
      finalizeClient.release();
    }
    return {documentId,uploadStatus:"finalized",scanStatus:verdict.status};
  }
}
