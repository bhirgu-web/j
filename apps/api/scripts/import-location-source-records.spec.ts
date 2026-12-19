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
