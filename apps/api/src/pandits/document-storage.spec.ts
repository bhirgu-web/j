import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { CloudflareR2StorageAdapter } from "./document-storage";

const fixture = Buffer.from("%PDF-1.7\nfixture");
const checksum = createHash("sha256").update(fixture).digest("hex");
const options = {
  accountId: "test-account",
  accessKeyId: "test-access",
  secretAccessKey: "test-secret",
  bucketName: "kfj-private",
  now: () => new Date("2026-12-05T12:00:00.000Z"),
};

test("R2 adapter refuses to operate without private credentials", async () => {
  const adapter = new CloudflareR2StorageAdapter({ accountId: undefined, accessKeyId: undefined, secretAccessKey: undefined, bucketName: undefined, endpoint: undefined });
  await assert.rejects(() => adapter.headObject("pandit-documents/123e4567-e89b-12d3-a456-426614174000"), /r2_storage_not_configured/);
});

test("R2 adapter accepts only server-shaped opaque Pandit document keys", async () => {
  let called = false;
  const adapter = new CloudflareR2StorageAdapter({ ...options, fetcher: async () => { called = true; return new Response(null, { status: 200 }); } });
  await assert.rejects(() => adapter.headObject("../public/file.pdf"), /invalid_storage_key/);
  assert.equal(called, false);
});

test("R2 adapter rejects checksum mismatch before any network request", async () => {
  let called = false;
  const adapter = new CloudflareR2StorageAdapter({ ...options, fetcher: async () => { called = true; return new Response(null, { status: 200 }); } });
  await assert.rejects(() => adapter.putObject("pandit-documents/123e4567-e89b-12d3-a456-426614174000", fixture, "application/pdf", "0".repeat(64)), /upload_checksum_mismatch/);
  assert.equal(called, false);
});

test("R2 adapter signs private PUT with checksum and declared length", async () => {
  let request: RequestInfo | URL | undefined;
  let init: RequestInit | undefined;
  const adapter = new CloudflareR2StorageAdapter({ ...options, fetcher: async (input, requestInit) => {
    request = input; init = requestInit; return new Response(null, { status: 200 });
  }});
  await adapter.putObject("pandit-documents/123e4567-e89b-12d3-a456-426614174000", fixture, "application/pdf", checksum);
  assert.equal(new URL(request instanceof Request ? request.url : request!).pathname, "/kfj-private/pandit-documents/123e4567-e89b-12d3-a456-426614174000");
  const headers = new Headers(init?.headers);
  assert.equal(headers.get("content-length"), String(fixture.byteLength));
  assert.equal(headers.get("x-amz-meta-sha256"), checksum);
  assert.match(headers.get("authorization") ?? "", /^AWS4-HMAC-SHA256 Credential=test-access\//);
});

test("R2 HEAD returns server-observed size and checksum metadata", async () => {
  const adapter = new CloudflareR2StorageAdapter({ ...options, fetcher: async () => new Response(null, { status: 200, headers: {
    "content-length": String(fixture.byteLength), "content-type": "application/pdf", etag: '"abc123"', "x-amz-meta-sha256": checksum,
  }})});
  const result = await adapter.headObject("pandit-documents/123e4567-e89b-12d3-a456-426614174000");
  assert.deepEqual(result, { key: "pandit-documents/123e4567-e89b-12d3-a456-426614174000", sizeBytes: fixture.byteLength, etag: "abc123", versionId: null, contentType: "application/pdf", sha256Checksum: checksum });
});

test("R2 adapter signs GET against the exact immutable object version", async () => {
  let requestUrl: URL | undefined;
  let authorization = "";
  const adapter = new CloudflareR2StorageAdapter({ ...options, fetcher: async (input, init) => {
    requestUrl = new URL(input instanceof Request ? input.url : String(input));
    authorization = new Headers(init?.headers).get("authorization") ?? "";
    return new Response(new ReadableStream({ start(controller) { controller.close(); } }), { status: 200 });
  }});
  await adapter.openReadStream("pandit-documents/123e4567-e89b-12d3-a456-426614174000", "version/with space");
  assert.equal(requestUrl?.searchParams.get("versionId"), "version/with space");
  assert.match(authorization, /SignedHeaders=host;x-amz-content-sha256;x-amz-date/);
});

test("R2 adapter signs DELETE for the exact immutable object version", async () => {
  let requestUrl: URL | undefined;
  const adapter = new CloudflareR2StorageAdapter({ ...options, fetcher: async (input) => {
    requestUrl = new URL(input instanceof Request ? input.url : String(input));
    return new Response(null, { status: 204 });
  }});
  await adapter.deleteObject("pandit-documents/123e4567-e89b-12d3-a456-426614174000", "version/with space");
  assert.equal(requestUrl?.searchParams.get("versionId"), "version/with space");
});

test("R2 adapter refuses an endpoint outside the configured Cloudflare account", async () => {
  const adapter = new CloudflareR2StorageAdapter({ ...options, endpoint: "https://attacker.example/storage" });
  assert.equal(adapter.isConfigured(), false);
  await assert.rejects(() => adapter.headObject("pandit-documents/123e4567-e89b-12d3-a456-426614174000"), /r2_storage_not_configured/);
});
