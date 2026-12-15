import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { BirthLocationService } from "./birth-location.service";

function mockDatabase(rows: unknown[] = []) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  return {
    calls,
    database: {
      query: async (sql: string, values: unknown[] = []) => {
        calls.push({ sql, values });
        return { rows };
      },
    } as never,
  };
}

test("search returns only verified locations with full hierarchy labels and alias matching", async () => {
  const row = {
    id: "00000000-0000-4000-8000-000000000001",
    localityName: "New Delhi", subdistrictName: "New Delhi", districtName: "New Delhi",
    stateProvinceName: "Delhi", countryName: "India",
  };
  const mock = mockDatabase([row]);
  const service = new BirthLocationService(mock.database);
  const result = await service.search({ q: "  Dilli ", countryCode: "in" });
  assert.equal(result.requiresExplicitSelection, true);
  assert.equal(result.results[0].displayLabel, "New Delhi, New Delhi, New Delhi, Delhi, India");
  assert.match(mock.calls[0].sql, /verification_status = 'verified'/);
  assert.match(mock.calls[0].sql, /birth_place_aliases/);
  assert.match(mock.calls[0].sql, /p\.country_name ILIKE/);
  assert.match(mock.calls[0].sql, /alias_text ILIKE/);
  assert.equal(mock.calls[0].values[0], "%Dilli%");
  assert.equal(mock.calls[0].values[1], "IN");
  assert.match(mock.calls[1].sql, /FROM birth_place_directory/);
  assert.match(mock.calls[1].sql, /village_name_local/);
  assert.equal(result.directoryMatches[0].calculationReady, false);
  assert.equal(result.directoryMatches[0].verificationStatus, "administrative_only");
});

test("rejects short search text and invalid filters", async () => {
  const service = new BirthLocationService(mockDatabase().database);
  await assert.rejects(() => service.search({ q: "J" }), BadRequestException);
  await assert.rejects(() => service.search({ q: "Jaipur", countryCode: "IND" }), BadRequestException);
  await assert.rejects(() => service.search({ q: "Jaipur", limit: 100 }), BadRequestException);
});

test("search escapes SQL wildcard characters", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationService(mock.database);
  await service.search({ q: "A%_" });
  assert.equal(mock.calls[0].values[0], "%A\\%\\_%");
  assert.ok(mock.calls[0].sql.includes("ESCAPE E'\\\\'"), "PostgreSQL ESCAPE must resolve to exactly one backslash.");
});

test("selected place lookup rejects malformed and unverified IDs", async () => {
  const service = new BirthLocationService(mockDatabase().database);
  await assert.rejects(() => service.getVerifiedById("not-a-uuid"), BadRequestException);
  await assert.rejects(() => service.getVerifiedById("00000000-0000-4000-8000-000000000001"), NotFoundException);
});

test("LGD directory search includes Hindi names and applies district filter independently", async () => {
  const mock = mockDatabase([]);
  const service = new BirthLocationService(mock.database);
  const result = await service.search({ q: "आछरोल", district: "Jaipur" });
  assert.match(mock.calls[1].sql, /village_name_local IS NOT NULL AND lower\(village_name_local\) LIKE lower\(\$1\)/);
  assert.equal(mock.calls[1].values[0], "%आछरोल%");
  assert.equal(mock.calls[1].values[1], "Jaipur");
  assert.equal(result.directoryMatches.length, 0);
});

test("district and subdistrict matches are typed administrative records, not villages", async () => {
  const calls: string[] = [];
  const database = { query: async (sql: string) => {
    calls.push(sql);
    return { rows: calls.length === 3 ? [{
      id: "00000000-0000-4000-8000-000000000002", placeType: "district",
      localityName: "Jaipur", districtName: "Jaipur", stateProvinceName: "Rajasthan", countryName: "India",
    }] : [] };
  } } as never;
  const service = new BirthLocationService(database);
  const result = await service.search({ q: "Jaipur" });
  assert.match(calls[2], /FROM birth_place_admin_units/);
  assert.match(calls[2], /unit_type/);
  assert.match(calls[2], /unit_name_local/);
  assert.equal(result.administrativeMatches[0].placeType, "district");
  assert.equal(result.administrativeMatches[0].displayLabel, "Jaipur, Jaipur, Rajasthan, India");
  assert.equal(result.administrativeMatches[0].calculationReady, false);
  assert.equal(result.administrativeMatches[0].verificationStatus, "administrative_only");
});

test("search keeps verified calculation places separate from LGD-only directory results", async () => {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const database = {
    query: async (sql: string, values: unknown[] = []) => {
      calls.push({ sql, values });
      if (calls.length === 1) return { rows: [{
        id: "00000000-0000-4000-8000-000000000010",
        localityName: "Jaipur", subdistrictName: "Jaipur", districtName: "Jaipur",
        stateProvinceName: "Rajasthan", countryName: "India", countryCode: "IN",
        timeZone: "Asia/Kolkata", administrativeHierarchy: null,
      }] };
      if (calls.length === 2) return { rows: [{
        id: "lgd-village-0001", localityName: "Achrol", localityNameLocal: "आछरोल",
        subdistrictName: "Amber", districtName: "Jaipur", stateProvinceName: "Rajasthan",
        countryName: "India", countryCode: "IN", villageStatus: "Inhabitant",
        sourcePlaceId: "LGD-VILLAGE-0001",
      }] };
      return { rows: [{
        id: "lgd-district-0001", placeType: "district", localityName: "Jaipur",
        localityNameLocal: "जयपुर", districtName: "Jaipur",
        stateProvinceName: "Rajasthan", countryName: "India", countryCode: "IN",
        sourcePlaceId: "LGD-DISTRICT-0001",
      }] };
    },
  } as never;

  const result = await new BirthLocationService(database).search({ q: "Jaipur" });

  assert.equal(calls.length, 3);
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].displayLabel, "Jaipur, Jaipur, Jaipur, Rajasthan, India");
  assert.equal(result.directoryMatches.length, 1);
  assert.equal((result.directoryMatches[0] as unknown as { localityNameLocal?: string }).localityNameLocal, "आछरोल");
  assert.equal(result.directoryMatches[0].displayLabel, "Achrol, Amber, Jaipur, Rajasthan, India");
  assert.equal(result.directoryMatches[0].verificationStatus, "administrative_only");
  assert.equal(result.directoryMatches[0].calculationReady, false);
  assert.equal(result.directoryMatches[0].coordinateStatus, "not_provided_by_lgd");
  assert.equal(result.administrativeMatches.length, 1);
  assert.equal(result.administrativeMatches[0].placeType, "district");
  assert.equal(result.administrativeMatches[0].displayLabel, "Jaipur, Jaipur, Rajasthan, India");
  assert.equal(result.administrativeMatches[0].calculationReady, false);
  assert.equal(result.requiresExplicitSelection, true);
});
