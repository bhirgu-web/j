import { strict as assert } from "node:assert";
import { test } from "node:test";
import { parseStrictIsoDateTime } from "./strict-iso-date-time";

test("accepts explicit UTC and numeric-offset ISO timestamps", () => {
  assert.ok(parseStrictIsoDateTime("2030-01-01T10:30:00Z"));
  assert.equal(
    parseStrictIsoDateTime("2030-01-01T10:30:00+05:30")?.toISOString(),
    "2030-01-01T05:00:00.000Z",
  );
});

test("rejects date-only, offset-less and non-ISO timestamp inputs", () => {
  for (const value of [
    "2030-01-01",
    "2030-01-01T10:30:00",
    "January 1, 2030",
    "2030-01-01 10:30:00Z",
  ]) assert.equal(parseStrictIsoDateTime(value), null, value);
});

test("rejects normalized-invalid calendar dates and invalid UTC offsets", () => {
  for (const value of [
    "2030-02-30T10:30:00Z",
    "2030-13-01T10:30:00Z",
    "2030-01-01T24:00:00Z",
    "2030-01-01T10:30:00+14:01",
    "2030-01-01T10:30:00+15:00",
  ]) assert.equal(parseStrictIsoDateTime(value), null, value);
});
