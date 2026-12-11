import { strict as assert } from "node:assert";
import { createServer } from "node:net";
import { test } from "node:test";
import { ClamAvScanner } from "./document-scanner";

async function* chunks(...items: Buffer[]): AsyncGenerator<Uint8Array> {
  for (const item of items) yield item;
}

async function withClamServer(response: string, run: (port: number) => Promise<void>) {
  const server = createServer((socket) => {
    let data = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      data = Buffer.concat([data, chunk]);
      if (data.length >= 9 && data.subarray(-4).equals(Buffer.alloc(4))) {
        socket.end(`stream: ${response}\0`);
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try {
    await run(address.port);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test("ClamAV adapter reports a clean result only for an explicit OK verdict", async () => {
  await withClamServer("OK", async (port) => {
    const scanner = new ClamAvScanner({ host: "127.0.0.1", port });
    const result = await scanner.scan(chunks(Buffer.from("safe test fixture")));
    assert.deepEqual(result, { status: "clean", engine: "clamav", signature: "OK" });
  });
});

test("ClamAV adapter reports infected signature from daemon", async () => {
  await withClamServer("Eicar-Test-Signature FOUND", async (port) => {
    const scanner = new ClamAvScanner({ host: "127.0.0.1", port });
    const result = await scanner.scan(chunks(Buffer.from("test fixture")));
    assert.deepEqual(result, { status: "infected", engine: "clamav", signature: "Eicar-Test-Signature" });
  });
});

test("ClamAV adapter fails closed when not configured", async () => {
  const result = await new ClamAvScanner({ host: undefined }).scan(chunks(Buffer.from("fixture")));
  assert.equal(result.status, "scan_failed");
});

test("ClamAV adapter fails closed when input exceeds configured size", async () => {
  await withClamServer("OK", async (port) => {
    const scanner = new ClamAvScanner({ host: "127.0.0.1", port, maxBytes: 4 });
    const result = await scanner.scan(chunks(Buffer.from("too large")));
    assert.equal(result.status, "scan_failed");
    if (result.status === "scan_failed") assert.equal(result.reason, "file_too_large");
  });
});

test("ClamAV adapter fails closed on an unknown daemon response", async () => {
  await withClamServer("UNKNOWN", async (port) => {
    const scanner = new ClamAvScanner({ host: "127.0.0.1", port });
    const result = await scanner.scan(chunks(Buffer.from("fixture")));
    assert.equal(result.status, "scan_failed");
  });
});
