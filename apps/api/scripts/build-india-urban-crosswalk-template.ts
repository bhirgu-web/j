import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const columns = [
  "geoname_id", "village_code", "reviewed_subdistrict_code", "review_reference",
  "reviewer_id", "reviewed_at", "locality_type", "geoname_name", "feature_code",
  "country_code", "admin1_code", "admin2_code",
] as const;
const allowedFeatureCodes = new Set(["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC"]);

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function buildIndiaUrbanCrosswalkTemplate(geoText: string): { csv: string; rows: number } {
  const seen = new Set<string>();
  const lines = [columns.join(",")];
  let rows = 0;
  for (const [index, line] of geoText.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const fields = line.split("\t");
    if (fields.length !== 19) throw new Error(`GeoNames row ${index + 1} has ${fields.length} columns; expected 19.`);
    const id = fields[0].trim();
    if (!/^\d+$/.test(id)) throw new Error(`GeoNames row ${index + 1} has an invalid numeric place ID.`);
    if (seen.has(id)) throw new Error(`GeoNames extract contains duplicate place ID "${id}".`);
    seen.add(id);
    if (fields[6] !== "P" || fields[8] !== "IN" || !allowedFeatureCodes.has(fields[7])) continue;
    const name = fields[1].trim();
    if (name.length < 2) continue;
    const values: Record<(typeof columns)[number], string> = {
      geoname_id: id,
      village_code: "",
      reviewed_subdistrict_code: "",
      review_reference: "",
      reviewer_id: "",
      reviewed_at: "",
      locality_type: "",
      geoname_name: name,
      feature_code: fields[7],
      country_code: fields[8],
      admin1_code: fields[10].trim(),
      admin2_code: fields[11].trim(),
    };
    lines.push(columns.map((column) => csvCell(values[column])).join(","));
    rows++;
  }
  if (!rows) throw new Error("GeoNames extract contains no eligible India populated-place rows.");
  return { csv: lines.join("\n") + "\n", rows };
}

function arg(name: string): string {
  const index = process.argv.indexOf(name);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing required argument ${name}`);
  return process.argv[index + 1];
}

export function buildUrbanCrosswalkManifest(input: {
  geoText: string; sourceUrl: string; releaseDate: string; generatedAt?: string;
}): { generatedAt: string; sourceUrl: string; releaseDate: string; sha256: string; rows: number; attribution: string } {
  let source: URL;
  try { source = new URL(input.sourceUrl); } catch { throw new Error("--source-url must be a valid HTTPS URL."); }
  if (source.protocol !== "https:") throw new Error("--source-url must use HTTPS.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.releaseDate)
    || !Number.isFinite(Date.parse(input.releaseDate + "T00:00:00Z"))
    || new Date(input.releaseDate + "T00:00:00Z").toISOString().slice(0, 10) !== input.releaseDate) {
    throw new Error("--release-date must be a valid YYYY-MM-DD date.");
  }
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const timestamp = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.exec(generatedAt);
  const timestampDate = timestamp ? new Date(Date.UTC(Number(timestamp[1]), Number(timestamp[2]) - 1, Number(timestamp[3]))) : null;
  if (!timestamp || !timestampDate
    || timestampDate.toISOString().slice(0, 10) !== `${timestamp[1]}-${timestamp[2]}-${timestamp[3]}`
    || !Number.isFinite(Date.parse(generatedAt))) {
    throw new Error("generatedAt must be a valid ISO-8601 timestamp with seconds and timezone.");
  }
  const template = buildIndiaUrbanCrosswalkTemplate(input.geoText);
  return {
    generatedAt,
    sourceUrl: source.toString(),
    releaseDate: input.releaseDate,
    sha256: createHash("sha256").update(input.geoText, "utf8").digest("hex"),
    rows: template.rows,
    attribution: "GeoNames geographical database; CC BY 4.0 attribution required (https://www.geonames.org/)",
  };
}

async function main() {
  const input = arg("--geonames");
  const output = arg("--out");
  const sourceUrl = arg("--source-url");
  const releaseDate = arg("--release-date");
  const geoText = await readFile(input, "utf8");
  const result = buildIndiaUrbanCrosswalkTemplate(geoText);
  const manifest = buildUrbanCrosswalkManifest({ geoText, sourceUrl, releaseDate });
  await writeFile(output, result.csv, "utf8");
  const manifestPath = output + ".manifest.json";
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(JSON.stringify({
    rows: result.rows,
    output,
    manifest: manifestPath,
    sourceSha256: manifest.sha256,
    reviewFieldsLeftBlank: ["village_code", "reviewed_subdistrict_code", "review_reference", "reviewer_id", "reviewed_at", "locality_type"],
    mode: "human review template only; no LGD matching, locality classification, candidate creation, database connection or writes",
  }, null, 2));
}

if (process.argv[1]?.endsWith("build-india-urban-crosswalk-template.ts")) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
