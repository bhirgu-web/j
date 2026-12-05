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
    const service = new PanditDocumentService(db, storage, scanner);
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
