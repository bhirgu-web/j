import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveBirthTimeToUtc } from "./birth-time";

test("resolves India local civil time to the correct UTC instant", () => {
  const result=resolveBirthTimeToUtc("2000-01-01","12:00","Asia/Kolkata");
  assert.equal(result.utcInstant,"2000-01-01T06:30:00.000Z");
  assert.equal(result.utcOffsetSeconds,19800);
  assert.equal(result.timeZone,"Asia/Kolkata");
  assert.equal(result.runtimeVersions.node, process.versions.node ?? null);
  assert.equal(result.runtimeVersions.icu, process.versions.icu ?? null);
  assert.equal(result.runtimeVersions.timeZoneDatabase, process.versions.tz ?? null);
});

test("rejects nonexistent daylight-saving wall-clock times", () => {
  assert.throws(
    () => resolveBirthTimeToUtc("2024-03-10","02:30","America/New_York"),
    /does not exist/
  );
});

test("rejects ambiguous daylight-saving wall-clock times", () => {
  assert.throws(
    () => resolveBirthTimeToUtc("2024-11-03","01:30","America/New_York"),
    /ambiguous/
  );
});

test("rejects invalid calendar values and invalid IANA zones", () => {
  assert.throws(() => resolveBirthTimeToUtc("2024-02-30","10:00","Asia/Kolkata"), TypeError);
  assert.throws(() => resolveBirthTimeToUtc("2024-01-01","25:00","Asia/Kolkata"), TypeError);
  assert.throws(() => resolveBirthTimeToUtc("2024-01-01","10:00","Mars/Olympus"), TypeError);
});

test("preserves seconds and supports valid historical calendar years", () => {
  const result=resolveBirthTimeToUtc("1890-01-01","10:15:30","Asia/Kolkata");
  assert.ok(Number.isFinite(Date.parse(result.utcInstant)));
  assert.equal(result.localTime,"10:15:30");
});


test("resolves non-hour timezone offsets without assuming whole-hour zones", () => {
  const kathmandu=resolveBirthTimeToUtc("2024-01-15","12:34:56","Asia/Kathmandu");
  assert.equal(kathmandu.utcInstant,"2024-01-15T06:49:56.000Z");
  assert.equal(kathmandu.utcOffsetSeconds,20700);

  const adelaide=resolveBirthTimeToUtc("2024-01-15","12:00","Australia/Adelaide");
  assert.equal(adelaide.utcInstant,"2024-01-15T01:30:00.000Z");
  assert.equal(adelaide.utcOffsetSeconds,37800);
});

test("resolves both sides of a DST transition to distinct UTC instants", () => {
  const before=resolveBirthTimeToUtc("2024-03-10","01:30","America/New_York");
  const after=resolveBirthTimeToUtc("2024-03-10","03:30","America/New_York");
  assert.equal(before.utcInstant,"2024-03-10T06:30:00.000Z");
  assert.equal(before.utcOffsetSeconds,-18000);
  assert.equal(after.utcInstant,"2024-03-10T07:30:00.000Z");
  assert.equal(after.utcOffsetSeconds,-14400);
  assert.equal(Date.parse(after.utcInstant)-Date.parse(before.utcInstant),60*60*1000);
});

test("keeps UTC zone and midnight wall-clock handling canonical", () => {
  const midnight=resolveBirthTimeToUtc("2024-01-01","00:00:00","Etc/UTC");
  assert.equal(midnight.utcInstant,"2024-01-01T00:00:00.000Z");
  assert.equal(midnight.utcOffsetSeconds,0);
});
