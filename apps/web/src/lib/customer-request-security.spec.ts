import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { isSameOriginMutation } from "./customer-request-security";

const target = "https://karma.example.test/api/customer/profile";

function request(headers: Record<string, string> = {}) {
  return new NextRequest(target, { method: "POST", headers });
}

test("allows an exact same-origin mutation", () => {
  assert.equal(
    isSameOriginMutation(request({ origin: "https://karma.example.test", "sec-fetch-site": "same-origin" })),
    true,
  );
});

test("allows a matching Origin when Fetch Metadata is absent", () => {
  assert.equal(isSameOriginMutation(request({ origin: "https://karma.example.test" })), true);
});

test("rejects a missing Origin", () => {
  assert.equal(isSameOriginMutation(request()), false);
});

test("rejects a null Origin", () => {
  assert.equal(isSameOriginMutation(request({ origin: "null" })), false);
});

test("rejects a different Origin", () => {
  assert.equal(isSameOriginMutation(request({ origin: "https://attacker.example" })), false);
});

test("rejects a malformed Origin", () => {
  assert.equal(isSameOriginMutation(request({ origin: "not-an-origin" })), false);
});

test("rejects cross-site Fetch Metadata even with a matching Origin", () => {
  assert.equal(
    isSameOriginMutation(request({ origin: "https://karma.example.test", "sec-fetch-site": "cross-site" })),
    false,
  );
});
