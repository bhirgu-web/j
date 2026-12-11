import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { EphemerisResearchService, parseHorizonsEclipticCoordinates, parseHorizonsLongitude } from "./ephemeris-research.service";

function mockDatabase() {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const database = { query: async (sql: string, values: unknown[] = []) => {
    calls.push({ sql, values });
    return { rows: sql.includes("FROM birth_place_references") ? [{latitude:26.9,longitude:75.8,elevation_meters:430}] :
      sql.includes("FROM ephemeris_indian_source_imports") ? [{
        id:"00000000-0000-4000-8000-000000000002",edition:"IAE-2027",
        reference_url:"https://packolkata.imd.gov.in/download/IAE2027.zip",source_page:42,
        source_table:"Table I — Geocentric longitudes",epoch_julian_date:2461041.5,
        time_scale:"TT",coordinate_origin:"geocentric",frame:"tropical",reference_epoch:"J2000.5",
        longitude_type:"geometric",ayanamsha:null,planets:{sun:280.0,moon:10.4,mars:120.0},
        source_excerpt:"Verified source excerpt used by the research fixture for digest validation.",
        source_excerpt_sha256:createHash("sha256").update("Verified source excerpt used by the research fixture for digest validation.","utf8").digest("hex"),
      }] : [{ id: "00000000-0000-4000-8000-000000000001", created_at: "2026-12-07T00:00:00.000Z" }] };
  } } as never;
  return { database, calls };
}
const valid = {
  epochJulianDate: 2461041.5, timeScale: "TT", coordinateOrigin: "geocentric",
  locationReferenceId: "00000000-0000-4000-8000-000000000001",
  frame: "tropical", referenceEpoch:"J2000.5", longitudeType: "geometric", jplVersion: "DE440", indianVersion: "IAE-2027", indianImportId:"00000000-0000-4000-8000-000000000002",
  observations: [
    { source: "NASA_JPL", version: "DE440", referenceUrl: "https://ssd.jpl.nasa.gov/horizons/", epochJulianDate:2461041.5,timeScale:"TT",coordinateOrigin:"geocentric",locationReferenceId:"00000000-0000-4000-8000-000000000001",frame:"tropical",referenceEpoch:"J2000.5",longitudeType:"geometric", planets: { sun: 280.1, moon: 10.2, mars: 120.5 } },
    { source: "IMD_IAE", version: "IMD-IAE-MANUAL-2026", referenceUrl: "https://mausam.imd.gov.in/", epochJulianDate:2461041.5,timeScale:"TT",coordinateOrigin:"geocentric",locationReferenceId:"00000000-0000-4000-8000-000000000001",frame:"tropical",referenceEpoch:"J2000.5",longitudeType:"geometric",sourcePage:42,sourceTable:"Part I apparent geocentric longitude", planets: { sun: 280.0, moon: 10.4, mars: 120.0 } },
  ],
};

test("registers JPL and Indian Astronomical Ephemeris as research-only sources", () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  const result = service.getSources();
  assert.equal(result.researchOnly, true);
  assert.equal(result.sources.length, 2);
  assert.equal(result.sources[0].liveCalculation, false);
  assert.equal(result.sources[0].liveObservation, true);
});

test("rejects DE440 and DE441 labels because no pinned kernel provider is configured", async () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  for (const version of ["DE440", "DE441"]) {
    await assert.rejects(() => service.compare("researcher-id", {
      ...valid,
      jplVersion: version,
      observations: valid.observations.map((item) => ({ ...item, version: item.source === "NASA_JPL" ? version : item.version })),
    }), /Only JPL_HORIZONS_CURRENT is configured/);
  }
});

test("blocks comparison of live JPL ecliptic-of-date observations against IAE J2000.5 data", async () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(() => service.compare("researcher-id", {
    ...valid,
    jplVersion: "JPL_HORIZONS_CURRENT",
    referenceEpoch: "ECLIPTIC_OF_DATE_IAU76_80",
    longitudeType: "apparent",
    observations: [
      { ...valid.observations[0], version: "JPL_HORIZONS_CURRENT", referenceEpoch: "ECLIPTIC_OF_DATE_IAU76_80", longitudeType: "apparent", eclipticCoordinates: { sun: { longitude: 280.1, latitude: 0.1 }, moon: { longitude: 10.2, latitude: 1.2 }, mars: { longitude: 120.5, latitude: -0.2 } } },
      valid.observations[1],
    ],
  }), /validated frame transformation/);
});

test("rejects an invalid Julian Date, mismatched planets and invalid longitude", async () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(() => service.compare("user", { ...valid, epochJulianDate: Number.NaN }), BadRequestException);
  await assert.rejects(() => service.compare("user", { ...valid, observations: [
    {...valid.observations[0],planets:{moon:10.4}},
  ] }), BadRequestException);
  await assert.rejects(() => service.compare("user", { ...valid, observations: [
    { ...valid.observations[0], planets: { sun: 360 } }, valid.observations[1],
  ] }), BadRequestException);
});

test("sidereal observations require explicit ayanamsha", async () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(() => service.compare("user", { ...valid, frame: "sidereal" }), BadRequestException);
});

test("parses and preserves both JPL Horizons observer ecliptic coordinates", () => {
  const raw = "header\n$$SOE\n2461041.500000000,*,*,280.125000000,0.125000000\n$$EOE\nfooter";
  assert.equal(parseHorizonsLongitude(raw,"Sun"),280.125);
  assert.deepEqual(parseHorizonsEclipticCoordinates(raw,"Sun"),{longitude:280.125,latitude:0.125});
});
test("rejects malformed JPL Horizons ephemeris output", () => {
  assert.throws(() => parseHorizonsLongitude("no ephemeris","Moon"),BadRequestException);
  assert.throws(() => parseHorizonsLongitude("$$SOE\n2461041.5,*,*,360,0\n$$EOE","Moon"),BadRequestException);
});

test("fetches ten live JPL Horizons apparent ecliptic longitudes for a verified place", async () => {
  const originalFetch = globalThis.fetch;
  const requestUrls: URL[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestUrls.push(new URL(String(input)));
    return new Response(JSON.stringify({
      result: "header\n$$SOE\n2461041.5,*,*,123.456000000,0.500000000\n$$EOE\nfooter",
      signature: { version: "1.3", source: "NASA/JPL Horizons API" },
    }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const service = new EphemerisResearchService(mockDatabase().database);
    const result = await service.fetchJplObservation({
      epochJulianDate: 2461041.5, timeScale: "TT", coordinateOrigin: "geocentric",
      locationReferenceId: "00000000-0000-4000-8000-000000000001",
    });
    assert.equal(result.planetCount,10);
    assert.equal(result.observation.planets.sun,123.456);
    assert.deepEqual(result.observation.eclipticCoordinates.sun,{longitude:123.456,latitude:0.5});
    assert.equal(result.observation.longitudeType,"apparent");
    assert.equal(requestUrls.length,10);
    assert.equal(requestUrls[0].searchParams.get("TIME_TYPE"),"'TT'");
    assert.equal(requestUrls[0].searchParams.get("CENTER"),"'geo'");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("converts verified elevation metres to JPL SITE_COORD kilometres for topocentric requests", async () => {
  const originalFetch = globalThis.fetch;
  let requestedSite = "";
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    requestedSite = url.searchParams.get("SITE_COORD") ?? "";
    return new Response(JSON.stringify({
      result: "header\n$$SOE\n2461041.5,*,*,123.456000000,0.500000000\n$$EOE\nfooter",
      signature: { version: "1.3", source: "NASA/JPL Horizons API" },
    }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const service = new EphemerisResearchService(mockDatabase().database);
    await service.fetchJplObservation({
      epochJulianDate: 2461041.5, timeScale: "TT", coordinateOrigin: "topocentric",
      locationReferenceId: "00000000-0000-4000-8000-000000000001",
    });
    assert.equal(requestedSite,"'75.8,26.9,0.43'");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("blocks live JPL comparison when caller labels ecliptic-of-date data as J2000.5", async () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(
    () => service.compare("researcher-id", {
      ...valid, jplVersion:"JPL_HORIZONS_CURRENT", referenceEpoch:"J2000.5",
      observations:[
        {...valid.observations[0],version:"JPL_HORIZONS_CURRENT",referenceEpoch:"J2000.5"},
        {...valid.observations[1],referenceEpoch:"J2000.5"},
      ],
    }),
    BadRequestException,
  );
});


test("rejects a live JPL comparison payload that omits ecliptic latitude", async () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(() => service.compare("researcher-id", {
    ...valid,
    frame: "tropical",
    longitudeType: "apparent",
    jplVersion: "JPL_HORIZONS_CURRENT",
    referenceEpoch: "ECLIPTIC_OF_DATE_IAU76_80",
    observations: [
      { ...valid.observations[0], version: "JPL_HORIZONS_CURRENT", referenceEpoch: "ECLIPTIC_OF_DATE_IAU76_80" },
      { ...valid.observations[1], referenceEpoch: "ECLIPTIC_OF_DATE_IAU76_80" },
    ],
  }), /must retain both ecliptic longitude and latitude/);
});
test("blocks comparison against the database-verified IAE J2000.5 row even if client relabels it", async () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(() => service.compare("researcher-id", {
    ...valid,
    referenceEpoch: "ECLIPTIC_OF_DATE_IAU76_80",
    longitudeType: "apparent",
    jplVersion: "JPL_HORIZONS_CURRENT",
    observations: [
      { ...valid.observations[0], version: "JPL_HORIZONS_CURRENT", referenceEpoch: "ECLIPTIC_OF_DATE_IAU76_80", longitudeType: "apparent", eclipticCoordinates: { sun: { longitude: 280.1, latitude: 0.1 }, moon: { longitude: 10.2, latitude: 1.2 }, mars: { longitude: 120.5, latitude: -0.2 } } },
      { ...valid.observations[1], referenceEpoch: "ECLIPTIC_OF_DATE_IAU76_80", longitudeType: "apparent" },
    ],
  }), /verified IAE observation uses its J2000.5 reference epoch/);
});

const validIndianImport = {
  edition:"IAE-2027",
  referenceUrl:"https://mausam.imd.gov.in/responsive/indianAstronomicalEphemeris.php",
  sourceFileName:"IAE-2027-Part-I.pdf",
  sourceExcerpt:"TABLE I. APPARENT GEOCENTRIC LONGITUDES\\nDate TT Sun Moon Mercury Venus Mars Jupiter Saturn",
  sourcePage:42,
  sourceTable:"Table I — Apparent geocentric longitudes",
  epochJulianDate:2461041.5,
  timeScale:"TT",
  coordinateOrigin:"geocentric",
  frame:"tropical",
  referenceEpoch:"J2000.5",
  longitudeType:"apparent",
  planets:{sun:280.1,moon:10.2,mars:120.5},
  notes:"Copied from the official annual publication for independent research.",
};

test("stages official IMD IAE table excerpt with a computed SHA-256 and pending review", async () => {
  const {database,calls}=mockDatabase();
  const service=new EphemerisResearchService(database);
  const result=await service.createIndianSourceImport("researcher-id",validIndianImport);
  const insert=calls.find((call)=>call.sql.includes("INSERT INTO ephemeris_indian_source_imports"));
  assert.ok(insert);
  assert.match(String(insert?.values[4]),/^[a-f0-9]{64}$/);
  assert.equal(result.verificationRequired,true);
  assert.equal(insert?.values[0],"IAE-2027");
  assert.ok(insert?.sql.includes("'TT'")); assert.equal(insert?.values[8],"tropical");
});

test("rejects non-IMD source URLs and non-TT or non-geocentric IAE imports", async () => {
  const service=new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(()=>service.createIndianSourceImport("researcher-id",{...validIndianImport,referenceUrl:"https://example.com/iae.pdf"}),BadRequestException);
  await assert.rejects(()=>service.createIndianSourceImport("researcher-id",{...validIndianImport,timeScale:"UTC"}),BadRequestException);
  await assert.rejects(()=>service.createIndianSourceImport("researcher-id",{...validIndianImport,coordinateOrigin:"topocentric"}),BadRequestException);
  await assert.rejects(()=>service.createIndianSourceImport("researcher-id",{...validIndianImport,sourceExcerpt:"too short"}),BadRequestException);
});

test("requires explicit source frame, longitude convention and printed table provenance", async () => {
  const service=new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(()=>service.createIndianSourceImport("researcher-id",{...validIndianImport,frame:""}),BadRequestException);
  await assert.rejects(()=>service.createIndianSourceImport("researcher-id",{...validIndianImport,longitudeType:""}),BadRequestException);
  await assert.rejects(()=>service.createIndianSourceImport("researcher-id",{...validIndianImport,sourcePage:0}),BadRequestException);
  await assert.rejects(()=>service.createIndianSourceImport("researcher-id",{...validIndianImport,planets:{sun:360}}),BadRequestException);
});

test("verifies only a pending import with written source-review notes", async () => {
  const {database,calls}=mockDatabase();
  const service=new EphemerisResearchService(database);
  await assert.rejects(()=>service.verifyIndianSourceImport("reviewer-id","00000000-0000-4000-8000-000000000001","checked"),BadRequestException);
  const result=await service.verifyIndianSourceImport("reviewer-id","00000000-0000-4000-8000-000000000001","Checked the official printed page and exact table heading against the publication.");
  assert.equal(result.status,"verified");
  assert.ok(calls.some((call)=>call.sql.includes("UPDATE ephemeris_indian_source_imports")));
});

test("requires a Super Admin-verified import for official IAE editions", async () => {
  const service=new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(()=>service.compare("researcher-id",{
    ...valid,indianImportId:undefined,indianVersion:"IAE-2027",
    observations:[
      {...valid.observations[0],version:"DE440"},
      {...valid.observations[1],version:"IAE-2027"},
    ],
  }),BadRequestException);
});

test("does not compare a verified IAE row against an unconfigured DE440 kernel", async () => {
  const service=new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(()=>service.compare("researcher-id",{
    ...valid,
    jplVersion:"DE440",
    observations:[{...valid.observations[0],version:"DE440"},valid.observations[1]],
  }),/Only JPL_HORIZONS_CURRENT is configured/);
});

test("refuses to verify an IAE import if the stored source excerpt digest was altered", async () => {
  let updateCalled=false;
  const database={query:async(sql:string):Promise<{rows:any[]}>=>{
    if(sql.includes("SELECT source_excerpt"))return {rows:[{source_excerpt:"tampered text",source_excerpt_sha256:"0".repeat(64),submitted_by_user_id:"submitter-id"}]};
    if(sql.includes("UPDATE ephemeris_indian_source_imports"))updateCalled=true;
    return {rows:[]};
  }} as never;
  const service=new EphemerisResearchService(database);
  await assert.rejects(()=>service.verifyIndianSourceImport("reviewer-id","00000000-0000-4000-8000-000000000001","Checked the official printed page and exact table heading against the publication."),BadRequestException);
  assert.equal(updateCalled,false);
});


test("prevents the same Super Admin from submitting and verifying an IAE source import", async () => {
  let updateCalled=false;
  const excerpt="Verified source excerpt used by the research fixture for digest validation.";
  const database={query:async(sql:string):Promise<{rows:any[]}>=>{
    if(sql.includes("SELECT source_excerpt"))return {rows:[{source_excerpt:excerpt,source_excerpt_sha256:createHash("sha256").update(excerpt,"utf8").digest("hex"),submitted_by_user_id:"same-admin"}]};
    if(sql.includes("UPDATE ephemeris_indian_source_imports"))updateCalled=true;
    return {rows:[]};
  }} as never;
  const service=new EphemerisResearchService(database);
  await assert.rejects(()=>service.verifyIndianSourceImport("same-admin","00000000-0000-4000-8000-000000000001","Checked the official printed page and exact table heading against the publication."),BadRequestException);
  assert.equal(updateCalled,false);
});


test("rejects UTC-labelled epochs instead of silently treating UTC as UT1", async () => {
  const service=new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(()=>service.fetchJplObservation({
    epochJulianDate:2461041.5,timeScale:"UTC",coordinateOrigin:"geocentric",
    locationReferenceId:"00000000-0000-4000-8000-000000000001",
  }),BadRequestException);
});


test("live Horizons comparisons require UT or TT and reject UTC/TDB labels", async () => {
  const service=new EphemerisResearchService(mockDatabase().database);
  for (const timeScale of ["UTC","TDB"]) {
    await assert.rejects(()=>service.compare("researcher-id",{
      ...valid,jplVersion:"JPL_HORIZONS_CURRENT",timeScale,
      referenceEpoch:"ECLIPTIC_OF_DATE_IAU76_80",
      observations:[
        {...valid.observations[0],version:"JPL_HORIZONS_CURRENT",timeScale,referenceEpoch:"ECLIPTIC_OF_DATE_IAU76_80"},
        {...valid.observations[1],timeScale},
      ],
    }),BadRequestException);
  }
});
