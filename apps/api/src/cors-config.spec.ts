import assert from "node:assert/strict";
import { test } from "node:test";
import { parseWebOrigins } from "./cors-config";

test("unset or blank WEB_ORIGIN disables CORS", () => {
  assert.equal(parseWebOrigins(undefined), false);
  assert.equal(parseWebOrigins("   "), false);
});

test("parses and normalizes an explicit origin allowlist", () => {
  assert.deepEqual(
    parseWebOrigins(" https://app.example.com/ , http://localhost:3000,https://app.example.com "),
    ["https://app.example.com", "http://localhost:3000"],
  );
});

test("rejects wildcard origins", () => {
  assert.throws(() => parseWebOrigins("*"), /valid absolute HTTP\(S\) origins/);
});

test("rejects paths, credentials, query strings and fragments", () => {
  for (const value of [
    "https://example.com/path",
    "https://user:pass@example.com",
    "https://example.com?debug=1",
    "https://example.com#fragment",
    "file:///tmp",
    "https://example.com,,https://other.example",
  ]) {
    assert.throws(() => parseWebOrigins(value), /WEB_ORIGIN/);
  }
});
