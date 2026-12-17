import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { buildCandidates, buildSourceManifest, csvObjects } from "./build-india-birth-place-candidates";

const lgd=[{village_code:"LGD-V1",village_name:"Example",subdistrict_code:"LGD-S1",subdistrict_name:"Tehsil A",district_code:"LGD-D1",district_name:"District A",state_code:"RJ",state_name:"Rajasthan",village_status:"Inhabitant"}];
const geo=["12345\tExample\tExample\t\t26.9\t75.8\tP\tPPL\tIN\t\t24\t001\t\t\t1000\t430\t\tAsia/Kolkata\t2026-01-01"].join("\n");

test("CSV reader rejects empty and duplicate headers before mapping source fields", () => {
 assert.throws(() => csvObjects(`village_code,,district_code
V1,Name,D1`), /empty column header/);
 assert.throws(() => csvObjects(`village_code,VILLAGE_CODE
V1,V2`), /duplicate column headers/);
});

test("CSV reader accepts a UTF-8 BOM and preserves valid named columns", () => {
 const rows = csvObjects(String.fromCharCode(0xfeff) + `village_code,village_name
V1,Example`);
 assert.deepEqual(rows, [{ village_code: "V1", village_name: "Example" }]);
});

test("creates pending candidate only when explicit reviewed LGD crosswalk matches",()=>{
 const result=buildCandidates(lgd,geo,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/1",reviewer_id:"reviewer-1",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"village"}]);
 assert.equal(result.candidates.length,1);
 assert.equal(result.candidates[0].verificationStatus,"pending");
 assert.equal(result.candidates[0].sourceProvider,"geonames");
 assert.equal(result.candidates[0].timeZone,"Asia/Kolkata");
 assert.equal(result.candidates[0].crosswalkReviewerId,"reviewer-1");
 assert.equal(result.candidates[0].crosswalkReviewedAt,"2026-12-12T06:00:00Z");
 assert.equal(result.candidates[0].elevationMeters,430);
 assert.equal(result.candidates[0].administrativeHierarchy[2].code,"LGD-D1");
});

test("rejects crosswalk reviewer IDs that the Admin API would reject",()=>{
 const base={geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/reviewer",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"village"};
 for (const reviewer_id of ["a","   "]) {
  const result=buildCandidates(lgd,geo,[{...base,reviewer_id}]);
  assert.equal(result.candidates.length,0);
  assert.match(result.rejected[0].reason,/reviewer_id|reviewer_id/);
 }
});

test("rejects mismatched subdistrict and does not infer hierarchy",()=>{
 const result=buildCandidates(lgd,geo,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"WRONG",review_reference:"https://review.example/case/1",locality_type:"village"}]);
 assert.equal(result.candidates.length,0);
 assert.match(result.rejected[0].reason,/subdistrict/);
});

test("rejects unknown GeoNames IDs and invalid coordinate values",()=>{
 const badGeo=geo.replace("\t26.9\t75.8\t","\t999\t75.8\t");
 const result=buildCandidates(lgd,badGeo,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/1"},{geoname_id:"99999",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/2",reviewer_id:"reviewer-2",reviewed_at:"2026-12-12T06:01:00Z",locality_type:"village"}]);
 assert.equal(result.candidates.length,0);
 assert.equal(result.rejected.length,2);
});

test("rejects GeoNames features that are not populated places",()=>{
 const nonPlace=geo.replace("\tP\tPPL\tIN\t", "\tH\tLK\tIN\t");
 const result=buildCandidates(lgd,nonPlace,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/1",reviewer_id:"reviewer-1",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"village"}]);
 assert.equal(result.candidates.length,0);
 assert.match(result.rejected[0].reason,/not a populated place/);
});

test("rejects GeoNames administrative-seat feature codes in the village-only pilot",()=>{
 const administrativeSeat=geo.replace("\tPPL\tIN\t", "\tPPLA\tIN\t");
 const result=buildCandidates(lgd,administrativeSeat,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/1",reviewer_id:"reviewer-1",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"village"}]);
 assert.equal(result.candidates.length,0);
 assert.match(result.rejected[0].reason,/feature code/);
});

test("rejects missing coordinates instead of coercing empty strings to zero",()=>{
 const missingLatitude=geo.replace("\t26.9\t75.8\t","\t\t75.8\t");
 const result=buildCandidates(lgd,missingLatitude,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/coordinates",reviewer_id:"reviewer-1",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"village"}]);
 assert.equal(result.candidates.length,0);
 assert.match(result.rejected[0].reason,/missing latitude or longitude/);
});

test("rejects GeoNames candidates when source-backed elevation is absent",()=>{
 const noElevation=geo.replace("\t430\t", "\t\t");
 const result=buildCandidates(lgd,noElevation,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/1",reviewer_id:"reviewer-1",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"village"}]);
 assert.equal(result.candidates.length,0);
 assert.ok(result.rejected[0].reason.startsWith("missing or invalid source-backed elevation"));
});

test("uses GeoNames DEM elevation when explicit elevation is blank",()=>{
 const demGeo=geo.replace("\t430\t\tAsia/Kolkata", "\t\t420\tAsia/Kolkata");
 const result=buildCandidates(lgd,demGeo,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/dem",reviewer_id:"reviewer-dem",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"village"}]);
 assert.equal(result.candidates.length,1);
 assert.equal(result.candidates[0].elevationMeters,420);
});

test("rejects unsupported locality types rather than assigning them to an urban or village hierarchy",()=>{
 const result=buildCandidates(lgd,geo,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/3",reviewer_id:"reviewer-3",reviewed_at:"2026-12-12T06:02:00Z",locality_type:"hamlet"}]);
 assert.equal(result.candidates.length,0);
 assert.match(result.rejected[0].reason,/locality_type must be village, town or city/);
});

test("creates a pending city candidate from an explicit LGD subdistrict crosswalk without village assignment",()=>{
 const result=buildCandidates(lgd,geo,[{geoname_id:"12345",village_code:"",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/city/1",reviewer_id:"reviewer-city",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"city"}]);
 assert.equal(result.candidates.length,1);
 assert.equal(result.candidates[0].localityType,"city");
 assert.equal(result.candidates[0].administrativeHierarchy[1].code,"LGD-S1");
 assert.equal(result.candidates[0].verificationStatus,"pending");
});

test("rejects urban crosswalks that include a village code or unknown tehsil",()=>{
 const withVillage=buildCandidates(lgd,geo,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/city/2",reviewer_id:"reviewer-city",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"town"}]);
 assert.equal(withVillage.candidates.length,0);
 assert.match(withVillage.rejected[0].reason,/must not contain a village_code/);
 const unknownTehsil=buildCandidates(lgd,geo,[{geoname_id:"12345",village_code:"",reviewed_subdistrict_code:"UNKNOWN",review_reference:"https://review.example/city/3",reviewer_id:"reviewer-city",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"town"}]);
 assert.equal(unknownTehsil.candidates.length,0);
 assert.match(unknownTehsil.rejected[0].reason,/subdistrict code not found/);
});

test("rejects timezone labels that are not present in the runtime IANA database",()=>{
 const invalidZone=geo.replace("Asia/Kolkata","Mars/Olympus");
 const result=buildCandidates(lgd,invalidZone,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/4",reviewer_id:"reviewer-4",reviewed_at:"2026-12-12T06:03:00Z",locality_type:"village"}]);
 assert.equal(result.candidates.length,0);
 assert.match(result.rejected[0].reason,/IANA timezone database/);
});

test("rejects a malformed crosswalk row without aborting valid rows in the same batch",()=>{
 const secondGeo=geo+"\n67890\tSecond Example\tSecond Example\t\t26.8\t75.7\tP\tPPL\tIN\t\t24\t001\t\t\t1000\t\t\tAsia/Kolkata\t2026-01-01";
 const result=buildCandidates(lgd,secondGeo,[
  {geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/1",reviewer_id:"reviewer-1",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"village"},
  {geoname_id:"67890",village_code:"LGD-V1",reviewed_subdistrict_code:"",review_reference:"https://review.example/case/2",reviewer_id:"reviewer-2",reviewed_at:"2026-12-12T06:01:00Z",locality_type:"village"}
 ]);
 assert.equal(result.candidates.length,1);
 assert.equal(result.rejected.length,1);
 assert.match(result.rejected[0].reason,/reviewed_subdistrict_code/);
});

test("rejects duplicate LGD village codes instead of silently overwriting hierarchy",()=>{
 assert.throws(()=>buildCandidates([...lgd,{...lgd[0],village_name:"Conflicting"}],geo,[]),/duplicate village_code/);
});


test("rejects duplicate GeoNames IDs in the source extract instead of overwriting a place",()=>{
 assert.throws(()=>buildCandidates(lgd,geo+"\n"+geo,[]),/duplicate place ID/);
});

test("rejects malformed GeoNames rows instead of silently skipping source data",()=>{
 assert.throws(()=>buildCandidates(lgd,geo+"\nbroken\trow",[]),/expected 19/);
});

test("records source URLs, explicit release dates, attribution and SHA-256 checksums", () => {
 const manifest = buildSourceManifest({
  lgdText:"lgd source", geoText:"geonames source", crosswalkText:"geoname_id,village_code\n12345,V1",
  lgdSourceUrl:"https://data.gov.in/catalog/local-government-directory-lgd",
  geoSourceUrl:"https://download.geonames.org/export/dump/IN.zip",
  lgdReleaseDate:"2026-12-01", geoReleaseDate:"2026-12-12",
  generatedAt:"2026-12-12T07:00:00.000Z",
 });
 assert.equal(manifest.sources.lgd.releaseDate,"2026-12-01");
 assert.equal(manifest.sources.lgd.sha256,createHash("sha256").update("lgd source").digest("hex"));
 assert.equal(manifest.sources.geonames.sha256,createHash("sha256").update("geonames source").digest("hex"));
 assert.equal(manifest.sources.crosswalk.sha256,createHash("sha256").update("geoname_id,village_code\n12345,V1").digest("hex"));
 assert.equal(manifest.sources.crosswalk.rowCount,1);
 assert.match(manifest.attribution.geonames,/CC BY 4.0/);
});
test("rejects invalid release dates and non-HTTPS source URLs", () => {
 const base = {lgdText:"a",geoText:"b",crosswalkText:"geoname_id\n",lgdSourceUrl:"https://example.org/lgd",geoSourceUrl:"https://example.org/geo",lgdReleaseDate:"2026-12-01",geoReleaseDate:"2026-12-02"};
 assert.throws(()=>buildSourceManifest({...base,lgdReleaseDate:"unknown"}),/valid YYYY-MM-DD/);
 assert.throws(()=>buildSourceManifest({...base,geoSourceUrl:"http://example.org/geo"}),/HTTPS/);
});

test("rejects malformed manifest generation timestamps", () => {
 const base = {lgdText:"a",geoText:"b",crosswalkText:"geoname_id,village_code\n12345,V1",lgdSourceUrl:"https://example.org/lgd",geoSourceUrl:"https://example.org/geo",lgdReleaseDate:"2026-12-01",geoReleaseDate:"2026-12-02"};
 for (const generatedAt of ["yesterday", "2026-12-12T07:00:00", "2026-02-30T07:00:00Z", "2026-12-12T07:00:00+14:30"]) {
  assert.throws(()=>buildSourceManifest({...base,generatedAt}),/generatedAt must be a valid ISO-8601 timestamp/);
 }
 assert.doesNotThrow(()=>buildSourceManifest({...base,generatedAt:"2026-12-12T07:00:00+14:00"}));
});

test("rejects invalid calendar dates and timestamps without seconds or timezone",()=>{
 const base={geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/time",reviewer_id:"reviewer-1",locality_type:"village"};
 for (const reviewed_at of ["2026-02-30T06:00:00Z","2026-12-12T06:00Z","2026-12-12T06:00:00"]) {
  const result=buildCandidates(lgd,geo,[{...base,reviewed_at}]);
  assert.equal(result.candidates.length,0);
  assert.match(result.rejected[0].reason,/valid ISO-8601 timestamp/);
 }
});

test("rejects crosswalk review timestamps beyond the ISO-8601 maximum timezone offset",()=>{
 const base={geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/offset",reviewer_id:"reviewer-1",locality_type:"village"};
 for (const reviewed_at of ["2026-12-12T06:00:00+14:01","2026-12-12T06:00:00+14:30","2026-12-12T06:00:00-14:01"]) {
  const result=buildCandidates(lgd,geo,[{...base,reviewed_at}]);
  assert.equal(result.candidates.length,0);
  assert.match(result.rejected[0].reason,/valid ISO-8601 timestamp/);
 }
 const valid=buildCandidates(lgd,geo,[{...base,reviewed_at:"2026-12-12T06:00:00+14:00"}]);
 assert.equal(valid.candidates.length,1);
});

test("rejects a second GeoNames place mapped to the same LGD village code",()=>{
 const secondGeo=geo+"\n67890\tAnother Example\tAnother Example\t\t26.8\t75.7\tP\tPPL\tIN\t\t24\t001\t\t\t1000\t430\t\tAsia/Kolkata\t2026-01-01";
 const base={village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/duplicate-village",reviewer_id:"reviewer-1",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"village"};
 const result=buildCandidates(lgd,secondGeo,[{...base,geoname_id:"12345"},{...base,geoname_id:"67890"}]);
 assert.equal(result.candidates.length,1);
 assert.equal(result.rejected.length,1);
 assert.match(result.rejected[0].reason,/duplicate LGD village code/);
});

test("rejects a crosswalk for a village not marked Inhabitant in LGD",()=>{
 const uninhabited=[{...lgd[0],village_status:"Uninhabited"}];
 const result=buildCandidates(uninhabited,geo,[{geoname_id:"12345",village_code:"LGD-V1",reviewed_subdistrict_code:"LGD-S1",review_reference:"https://review.example/case/uninhabited",reviewer_id:"reviewer-1",reviewed_at:"2026-12-12T06:00:00Z",locality_type:"village"}]);
 assert.equal(result.candidates.length,0);
 assert.match(result.rejected[0].reason,/not marked Inhabitant/);
});

test("rejects LGD district codes with conflicting parent state hierarchy",()=>{
 const conflicting=[...lgd,{...lgd[0],village_code:"LGD-V2",district_name:"Other District",subdistrict_code:"LGD-S2",subdistrict_name:"Tehsil B"}];
 assert.throws(()=>buildCandidates(conflicting,geo,[]),/conflicting name or state hierarchy/);
});
