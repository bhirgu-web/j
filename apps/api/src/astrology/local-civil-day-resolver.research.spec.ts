import assert from "node:assert/strict";
import test from "node:test";
import { resolveLocalCivilDayUtc } from "./local-civil-day-resolver.research";

test("resolves ordinary local civil days from IANA timezone rules", () => {
  const result = resolveLocalCivilDayUtc("2024-04-08", "Asia/Kolkata");
  assert.equal(result.startUtc, "2024-04-07T18:30:00.000Z");
  assert.equal(result.endUtc, "2024-04-08T18:30:00.000Z");
  assert.equal(result.durationHours, 24);
});

test("resolves 23-hour and 25-hour daylight-saving civil days", () => {
  const spring = resolveLocalCivilDayUtc("2024-03-10", "America/New_York");
  const autumn = resolveLocalCivilDayUtc("2024-11-03", "America/New_York");
  assert.equal(spring.startUtc, "2024-03-10T05:00:00.000Z");
  assert.equal(spring.endUtc, "2024-03-11T04:00:00.000Z");
  assert.equal(spring.durationHours, 23);
  assert.equal(autumn.startUtc, "2024-11-03T04:00:00.000Z");
  assert.equal(autumn.endUtc, "2024-11-04T05:00:00.000Z");
  assert.equal(autumn.durationHours, 25);
});

test("fails closed when local midnight is skipped", () => {
  assert.throws(
    () => resolveLocalCivilDayUtc("2018-11-04", "America/Sao_Paulo"),
    /midnight does not exist/,
  );
});

test("rejects invalid dates and timezones", () => {
  assert.throws(() => resolveLocalCivilDayUtc("2024-02-30", "Asia/Kolkata"));
  assert.throws(() => resolveLocalCivilDayUtc("2024-04-08", "Not/AZone"));
});

test("preserves four-digit ISO years below 0100 instead of applying JavaScript's 1900 offset", () => {
  const result = resolveLocalCivilDayUtc("0099-01-01", "Etc/UTC");
  assert.equal(result.startUtc, "0099-01-01T00:00:00.000Z");
  assert.equal(result.endUtc, "0099-01-02T00:00:00.000Z");
  assert.equal(result.durationHours, 24);
});
