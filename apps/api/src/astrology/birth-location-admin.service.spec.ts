import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { BirthLocationAdminService } from "./birth-location-admin.service";

const place = {
  localityName: "Jaipur", localityType: "city", subdistrictName: "Sanganer",
  districtName: "Jaipur", stateProvinceName: "Rajasthan", countryName: "India",
  countryCode: "IN", latitude: 26.9124, longitude: 75.7873, elevationMeters: 430,
  timeZone: "Asia/Kolkata", sourceProvider: "government_registry", sourcePlaceId: "lgd:jaipur:123",
  administrativeHierarchy: [
    { level: "locality", name: "Jaipur" }, { level: "subdistrict", name: "Sanganer" },
    { level: "district", name: "Jaipur" }, { level: "state", name: "Rajasthan" },
    { level: "country", name: "India", code: "IN" }
  ],
};

function mockDatabase(submitterId: string | null = null) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const client = {
    query: async (sql: string, values: unknown[] = []) => {
      calls.push({ sql, values });
      if (sql.includes("SELECT id FROM birth_place_references")) return { rows: [{ id: values[0] }], rowCount: 1 };
      if (sql.includes("INSERT INTO birth_place_aliases")) return { rows: [{ id: "00000000-0000-4000-8000-000000000002" }], rowCount: 1 };
      if (sql.includes("INSERT INTO birth_place_references")) return { rows: [{ id: "00000000-0000-4000-8000-000000000001" }], rowCount: 1 };
      if (sql.includes("UPDATE birth_place_references")) {
        if (submitterId !== null && submitterId === values[1]) return { rows: [], rowCount: 0 };
        return { rows: [{ id: values[0], locality_name: "Jaipur", subdistrict_name: "Sanganer", district_name: "Jaipur", state_province_name: "Rajasthan", country_name: "India" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release: () => undefined,
  };
  const database = { getPool: () => ({ connect: async () => client }) } as never;
  return { database, calls };
}


test("adds a reviewed alias only to a verified place and audits the action", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  const result = await service.addReviewedAlias("reviewer-id", "00000000-0000-4000-8000-000000000001", {
    aliasText: "दिल्ली",
    languageCode: "hi",
    sourceReference: "Official bilingual gazetteer, record DEL-001",
  });
  assert.equal(result.reviewStatus, "reviewed");
  assert.equal(result.aliasText, "दिल्ली");
  const insert = mock.calls.find((call) => call.sql.includes("INSERT INTO birth_place_aliases"));
  assert.ok(insert?.sql.includes("reviewed_by_user_id"));
  assert.equal(insert?.values[4], "reviewer-id");
  assert.ok(mock.calls.some((call) => call.sql.includes("location.birth_alias_reviewed")));
  assert.equal(mock.calls.at(-1)?.sql, "COMMIT");
});

test("rejects invalid alias metadata before opening a database transaction", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(() => service.addReviewedAlias("reviewer-id", "bad-id", {
    aliasText: "Dilli", languageCode: "en", sourceReference: "gazetteer",
  }), BadRequestException);
  assert.equal(mock.calls.length, 0);
});

test("submits complete sourced locations as pending, records submitter and writes audit log", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  const result = await service.submit("admin-user-id", { ...place, sourceEvidenceUrl: "https://lgdirectory.gov.in/example" });
  assert.equal(result.verificationStatus, "pending");
  assert.equal(result.displayLabel, "Jaipur, Sanganer, Jaipur, Rajasthan, India");
  const insert = mock.calls.find((call) => call.sql.includes("INSERT INTO birth_place_references"));
  assert.ok(insert?.sql.includes("submitted_by_user_id"));
  assert.equal(insert?.values[15], "admin-user-id");
  assert.ok(mock.calls.some((call) => call.sql.includes("location.birth_reference_submitted")));
});

test("maps invalid structured location input to HTTP bad request before database access", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(
    () => service.submit("admin-user-id", {
      ...place,
      administrativeHierarchy: place.administrativeHierarchy.map((item) =>
        item.level === "district" ? { ...item, name: "Ajmer" } : item),
      sourceEvidenceUrl: "https://lgdirectory.gov.in/example",
    }),
    BadRequestException,
  );
  assert.equal(mock.calls.length, 0);
});

test("rejects non-HTTPS evidence before writing", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(() => service.submit("admin-user-id", { ...place, sourceEvidenceUrl: "http://example.com" }), BadRequestException);
  assert.equal(mock.calls.length, 0);
});

test("rejects credential-bearing HTTPS evidence before writing", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(() => service.submit("admin-user-id", { ...place, sourceEvidenceUrl: "https://reviewer:secret@example.com/source" }), BadRequestException);
  assert.equal(mock.calls.length, 0);
});

test("verifies a pending record only when reviewer differs from submitter", async () => {
  const mock = mockDatabase("admin-user-id");
  const service = new BirthLocationAdminService(mock.database);
  const result = await service.verify("super-admin-id", "00000000-0000-4000-8000-000000000001", {
    verificationNotes: "Cross-checked official administrative source and hierarchy.",
    verificationChecks: { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, elevation: true, timeZone: true },
  });
  assert.equal(result.verificationStatus, "verified");
  assert.equal(result.displayLabel, "Jaipur, Sanganer, Jaipur, Rajasthan, India");
  const update = mock.calls.find((call) => call.sql.includes("UPDATE birth_place_references"));
  assert.ok(update?.sql.includes("submitted_by_user_id IS DISTINCT FROM $2"));
  assert.ok(update?.sql.includes("source_evidence_url ~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#]|$)'"));
  assert.ok(update?.sql.includes("latitude BETWEEN -90 AND 90"));
  assert.ok(update?.sql.includes("longitude BETWEEN -180 AND 180"));
  assert.ok(update?.sql.includes("elevation_meters BETWEEN -500 AND 9000"));
  assert.ok(update?.sql.includes("NULLIF(BTRIM(time_zone), '') IS NOT NULL"));
  assert.deepEqual(JSON.parse(update?.values[3] as string), {
    sourceIdentity: true, administrativeHierarchy: true, coordinates: true, elevation: true, timeZone: true,
  });
  assert.ok(mock.calls.some((call) => call.sql.includes("location.birth_reference_verified")));
});

test("prevents a submitter from verifying their own candidate", async () => {
  const mock = mockDatabase("same-user");
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(
    () => service.verify("same-user", "00000000-0000-4000-8000-000000000001", {
      verificationNotes: "Cross-checked official administrative source and hierarchy.",
    verificationChecks: { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, elevation: true, timeZone: true },
    }),
    NotFoundException,
  );
});

test("rejects verification when any geographic evidence check is missing", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(() => service.verify("super-admin-id", "00000000-0000-4000-8000-000000000001", {
    verificationNotes: "Cross-checked official administrative source and hierarchy.",
    verificationChecks: { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, elevation: false, timeZone: true },
  }), BadRequestException);
  assert.equal(mock.calls.length, 0);
});

test("rejects weak verification notes", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(() => service.verify("super-admin-id", "00000000-0000-4000-8000-000000000001", { verificationNotes: "looks fine" }), BadRequestException);
  assert.equal(mock.calls.length, 0);
});


test("rolls back location verification if the audit event cannot be written", async () => {
  const calls: string[] = [];
  const client = {
    query: async (sql: string) => {
      calls.push(sql);
      if (sql.includes("INSERT INTO audit_logs")) throw new Error("audit storage unavailable");
      if (sql.includes("UPDATE birth_place_references")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000001", locality_name: "Jaipur", subdistrict_name: "Sanganer", district_name: "Jaipur", state_province_name: "Rajasthan", country_name: "India" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release: () => undefined,
  };
  const database = { getPool: () => ({ connect: async () => client }) } as never;
  const service = new BirthLocationAdminService(database);
  await assert.rejects(() => service.verify("independent-reviewer", "00000000-0000-4000-8000-000000000001", {
    verificationNotes: "Independent source cross-check completed for all geographic fields.",
    verificationChecks: { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, elevation: true, timeZone: true },
  }), /audit storage unavailable/);
  assert.equal(calls[0], "BEGIN");
  assert.ok(calls.some(sql => sql.includes("UPDATE birth_place_references")));
  assert.ok(calls.some(sql => sql.includes("INSERT INTO audit_logs")));
  assert.equal(calls.at(-1), "ROLLBACK");
});

test("pending review list exposes dataset version and license provenance", async () => {
  const calls: string[] = [];
  const database = { query: async (sql: string) => { calls.push(sql); return { rows: [] }; } } as never;
  const service = new BirthLocationAdminService(database);
  assert.deepEqual(await service.listPending(), []);
  assert.match(calls[0], /source_dataset_version AS "sourceDatasetVersion"/);
  assert.match(calls[0], /source_dataset_license AS "sourceDatasetLicense"/);
});
