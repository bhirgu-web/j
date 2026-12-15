import { strict as assert } from "node:assert";
import { test } from "node:test";
import { parseLgdVillageCsv, summarizeLgdVillageRows, validateLgdVillageHierarchy } from "./lgd-village-csv";
const builderHeader = "village_code,village_name,subdistrict_code,subdistrict_name,district_code,district_name,state_code,state_name,village_name_local,village_status,village_version";
const rawHeader = "district_code,district_name,subdistrict_code,subdistrict_name,village_code,village_version,village_name,village_name_local,village_status,census_2001_code,census_2011_code,remark";

test("parses builder CSV and retains Hindi/local names", () => {
  const rows = parseLgdVillageCsv(builderHeader + '\n80387,Achrol,547,Amber,102,Jaipur,8,Rajasthan,आछरोल,Inhabitant,1');
  assert.equal(rows.length,1); assert.equal(rows[0].villageCode,"80387");
  assert.equal(rows[0].villageNameLocal,"आछरोल"); assert.equal(rows[0].stateCode,"8");
});
test("parses raw normalized CSV with trusted state context and preserves statuses", () => {
  const csv = rawHeader + '\r\n86,Ajmer,607,Ajmer,946426,1,Aagla Kankar,आगला कांकड,Inhabitant,,,\r\n86,Ajmer,607,Ajmer,946427,1,Empty Village,,Un-Inhabitant,,,';
  const rows = parseLgdVillageCsv(csv, { stateCode: "8", stateName: "Rajasthan" });
  assert.equal(rows.length, 2); assert.equal(rows[0].stateName, "Rajasthan");
  assert.equal(rows[1].villageStatus, "Un-Inhabitant");
});
test("strips a UTF-8 BOM and parses LF input", () => {
  const csv = "\uFEFF" + builderHeader + '\n1,Achrol,2,Amber,3,Jaipur,8,Rajasthan,,Inhabitant,1\n';
  assert.equal(parseLgdVillageCsv(csv)[0].villageCode, "1");
});
test("supports quoted commas and escaped quotes", () => {
  const rows = parseLgdVillageCsv(builderHeader + '\n1,"A, ""B""",2,Tehsil,3,District,8,Rajasthan,,Inhabitant,1');
  assert.equal(rows[0].villageName,'A, "B"');
});
test("rejects missing headers, missing state context, invalid status and duplicate identities", () => {
  assert.throws(() => parseLgdVillageCsv("village_code,village_name\n1,A"), /missing required column/);
  assert.throws(() => parseLgdVillageCsv(rawHeader + '\n86,Ajmer,607,Ajmer,1,1,A,,Inhabitant,,,'), /trusted stateCode/);
  assert.throws(() => parseLgdVillageCsv(builderHeader + '\n1,A,2,T,3,D,8,Rajasthan,,Unknown,1'), /unsupported village status/);
  assert.throws(() => parseLgdVillageCsv(builderHeader + '\n1,A,2,T,3,D,8,Rajasthan,,Inhabitant,1\n1,B,2,T,3,D,8,Rajasthan,,Inhabitant,1'), /duplicate LGD village identity/);
});
test("supports quoted multiline names and rejects malformed quote placement", () => {
  const rows = parseLgdVillageCsv(builderHeader + '\n1,"Village\nName",2,Tehsil,3,District,8,Rajasthan,,Inhabitant,1');
  assert.equal(rows[0].villageName, "Village\nName");
  assert.throws(() => parseLgdVillageCsv(builderHeader + '\n1,Vi"llage,2,Tehsil,3,District,8,Rajasthan,,Inhabitant,1'), /Malformed CSV/);
  assert.throws(() => parseLgdVillageCsv(builderHeader + '\n1,"Village"x,2,Tehsil,3,District,8,Rajasthan,,Inhabitant,1'), /Malformed CSV/);
});
test("rejects conflicting district names and subdistrict parent mappings", () => {
  const conflictingDistrict = builderHeader + '\n1,A,2,Tehsil,3,Jaipur,8,Rajasthan,,Inhabitant,1\n2,B,4,Tehsil,3,Jaipur Rural,8,Rajasthan,,Inhabitant,1';
  const districtRows = parseLgdVillageCsv(conflictingDistrict);
  assert.throws(() => validateLgdVillageHierarchy(districtRows), /district 3 has conflicting names/);
  const conflictingParent = builderHeader + '\n1,A,2,Tehsil,3,Jaipur,8,Rajasthan,,Inhabitant,1\n2,B,2,Other Tehsil,4,Ajmer,8,Rajasthan,,Inhabitant,1';
  const subdistrictRows = parseLgdVillageCsv(conflictingParent);
  assert.throws(() => validateLgdVillageHierarchy(subdistrictRows), /subdistrict 2 has conflicting parent or name/);
});

test("summarizes LGD dataset coverage using state-scoped district and subdistrict identities", () => {
  const rows = parseLgdVillageCsv(builderHeader + "\\n1,A,2,Amber,3,Jaipur,8,Rajasthan,आ,Inhabitant,1\\n2,B,2,Amber,3,Jaipur,8,Rajasthan,,Un-Inhabitant,1\\n3,C,4,Ajmer,5,Ajmer,8,Rajasthan,सी,Forest,1");
  const summary = summarizeLgdVillageRows(rows);
  assert.equal(summary.rows, 3);
  assert.equal(summary.districts, 2);
  assert.equal(summary.subdistricts, 2);
  assert.equal(summary.localNameRows, 2);
  assert.equal(summary.localNameCoveragePercent, 66.67);
  assert.deepEqual(summary.counts, { Inhabitant: 1, "Un-Inhabitant": 1, Forest: 1 });
});

test("rejects an empty LGD dataset summary", () => {
  assert.throws(() => summarizeLgdVillageRows([]), /empty LGD village dataset/);
});
