import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST } from "./route";

const ctx = { params: Promise.resolve({ path: ["auth", "login"] }) };

test("Super Admin proxy rejects mutation without Origin before authentication or upstream fetch", async () => {
  const response = await POST(new NextRequest("https://superadmin.example.test/api/admin/auth/login", { method: "POST" }), ctx);
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("Super Admin proxy rejects sibling-subdomain Origin", async () => {
  const response = await POST(new NextRequest("https://superadmin.example.test/api/admin/auth/login", {
    method: "POST",
    headers: { origin: "https://supersuperadmin.example.test", "sec-fetch-site": "same-site" },
  }), ctx);
  assert.equal(response.status, 403);
});

test("Super Admin proxy accepts exact same-origin login request and reaches auth guard", async () => {
  const response = await POST(new NextRequest("https://superadmin.example.test/api/admin/auth/login", {
    method: "POST",
    headers: { origin: "https://admin.example.test", "sec-fetch-site": "same-origin", "content-type": "application/json" },
    body: "{}",
  }), ctx);
  assert.notEqual(response.status, 403);
});
