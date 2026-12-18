import { readFile, writeFile } from "node:fs/promises";
import { csvObjects } from "./build-india-birth-place-candidates";
import { inspectRajasthanLgdVillages } from "./preflight-rajasthan-lgd-villages";

const columns = [
  "geoname_id", "village_code", "reviewed_subdistrict_code", "review_reference",
  "reviewer_id", "reviewed_at", "locality_type", "lgd_village_name",
  "lgd_subdistrict_code", "lgd_subdistrict_name", "lgd_district_code",
  "lgd_district_name", "lgd_state_code", "lgd_state_name",
] as const;

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function buildRajasthanVillageCrosswalkTemplate(rows: Array<Record<string, string>>): string {
  inspectRajasthanLgdVillages(rows);
  const lines = [columns.join(",")];
  for (const row of rows) {
    const values: Record<(typeof columns)[number], string> = {
      geoname_id: "",
      village_code: row.village_code.trim(),
      reviewed_subdistrict_code: "",
      review_reference: "",
      reviewer_id: "",
      reviewed_at: "",
      locality_type: "village",
      lgd_village_name: row.village_name.trim(),
      lgd_subdistrict_code: row.subdistrict_code.trim(),
      lgd_subdistrict_name: row.subdistrict_name.trim(),
      lgd_district_code: row.district_code.trim(),
      lgd_district_name: row.district_name.trim(),
      lgd_state_code: row.state_code.trim(),
      lgd_state_name: row.state_name.trim(),
    };
    lines.push(columns.map((column) => csvCell(values[column])).join(","));
  }
  return lines.join("\n") + "\n";
}

function arg(name: string): string {
  const index = process.argv.indexOf(name);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing required argument ${name}`);
  return process.argv[index + 1];
}

async function main() {
  const input = arg("--lgd");
  const output = arg("--out");
  const rows = csvObjects(await readFile(input, "utf8"));
  const csv = buildRajasthanVillageCrosswalkTemplate(rows);
  await writeFile(output, csv, "utf8");
  console.log(JSON.stringify({
    rows: rows.length,
    output,
    reviewFieldsLeftBlank: ["geoname_id", "reviewed_subdistrict_code", "review_reference", "reviewer_id", "reviewed_at"],
    mode: "review template only; no GeoNames matching, candidate creation, database connection or writes",
  }, null, 2));
}

if (process.argv[1]?.endsWith("build-rajasthan-village-crosswalk-template.ts")) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
