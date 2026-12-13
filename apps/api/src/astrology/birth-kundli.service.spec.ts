import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BirthKundliService } from "./birth-kundli.service";

const verifiedPlace = {
  id: "00000000-0000-4000-8000-000000000001",
  localityName: "Jaipur", localityType: "city", subdistrictName: "Sanganer",
  districtName: "Jaipur", stateProvinceName: "Rajasthan", countryName: "India",
  countryCode: "IN", latitude: 26.9124, longitude: 75.7873, elevationMeters: 430,
  timeZone: "Asia/Kolkata", sourceProvider: "government_registry", sourcePlaceId: "lgd:jaipur:123",
  verificationStatus: "verified", verifiedAt: "2026-12-01T00:00:00.000Z",
  displayLabel: "Jaipur, Sanganer, Jaipur, Rajasthan, India",
  administrativeHierarchy: [
    { level: "locality", name: "Jaipur" }, { level: "subdistrict", name: "Sanganer" },
    { level: "district", name: "Jaipur" }, { level: "state", name: "Rajasthan" },
    { level: "country", name: "India", code: "IN" }
  ],
};

test("loads persisted verified coordinates and timezone before calculating Kundli", async () => {
  const calls: string[] = [];
  const locations = {
    getVerifiedById: async (id: string) => { calls.push(id); return verifiedPlace; },
  } as never;
  const database = { query: async () => ({ rows: [{ request_count: 1 }] }) } as never;
  const service = new BirthKundliService(locations, database);
  const result = await service.calculate("customer-123", {
    birthPlaceId: verifiedPlace.id,
    localDate: "1990-05-20",
    localTime: "14:35",
  });
  assert.deepEqual(calls, [verifiedPlace.id]);
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.birth.utcInstant, "1990-05-20T09:05:00.000Z");
  assert.equal(result.birth.place.latitude, 26.9124);
  assert.equal(result.birth.place.longitude, 75.7873);
  assert.equal(result.kundli.releaseStatus, "research_only");
  assert.equal(result.kundli.utcInstant, result.birth.utcInstant);
  assert.equal(result.kundli.calculationProvenance?.utcInstant, result.birth.utcInstant);
  assert.equal(result.kundli.calculationProvenance?.localInput.date, "1990-05-20");
  assert.equal(result.kundli.calculationProvenance?.localInput.time, "14:35:00");
  assert.equal(result.kundli.calculationProvenance?.localInput.timeZone, "Asia/Kolkata");
  assert.equal(result.kundli.calculationProvenance?.location.sourceProvider, "government_registry");
  assert.equal(result.kundli.calculationProvenance?.location.sourceReference, "lgd:jaipur:123");
  assert.equal(result.kundli.calculationProvenance?.location.latitude, verifiedPlace.latitude);
  assert.equal(result.kundli.calculationProvenance?.location.longitude, verifiedPlace.longitude);
  assert.match(result.kundli.calculationProvenance?.calculationId ?? "", /^[0-9a-f-]{36}$/i);
  assert.equal(result.kundli.calculationProvenance?.profile.domain, "kundli");
});

test("rejects a missing place ID before any location lookup", async () => {
  let called = false;
  const locations = {
    getVerifiedById: async () => { called = true; return verifiedPlace; },
  } as never;
  const database = { query: async () => ({ rows: [{ request_count: 1 }] }) } as never;
  const service = new BirthKundliService(locations, database);
  await assert.rejects(() => service.calculate("customer-123", { localDate: "1990-05-20", localTime: "14:35" }), /verified birth location/);
  assert.equal(called, false);
});

test("does not accept client-supplied coordinates, timezone or provenance as calculation authority", async () => {
  const locations = {
    getVerifiedById: async () => verifiedPlace,
  } as never;
  const database = { query: async () => ({ rows: [{ request_count: 1 }] }) } as never;
  const service = new BirthKundliService(locations, database);
  const result = await service.calculate("customer-123", {
    birthPlaceId: verifiedPlace.id,
    localDate: "1990-05-20",
    localTime: "14:35",
    latitude: 0,
    longitude: 0,
    timeZone: "Etc/UTC",
    locationVerificationStatus: "verified",
    provenance: { forged: true },
  } as never);
  assert.equal(result.birth.place.latitude, 26.9124);
  assert.equal(result.birth.place.longitude, 75.7873);
  assert.equal(result.birth.timeZone, "Asia/Kolkata");
  assert.equal(result.kundli.calculationProvenance?.location.sourceReference, "lgd:jaipur:123");
  assert.notDeepEqual(result.kundli.calculationProvenance, { forged: true });
});

test("blocks the 21st preview request in a 15-minute customer window", async () => {
  let locationLookup = false;
  let quotaCheck = false;
  const locations = {
    getVerifiedById: async () => { locationLookup = true; return verifiedPlace; },
  } as never;
  const database = { query: async () => { quotaCheck = true; return { rows: [] }; } } as never;
  const service = new BirthKundliService(locations, database);
  await assert.rejects(
    () => service.calculate("customer-123", {
      birthPlaceId: verifiedPlace.id,
      localDate: "1990-05-20",
      localTime: "14:35",
    }),
    /limit reached/,
  );
  assert.equal(locationLookup, true);
  assert.equal(quotaCheck, true);
});

test("does not charge quota when the persisted birth location is not verified or cannot be found", async () => {
  let quotaCheck = false;
  const locations = {
    getVerifiedById: async () => { throw new Error("Verified birth location was not found."); },
  } as never;
  const database = { query: async () => { quotaCheck = true; return { rows: [{ request_count: 1 }] }; } } as never;
  const service = new BirthKundliService(locations, database);
  await assert.rejects(
    () => service.calculate("customer-123", {
      birthPlaceId: verifiedPlace.id,
      localDate: "1990-05-20",
      localTime: "14:35",
    }),
    /Verified birth location was not found/,
  );
  assert.equal(quotaCheck, false);
});

test("rejects ambiguous daylight-saving local birth time before charging quota", async () => {
  const newYorkPlace = {
    ...verifiedPlace,
    timeZone: "America/New_York",
    latitude: 40.7128,
    longitude: -74.006,
  };
  let quotaCheck = false;
  const locations = { getVerifiedById: async () => newYorkPlace } as never;
  const database = { query: async () => { quotaCheck = true; return { rows: [{ request_count: 1 }] }; } } as never;
  const service = new BirthKundliService(locations, database);
  await assert.rejects(
    () => service.calculate("customer-123", {
      birthPlaceId: verifiedPlace.id,
      localDate: "2024-11-03",
      localTime: "01:30",
    }),
    /ambiguous|daylight|DST/i,
  );
  assert.equal(quotaCheck, false);
});
