import { readFile } from "node:fs/promises";
import { csvObjects } from "./build-india-birth-place-candidates";

type Summary = {
  rows: number;
  inhabitedRows: number;
  statusCounts: Record<string, number>;
  uniqueVillageCodes: number;
  districts: number;
  subdistricts: number;
  states: Array<{ code: string; name: string }>;
  missingOptionalLocalNames: number;
};

export function inspectRajasthanLgdVillages(rows: Array<Record<string, string>>): Summary {
  if (!rows.length) throw new Error("LGD village CSV contains no data rows.");
  const required = [
    "village_code", "village_name", "subdistrict_code", "subdistrict_name",
    "district_code", "district_name", "state_code", "state_name", "village_status",
  ];
  const villages = new Set<string>();
  const districts = new Map<string, { name: string; stateCode: string; stateName: string }>();
  const subdistricts = new Map<string, { name: string; districtCode: string; stateCode: string }>();
  const states = new Map<string, string>();
  const statusCounts: Record<string, number> = {};
  let inhabitedRows = 0, missingOptionalLocalNames = 0;

  for (const [index, row] of rows.entries()) {
    const context = `LGD row ${index + 2}`;
    for (const field of required) {
      if (!row[field]?.trim()) throw new Error(`${context}: required field "${field}" is empty.`);
    }
    if (row.village_name.trim().length < 2) throw new Error(`${context}: village_name must contain at least 2 characters.`);
    const villageCode = row.village_code.trim();
    for (const [field, value] of [["village_code", villageCode], ["subdistrict_code", row.subdistrict_code.trim()], ["district_code", row.district_code.trim()]] as const) {
      if (!/^\\d+$/.test(value)) throw new Error(`${context}: ${field} must contain only digits.`);
    }
    if (villages.has(villageCode)) throw new Error(`${context}: duplicate village_code "${villageCode}".`);
    villages.add(villageCode);

    const stateCode = row.state_code.trim(), stateName = row.state_name.trim();
    if (stateCode !== "8" || stateName.toLowerCase() !== "rajasthan") {
      throw new Error(`${context}: expected Rajasthan state_code=8 and state_name=Rajasthan.`);
    }
    const priorState = states.get(stateCode);
    if (priorState && priorState !== stateName) throw new Error(`${context}: conflicting state name for code "${stateCode}".`);
    states.set(stateCode, stateName);

    const districtCode = row.district_code.trim();
    const districtValue = { name: row.district_name.trim(), stateCode, stateName };
    const priorDistrict = districts.get(districtCode);
    if (priorDistrict && (priorDistrict.name !== districtValue.name || priorDistrict.stateCode !== stateCode || priorDistrict.stateName !== stateName)) {
      throw new Error(`${context}: conflicting district hierarchy for code "${districtCode}".`);
    }
    districts.set(districtCode, districtValue);

    const subdistrictCode = row.subdistrict_code.trim();
    const subdistrictValue = { name: row.subdistrict_name.trim(), districtCode, stateCode };
    const priorSubdistrict = subdistricts.get(subdistrictCode);
    if (priorSubdistrict && (priorSubdistrict.name !== subdistrictValue.name || priorSubdistrict.districtCode !== districtCode || priorSubdistrict.stateCode !== stateCode)) {
      throw new Error(`${context}: conflicting subdistrict hierarchy for code "${subdistrictCode}".`);
    }
    subdistricts.set(subdistrictCode, subdistrictValue);

    const status = row.village_status.trim();
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    if (status.toLowerCase() !== "inhabitant") {
      throw new Error(`${context}: inhabited builder input must contain only Inhabitant villages; found "${status}".`);
    }
    inhabitedRows++;
    if (!row.village_name_local?.trim()) missingOptionalLocalNames++;
  }

  return {
    rows: rows.length,
    inhabitedRows,
    statusCounts,
    uniqueVillageCodes: villages.size,
    districts: districts.size,
    subdistricts: subdistricts.size,
    states: [...states.entries()].map(([code, name]) => ({ code, name })),
    missingOptionalLocalNames,
  };
}

function arg(name: string): string {
  const index = process.argv.indexOf(name);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing required argument ${name}`);
  return process.argv[index + 1];
}

async function main() {
  const inputPath = arg("--lgd");
  const rows = csvObjects(await readFile(inputPath, "utf8"));
  const summary = inspectRajasthanLgdVillages(rows);
  console.log(JSON.stringify({
    ...summary,
    source: inputPath,
    mode: "read-only preflight; no database connection or writes",
    candidateGeneration: "not performed; GeoNames and reviewed crosswalk are separate required inputs",
  }, null, 2));
}

if (process.argv[1]?.endsWith("preflight-rajasthan-lgd-villages.ts")) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
