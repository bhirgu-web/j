import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  findActiveVimshottariPeriod,
  formatVimshottariInstant,
} from "./vimshottari-display";

const periods = [
  { lord: "Ketu", startUtc: "2000-01-01T00:00:00.000Z", endUtc: "2000-01-02T00:00:00.000Z" },
  { lord: "Venus", startUtc: "2000-01-02T00:00:00.000Z", endUtc: "2000-01-03T00:00:00.000Z" },
];

test("formats UTC Dasha boundaries in the birth-place timezone without changing the instant", () => {
  const result = formatVimshottariInstant(
    "2000-01-01T12:00:00.000Z",
    "Asia/Kolkata",
    "en-GB",
  );
  assert.equal(result.utc, "2000-01-01T12:00:00.000Z");
  assert.equal(result.timeZone, "Asia/Kolkata");
  assert.equal(result.localDate, "01/01/2000");
  assert.equal(result.localTime, "17:30:00");
  assert.match(result.label, /GMT\+5:30/);
});

test("formats both sides of a daylight-saving fall-back as distinct UTC instants", () => {
  const first = formatVimshottariInstant(
    "2024-11-03T05:30:00.000Z",
    "America/New_York",
    "en-GB",
  );
  const second = formatVimshottariInstant(
    "2024-11-03T06:30:00.000Z",
    "America/New_York",
    "en-GB",
  );
  assert.equal(first.localTime, "01:30:00");
  assert.equal(second.localTime, "01:30:00");
  assert.notEqual(first.label, second.label);
  assert.notEqual(first.utc, second.utc);
});

test("rejects invalid UTC values, timezone identifiers and locales", () => {
  assert.throws(() => formatVimshottariInstant("2000-01-01", "Asia/Kolkata"), /canonical ISO-8601/);
  assert.throws(() => formatVimshottariInstant("2000-01-01T00:00:00.000Z", "Not/A_Zone"), /IANA timezone/);
  assert.throws(() => formatVimshottariInstant("2000-01-01T00:00:00.000Z", "Asia/Kolkata", ""), /locale/);
});

test("uses half-open intervals: exact boundary belongs to the next Dasha", () => {
  assert.equal(findActiveVimshottariPeriod(periods, "2000-01-01T23:59:59.999Z")?.lord, "Ketu");
  assert.equal(findActiveVimshottariPeriod(periods, "2000-01-02T00:00:00.000Z")?.lord, "Venus");
  assert.equal(findActiveVimshottariPeriod(periods, "2000-01-03T00:00:00.000Z"), null);
  assert.equal(findActiveVimshottariPeriod(periods, "1999-12-31T23:59:59.999Z"), null);
});

test("rejects overlapping, unordered and invalid Dasha intervals", () => {
  assert.throws(() => findActiveVimshottariPeriod([
    periods[0],
    { lord: "Venus", startUtc: "2000-01-01T23:00:00.000Z", endUtc: "2000-01-03T00:00:00.000Z" },
  ], "2000-01-02T00:00:00.000Z"), /ordered and non-overlapping/);
  assert.throws(() => findActiveVimshottariPeriod([
    periods[1], periods[0],
  ], "2000-01-02T00:00:00.000Z"), /ordered and non-overlapping/);
  assert.throws(() => findActiveVimshottariPeriod([
    { lord: "Ketu", startUtc: periods[0].startUtc, endUtc: periods[0].startUtc },
  ], "2000-01-01T00:00:00.000Z"), /end after it starts/);
});
