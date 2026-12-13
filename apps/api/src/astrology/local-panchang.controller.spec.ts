import assert from "node:assert/strict";
import test from "node:test";
import { LocalPanchangController, validateLocalPanchangMonthQuery, validateLocalPanchangQuery, validateVerifiedPlaceId } from "./local-panchang.controller";

const valid = {
  localDate: "2026-12-12",
  timeZone: "Asia/Kolkata",
  latitude: 26.9124,
  longitude: 75.7873,
};

test("accepts a real local date, IANA timezone and Jaipur coordinates", () => {
  assert.deepEqual(validateLocalPanchangQuery(valid), valid);
});

test("rejects impossible dates", () => {
  assert.throws(() => validateLocalPanchangQuery({ ...valid, localDate: "2026-02-30" }), /real calendar date/);
});

test("rejects malformed dates and unknown timezones", () => {
  assert.throws(() => validateLocalPanchangQuery({ ...valid, localDate: "12-12-2026" }), /ISO calendar date/);
  assert.throws(() => validateLocalPanchangQuery({ ...valid, timeZone: "Mars/Olympus" }), /IANA timezone/);
});

test("rejects out-of-range or non-finite coordinates", () => {
  assert.throws(() => validateLocalPanchangQuery({ ...valid, latitude: 91 }), /latitude/);
  assert.throws(() => validateLocalPanchangQuery({ ...valid, longitude: -181 }), /longitude/);
  assert.throws(() => validateLocalPanchangQuery({ ...valid, latitude: Number.NaN }), /latitude/);
});

test("rejects missing and blank coordinates instead of coercing them to zero", () => {
  const { latitude: _latitude, ...withoutLatitude } = valid;
  const { longitude: _longitude, ...withoutLongitude } = valid;
  assert.throws(() => validateLocalPanchangQuery(withoutLatitude), /latitude is required/);
  assert.throws(() => validateLocalPanchangQuery({ ...valid, latitude: "" }), /latitude is required/);
  assert.throws(() => validateLocalPanchangQuery(withoutLongitude), /longitude is required/);
  assert.throws(() => validateLocalPanchangQuery({ ...valid, longitude: " " }), /longitude is required/);
});


test("accepts a validated local monthly query with explicit location", () => {
  assert.deepEqual(validateLocalPanchangMonthQuery({
    year: "2026",
    month: "12",
    timeZone: "Asia/Kolkata",
    latitude: "26.9124",
    longitude: "75.7873",
  }), {
    year: 2026,
    month: 12,
    localDate: "2026-12-01",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
  });
});

test("rejects missing location and invalid month query values", () => {
  assert.throws(() => validateLocalPanchangMonthQuery({
    year: "2026", month: "13", timeZone: "Asia/Kolkata", latitude: "26", longitude: "75",
  }), /month must be an integer/);
  assert.throws(() => validateLocalPanchangMonthQuery({
    year: "2026", month: "12", timeZone: "Asia/Kolkata", latitude: "", longitude: "75",
  }), /latitude is required/);
  assert.throws(() => validateLocalPanchangMonthQuery({
    year: "1800", month: "12", timeZone: "Asia/Kolkata", latitude: "26", longitude: "75",
  }), /1900 through 2100/);
});


test("accepts bounded verified elevation and rejects impossible elevation", () => {
  const base = { localDate: "2026-12-13", timeZone: "Asia/Kolkata", latitude: "26.9124", longitude: "75.7873" };
  assert.equal(validateLocalPanchangQuery({ ...base, elevationMeters: "430" }).elevationMeters, 430);
  assert.throws(() => validateLocalPanchangQuery({ ...base, elevationMeters: "12000" }), /elevationMeters/);
});

test("passes verified elevation through monthly query validation", () => {
  const result = validateLocalPanchangMonthQuery({
    year: "2026", month: "12", timeZone: "Asia/Kolkata",
    latitude: "26.9124", longitude: "75.7873", elevationMeters: "430",
  });
  assert.equal(result.elevationMeters, 430);
  assert.equal(result.localDate, "2026-12-01");
  assert.throws(() => validateLocalPanchangMonthQuery({
    year: "2026", month: "12", timeZone: "Asia/Kolkata",
    latitude: "26.9124", longitude: "75.7873", elevationMeters: "12000",
  }), /elevationMeters/);
});

test("accepts an explicit opt-in for all-day Panchang transition enumeration", () => {
  assert.equal(validateLocalPanchangQuery({ ...valid, includeAllDayTransitions: "true" }).includeAllDayTransitions, true);
  assert.equal(validateLocalPanchangQuery({ ...valid, includeAllDayTransitions: "false" }).includeAllDayTransitions, undefined);
  assert.throws(() => validateLocalPanchangQuery({ ...valid, includeAllDayTransitions: "yes" }), /includeAllDayTransitions/);
});


test("requires an explicit UUID reference to a verified place record", () => {
  const placeId = "00000000-0000-4000-8000-000000000001";
  assert.equal(validateVerifiedPlaceId(placeId), placeId);
  assert.throws(() => validateVerifiedPlaceId(undefined), /verified placeId/);
  assert.throws(() => validateVerifiedPlaceId("Jaipur"), /verified placeId/);
  assert.throws(() => validateVerifiedPlaceId("00000000-0000-0000-0000-000000000000"), /verified placeId/);
});


test("daily Panchang resolves coordinates and timezone from the persisted place, not query values", async () => {
  const placeId = "00000000-0000-4000-8000-000000000001";
  const calls: string[] = [];
  const controller = new LocalPanchangController({
    getVerifiedById: async (id: string) => {
      calls.push(id);
      return { id: placeId, timeZone: "Asia/Kolkata", latitude: 26.9124, longitude: 75.7873, elevationMeters: 430 };
    },
  } as never);
  const result = await controller.dayPreview({
    placeId,
    localDate: "2026-12-12",
    timeZone: "Etc/UTC",
    latitude: "0",
    longitude: "0",
    elevationMeters: "0",
  });
  assert.deepEqual(calls, [placeId]);
  assert.equal(result.timeZone, "Asia/Kolkata");
  assert.equal(result.localDate, "2026-12-12");
  assert.equal(result.releaseStatus, "research_only");
});


test("monthly Panchang resolves timezone and coordinates from the persisted verified place", async () => {
  const placeId = "00000000-0000-4000-8000-000000000001";
  const calls: string[] = [];
  const controller = new LocalPanchangController({
    getVerifiedById: async (id: string) => {
      calls.push(id);
      return { id: placeId, timeZone: "Asia/Kolkata", latitude: 26.9124, longitude: 75.7873, elevationMeters: 430 };
    },
  } as never);
  const result = await controller.monthPreview({
    placeId, year: "2026", month: "12", timeZone: "Etc/UTC", latitude: "0", longitude: "0",
  });
  assert.deepEqual(calls, [placeId]);
  assert.equal(result.timeZone, "Asia/Kolkata");
  assert.equal(result.year, 2026);
  assert.equal(result.month, 12);
  assert.equal(result.releaseStatus, "research_only");
});
