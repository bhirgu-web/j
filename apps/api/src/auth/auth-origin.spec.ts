import { strict as assert } from "node:assert";
import { test } from "node:test";
import { isTrustedAuthOrigin } from "./auth-origin";

test("rejects absent, empty, and opaque null origins", () => {
  assert.equal(isTrustedAuthOrigin(undefined, "https://karma-phal-jyotish.example", "production"), false);
  assert.equal(isTrustedAuthOrigin("", "https://karma-phal-jyotish.example", "production"), false);
  assert.equal(isTrustedAuthOrigin("null", "https://karma-phal-jyotish.example", "production"), false);
});

test("allows only exact configured origins in production", () => {
  const configured = "https://karma-phal-jyotish.example, https://www.karma-phal-jyotish.example";
  assert.equal(isTrustedAuthOrigin("https://karma-phal-jyotish.example", configured, "production"), true);
  assert.equal(isTrustedAuthOrigin("https://www.karma-phal-jyotish.example", configured, "production"), true);
  assert.equal(isTrustedAuthOrigin("http://localhost:3000", configured, "production"), false);
  assert.equal(isTrustedAuthOrigin("https://evil.example", configured, "production"), false);
  assert.equal(isTrustedAuthOrigin("https://karma-phal-jyotish.example.attacker.test", configured, "production"), false);
});

test("allows localhost only outside production", () => {
  assert.equal(isTrustedAuthOrigin("http://localhost:3000", undefined, "development"), true);
  assert.equal(isTrustedAuthOrigin("http://127.0.0.1:3000", undefined, "test"), true);
  assert.equal(isTrustedAuthOrigin("http://localhost:3000", undefined, "production"), false);
});

test("fails closed in production when WEB_ORIGIN is empty", () => {
  assert.equal(isTrustedAuthOrigin("https://karma-phal-jyotish.example", undefined, "production"), false);
});
