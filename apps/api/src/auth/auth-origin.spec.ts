import assert from "node:assert/strict";
import test from "node:test";
import { isTrustedAuthOrigin } from "./auth-origin";

test("rejects missing, empty, and opaque null origins", () => {
  assert.equal(isTrustedAuthOrigin(undefined, ["https://app.example"], "production"), false);
  assert.equal(isTrustedAuthOrigin("", ["https://app.example"], "production"), false);
  assert.equal(isTrustedAuthOrigin("null", ["https://app.example"], "production"), false);
});

test("production accepts only exact configured origins", () => {
  assert.equal(isTrustedAuthOrigin("https://app.example", ["https://app.example"], "production"), true);
  assert.equal(isTrustedAuthOrigin("https://evil.app.example", ["https://app.example"], "production"), false);
  assert.equal(isTrustedAuthOrigin("http://localhost:3000", [], "production"), false);
});

test("development permits only explicit configured origins and local dev origins", () => {
  assert.equal(isTrustedAuthOrigin("http://localhost:3000", [], "development"), true);
  assert.equal(isTrustedAuthOrigin("http://127.0.0.1:3000", [], "test"), true);
  assert.equal(isTrustedAuthOrigin("https://attacker.example", [], "development"), false);
});
