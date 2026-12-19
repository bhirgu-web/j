import test from "node:test";
import assert from "node:assert/strict";
import { validateSourceRecord } from "./import-location-source-records";

const base = {
  sourceProvider:"lgd", sourceDataset:"LGD_Rajasthan", sourceVersion:"2026-12-17",
  sourceRecordId:"80125", entityLevel:"village", name:"Watika", stateCode:"08",
  districtCode:"district-1", subdistrictCode:"subdistrict-1", villageCode:"80125",
};

test("accepts LGD administrative identity without coordinates",()=>{
  const record=validateSourceRecord(base);
  assert.equal(record.latitude,null);
  assert.equal(record.longitude,null);
  assert.equal(record.name,"Watika");
});

test("accepts a source record with an explicit coordinate role",()=>{
  const record=validateSourceRecord({...base,latitude:26.7,longitude:75.8,coordinateRole:"settlement_centre",coordinateCrs:"EPSG:4326"});
  assert.equal(record.coordinateRole,"settlement_centre");
});

test("rejects half coordinates and invalid coordinate bounds",()=>{
  assert.throws(()=>validateSourceRecord({...base,latitude:26.7}),/both be present/);
  assert.throws(()=>validateSourceRecord({...base,latitude:91,longitude:75}),/latitude is outside/);
});

test("rejects a polygon centroid as an implicit coordinate when no point is present",()=>{
  assert.throws(()=>validateSourceRecord({...base,coordinateRole:"polygon_centroid"}),/cannot be set without coordinates/);
});

test("rejects unsupported providers and missing native source identity",()=>{
  assert.throws(()=>validateSourceRecord({...base,sourceProvider:"osm"}),/must be lgd or survey_of_india/);
  assert.throws(()=>validateSourceRecord({...base,sourceRecordId:""}),/sourceRecordId/);
});


test("accepts entity-level namespaced LGD source IDs while preserving native village code",()=>{
  const record=validateSourceRecord({
    ...base,
    sourceRecordId:"village:80125",
    parentSourceRecordId:"subdistrict:607",
    villageCode:"80125",
    rawRecord:{source_native_record_id:"80125"},
  });
  assert.equal(record.sourceRecordId,"village:80125");
  assert.equal(record.parentSourceRecordId,"subdistrict:607");
  assert.equal(record.villageCode,"80125");
  assert.equal(record.rawRecord?.source_native_record_id,"80125");
});


test("wraps the full source import in one transaction and commits on success", async () => {
  const statements:string[]=[];
  const client={query:async(sql:string)=>{statements.push(sql);return {rows:[]};}};
  const result=await (async()=>{
    const {withImportTransaction}=await import("./import-location-source-records");
    return withImportTransaction(client,async()=>{statements.push("IMPORT_ROWS");return 53072;});
  })();
  assert.equal(result,53072);
  assert.deepEqual(statements,["BEGIN","IMPORT_ROWS","COMMIT"]);
});

test("rolls back all source rows when any import operation fails", async () => {
  const statements:string[]=[];
  const client={query:async(sql:string)=>{statements.push(sql);return {rows:[]};}};
  const {withImportTransaction}=await import("./import-location-source-records");
  await assert.rejects(
    withImportTransaction(client,async()=>{statements.push("INSERT_ROW_1","INSERT_ROW_2");throw new Error("simulated insert failure");}),
    /simulated insert failure/,
  );
  assert.deepEqual(statements,["BEGIN","INSERT_ROW_1","INSERT_ROW_2","ROLLBACK"]);
});
