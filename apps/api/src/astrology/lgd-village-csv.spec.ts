import { strict as assert } from "node:assert";
import { test } from "node:test";
import { parseLgdVillageCsv } from "./lgd-village-csv";
const header = "village_code,village_name,subdistrict_code,subdistrict_name,district_code,district_name,state_code,state_name,village_name_local,village_status,village_version";
test("parses Rajasthan LGD builder CSV and retains Hindi/local names", () => {
  const rows = parseLgdVillageCsv(header + '\n80387,Achrol,547,Amber,102,Jaipur,8,Rajasthan,आछरोल,Inhabitant,1');
  assert.equal(rows.length,1); assert.equal(rows[0].villageCode,"80387");
  assert.equal(rows[0].villageNameLocal,"आछरोल"); assert.equal(rows[0].stateCode,"8");
});
test("supports quoted commas and escaped quotes", () => {
  const rows = parseLgdVillageCsv(header + '\n1,"A, ""B""",2,Tehsil,3,District,8,Rajasthan,,Inhabitant,1');
  assert.equal(rows[0].villageName,'A, "B"');
});
test("rejects missing headers, invalid status and duplicate LGD identities", () => {
  assert.throws(() => parseLgdVillageCsv("village_code,village_name\n1,A"), /missing required column/);
  assert.throws(() => parseLgdVillageCsv(header + '\n1,A,2,T,3,D,8,Rajasthan,,Unknown,1'), /unsupported village status/);
  assert.throws(() => parseLgdVillageCsv(header + '\n1,A,2,T,3,D,8,Rajasthan,,Inhabitant,1\n1,B,2,T,3,D,8,Rajasthan,,Inhabitant,1'), /duplicate LGD village identity/);
});
