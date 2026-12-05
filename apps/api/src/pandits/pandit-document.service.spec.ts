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
  process.env.PANDIT_DOCUMENT_UPLOADS_ENABLED = "true";
  process.env.PANDIT_DOCUMENT_SCANNER_PROVIDER = "clamav";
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
  }
});
