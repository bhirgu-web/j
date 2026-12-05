import { strict as assert } from "node:assert";
import { test } from "node:test";
import { PanditDocumentService } from "./pandit-document.service";

const db = {} as ConstructorParameters<typeof PanditDocumentService>[0];
const storage = { isConfigured: () => true } as ConstructorParameters<typeof PanditDocumentService>[1];
const scanner = { isConfigured: () => true } as ConstructorParameters<typeof PanditDocumentService>[2];

test("Pandit document upload intents are disabled unless explicitly enabled", async () => {
  const previous = process.env.PANDIT_DOCUMENT_UPLOADS_ENABLED;
  delete process.env.PANDIT_DOCUMENT_UPLOADS_ENABLED;
  try {
    const service = new PanditDocumentService(db, storage, scanner);
    await assert.rejects(() => service.createUploadIntent("pandit-user", {
      documentType: "identity", filename: "identity.pdf", mimeType: "application/pdf", sizeBytes: 100,
    }), /Pandit document uploads are not enabled/);
  } finally {
    if (previous === undefined) delete process.env.PANDIT_DOCUMENT_UPLOADS_ENABLED;
    else process.env.PANDIT_DOCUMENT_UPLOADS_ENABLED = previous;
  }
});

test("Pandit raw document upload rejects oversized streams before database or storage access", async () => {
  const previous = process.env.PANDIT_DOCUMENT_UPLOADS_ENABLED;
  const previousScanner = process.env.PANDIT_DOCUMENT_SCANNER_PROVIDER;
  const previousScannerApproval = process.env.PANDIT_DOCUMENT_SCANNER_APPROVED;
  process.env.PANDIT_DOCUMENT_UPLOADS_ENABLED = "true";
  process.env.PANDIT_DOCUMENT_SCANNER_PROVIDER = "clamav";
  process.env.PANDIT_DOCUMENT_SCANNER_APPROVED = "true";
  try {
    const testDb = {
      query: async () => ({ rowCount: 1, rows: [{ storage_key: "pandit-documents/123e4567-e89b-12d3-a456-426614174000", size_bytes: 5, mime_type: "application/pdf", upload_status: "intent_created", upload_intent_expires_at: new Date(Date.now()+60_000) }] }),
      getPool: () => { throw new Error("Oversized stream must be rejected before opening a transaction."); },
    } as unknown as ConstructorParameters<typeof PanditDocumentService>[0];
    const service = new PanditDocumentService(testDb, storage, scanner);
    async function* oversized() {
      yield Buffer.alloc(10 * 1024 * 1024);
      yield Buffer.from([1]);
    }
    await assert.rejects(() => service.uploadDocument("pandit-user", "document-id", oversized()), /10 MiB limit/);
  } finally {
    if (previous === undefined) delete process.env.PANDIT_DOCUMENT_UPLOADS_ENABLED;
    else process.env.PANDIT_DOCUMENT_UPLOADS_ENABLED = previous;
    if (previousScanner === undefined) delete process.env.PANDIT_DOCUMENT_SCANNER_PROVIDER;
    else process.env.PANDIT_DOCUMENT_SCANNER_PROVIDER = previousScanner;
    if (previousScannerApproval === undefined) delete process.env.PANDIT_DOCUMENT_SCANNER_APPROVED;
    else process.env.PANDIT_DOCUMENT_SCANNER_APPROVED = previousScannerApproval;
  }
});

test("Admin download verifies clean scan, immutable object metadata and bytes", async () => {
  const { createHash } = await import("node:crypto");
  const bytes = Buffer.from("%PDF-1.7\\nprivate fixture");
  const checksum = createHash("sha256").update(bytes).digest("hex");
  const calls: string[] = [];
  const testDb = {
    query: async (sql: string) => {
      calls.push(sql);
      if (sql.startsWith("SELECT id,storage_key")) return { rowCount: 1, rows: [{
        id: "doc-1", storage_key: "pandit-documents/123e4567-e89b-12d3-a456-426614174000",
        original_filename: "identity.pdf", mime_type: "application/pdf", size_bytes: bytes.length,
        sha256_checksum: checksum, object_version: null, upload_status: "finalized", scan_status: "clean",
      }] };
      return { rowCount: 1, rows: [] };
    },
  };
  const testStorage = {
    isConfigured: () => true,
    putObject: async () => undefined,
    headObject: async () => ({ key: "pandit-documents/123e4567-e89b-12d3-a456-426614174000", sizeBytes: bytes.length, etag: null, versionId: null, contentType: "application/pdf", sha256Checksum: checksum }),
    openReadStream: async function* () { yield bytes; },
    deleteObject: async () => undefined,
  };
  const service = new PanditDocumentService(testDb as never, testStorage as never, scanner);
  const file = await service.getAdminDocumentDownload("admin-1", "profile-1", "doc-1");
  assert.equal(file.filename, "identity.pdf");
  assert.equal(file.mimeType, "application/pdf");
  assert.deepEqual(file.bytes, bytes);
  assert.ok(calls.some((sql) => sql.includes("pandit.document_downloaded")));
});

test("Admin download refuses infected or scan_failed documents", async () => {
  const testDb = { query: async () => ({ rowCount: 1, rows: [{
    id: "doc-infected", storage_key: "pandit-documents/123e4567-e89b-12d3-a456-426614174000",
    original_filename: "identity.pdf", mime_type: "application/pdf", size_bytes: 10,
    sha256_checksum: "a".repeat(64), object_version: null, upload_status: "finalized", scan_status: "infected",
  }] }) };
  let storageTouched = false;
  const testStorage = { isConfigured: () => true, headObject: async () => { storageTouched = true; return null; } };
  const service = new PanditDocumentService(testDb as never, testStorage as never, scanner);
  await assert.rejects(() => service.getAdminDocumentDownload("admin-1", "profile-1", "doc-infected"), /clean malware scan/);
  assert.equal(storageTouched, false);
});

test("cleanup worker expires stale intents and rejects interrupted uploads after deleting private objects", async () => {
  const deleted: string[] = [];
  const sqlCalls: string[] = [];
  const rows = [
    { id: "intent-1", storage_key: "pandit-documents/123e4567-e89b-12d3-a456-426614174000", previous_status: "intent_created" as const },
    { id: "upload-1", storage_key: "pandit-documents/123e4567-e89b-12d3-a456-426614174001", previous_status: "uploaded" as const },
  ];
  const testDb = {
    query: async (sql: string) => {
      sqlCalls.push(sql);
      if (sql.includes("WITH candidates AS")) return { rowCount: rows.length, rows };
      return { rowCount: 1, rows: [] };
    },
    getPool: () => ({
      connect: async () => ({
        query: async (sql: string) => { sqlCalls.push(sql); return { rowCount: 1, rows: [{ id: "doc" }] }; },
        release: () => undefined,
      }),
    }),
  };
  const testStorage = {
    isConfigured: () => true,
    headObject: async () => null,
    deleteObject: async (key: string) => { deleted.push(key); },
  };
  const service = new PanditDocumentService(testDb as never, testStorage as never, scanner);
  const result = await service.cleanupStaleUploads(500);
  assert.deepEqual(result, { claimed: 2, deleted: 2, failed: 0 });
  assert.equal(deleted.length, 2);
  assert.ok(sqlCalls.some((sql) => sql.includes("upload_status='cleanup_pending'")));
  assert.ok(sqlCalls.some((sql) => sql.includes("cleanup_attempted_at<=now()-interval '5 minutes'")));
  assert.ok(sqlCalls.some((sql) => sql.includes("'pandit.document_cleanup_completed'")));
});

test("cleanup worker leaves failed object deletions pending for retry", async () => {
  const testDb = { query: async (sql: string) => {
    if (sql.includes("WITH candidates AS")) return { rowCount: 1, rows: [{
      id: "upload-retry", storage_key: "pandit-documents/123e4567-e89b-12d3-a456-426614174002", previous_status: "uploaded",
    }] };
    return { rowCount: 1, rows: [] };
  }};
  const testStorage = { isConfigured: () => true, headObject: async () => null, deleteObject: async () => { throw new Error("storage unavailable"); } };
  const service = new PanditDocumentService(testDb as never, testStorage as never, scanner);
  const result = await service.cleanupStaleUploads();
  assert.deepEqual(result, { claimed: 1, deleted: 0, failed: 1 });
});
