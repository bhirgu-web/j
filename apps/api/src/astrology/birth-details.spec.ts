import { strict as assert } from "node:assert";
import { test } from "node:test";
import { validateBirthDetails } from "./birth-details";

const valid={
  localDate:"1990-05-20",localTime:"14:35",timeZone:"Asia/Kolkata",
  placeLabel:"Jaipur, Rajasthan, India",latitude:26.9124,longitude:75.7873,
  elevationMeters:430,placeSource:"geocoder_selected_result",sourceReference:"provider:place-id:jaipur"
} as const;

test("validates and normalizes complete birth date, time and selected place provenance",()=>{
  const result=validateBirthDetails(valid);
  assert.equal(result.utcInstant,"1990-05-20T09:05:00.000Z");
  assert.equal(result.placeLabel,"Jaipur, Rajasthan, India");
  assert.equal(result.latitude,26.9124);
  assert.equal(result.placeSource,"geocoder_selected_result");
});

test("rejects missing or out-of-range coordinates and unrecorded place source",()=>{
  assert.throws(()=>validateBirthDetails({...valid,latitude:91}),/Latitude/);
  assert.throws(()=>validateBirthDetails({...valid,longitude:181}),/Longitude/);
  assert.throws(()=>validateBirthDetails({...valid,elevationMeters:9500}),/Elevation/);
  assert.throws(()=>validateBirthDetails({...valid,placeSource:"unknown"}),/source/);
  assert.throws(()=>validateBirthDetails({...valid,sourceReference:""}),/reference/);
});
