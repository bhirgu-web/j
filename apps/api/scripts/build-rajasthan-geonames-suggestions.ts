import { readFile, writeFile } from "node:fs/promises";
import { csvObjects } from "./build-india-birth-place-candidates";
import { inspectRajasthanLgdVillages } from "./preflight-rajasthan-lgd-villages";

type LgdVillage = Record<string, string>;
type GeoPlace = {
  id: string; name: string; asciiName: string; alternateNames: string[];
  latitude: string; longitude: string; featureClass: string; featureCode: string;
  countryCode: string; admin1: string; admin2: string; population: string;
  elevation: string; dem: string; timeZone: string;
};

const outputColumns = [
  "match_status", "suggested_geoname_id", "matched_name_field", "geonames_name",
  "geonames_ascii_name", "feature_code", "latitude", "longitude", "elevation",
  "dem_elevation", "timezone", "population", "geonames_admin1_context",
  "geonames_admin2_context", "lgd_village_code", "lgd_village_name",
  "lgd_subdistrict_code", "lgd_subdistrict_name", "lgd_district_code",
  "lgd_district_name", "lgd_state_code", "lgd_state_name",
] as const;

type OutputColumn = typeof outputColumns[number];

function normalizeName(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("en")
    .replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

function parseGeoNames(text: string): GeoPlace[] {
  const places: GeoPlace[] = [];
  const seen = new Set<string>();
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const f = line.split("\t");
    if (f.length !== 19) throw new Error(\`GeoNames row \${index + 1} has \${f.length} columns; expected 19.\`);
    const id = f[0].trim();
    if (!/^\d+$/.test(id)) throw new Error(\`GeoNames row \${index + 1} has an invalid numeric ID.\`);
    if (seen.has(id)) throw new Error(\`GeoNames extract contains duplicate ID "\${id}".\`);
    seen.add(id);
    if (f[8] !== "IN" || f[6] !== "P" || !["PPL", "PPLL"].includes(f[7])) continue;
    places.push({
      id, name: f[1], asciiName: f[2], alternateNames: f[3] ? f[3].split(",").filter(Boolean) : [],
      latitude: f[4], longitude: f[5], featureClass: f[6], featureCode: f[7],
      countryCode: f[8], admin1: f[10], admin2: f[11], population: f[14],
      elevation: f[15], dem: f[16], timeZone: f[17],
    });
  }
  return places;
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? \`"\${value.replace(/"/g, '""')}"\` : value;
}

export function buildRajasthanGeoNamesSuggestions(lgdRows: LgdVillage[], geoText: string): {
  csv: string; summary: { villages: number; withOneCandidate: number; withMultipleCandidates: number; withoutCandidates: number; suggestions: number };
} {
  inspectRajasthanLgdVillages(lgdRows);
  const places = parseGeoNames(geoText);
  const index = new Map<string, Array<{ place: GeoPlace; field: string }>>();
  for (const place of places) {
    const values: Array<[string, string]> = [["name", place.name], ["asciiName", place.asciiName],
      ...place.alternateNames.map((name) => ["alternateName", name] as [string, string])];
    const seenKeys = new Set<string>();
    for (const [field, raw] of values) {
      const key = normalizeName(raw);
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);
      const entries = index.get(key) ?? [];
      entries.push({ place, field });
      index.set(key, entries);
    }
  }

  const lines = [outputColumns.join(",")];
  let withOneCandidate = 0, withMultipleCandidates = 0, withoutCandidates = 0, suggestions = 0;
  for (const village of lgdRows) {
    const key = normalizeName(village.village_name);
    const matches = (index.get(key) ?? []).filter((entry, i, all) =>
      all.findIndex((candidate) => candidate.place.id === entry.place.id) === i);
    const status = matches.length === 0 ? "no_exact_name_candidate"
      : matches.length === 1 ? "one_exact_name_candidate_needs_review"
      : "multiple_exact_name_candidates_needs_review";
    if (matches.length === 0) withoutCandidates++;
    else if (matches.length === 1) withOneCandidate++;
    else withMultipleCandidates++;
    const rows = matches.length ? matches : [null];
    for (const match of rows) {
      const p = match?.place;
      const values: Record<OutputColumn, string> = {
        match_status: status,
        suggested_geoname_id: p?.id ?? "",
        matched_name_field: match?.field ?? "",
        geonames_name: p?.name ?? "",
        geonames_ascii_name: p?.asciiName ?? "",
        feature_code: p?.featureCode ?? "",
        latitude: p?.latitude ?? "",
        longitude: p?.longitude ?? "",
        elevation: p?.elevation ?? "",
        dem_elevation: p?.dem ?? "",
        timezone: p?.timeZone ?? "",
        population: p?.population ?? "",
        geonames_admin1_context: p?.admin1 ?? "",
        geonames_admin2_context: p?.admin2 ?? "",
        lgd_village_code: village.village_code,
        lgd_village_name: village.village_name,
        lgd_subdistrict_code: village.subdistrict_code,
        lgd_subdistrict_name: village.subdistrict_name,
        lgd_district_code: village.district_code,
        lgd_district_name: village.district_name,
        lgd_state_code: village.state_code,
        lgd_state_name: village.state_name,
      };
      lines.push(outputColumns.map((column) => csvCell(values[column])).join(","));
      if (p) suggestions++;
    }
  }
  return {
    csv: lines.join("\n") + "\n",
    summary: { villages: lgdRows.length, withOneCandidate, withMultipleCandidates, withoutCandidates, suggestions },
  };
}

function arg(name: string): string {
  const index = process.argv.indexOf(name);
  if (index < 0 || !process.argv[index + 1]) throw new Error(\`Missing required argument \${name}\`);
  return process.argv[index + 1];
}

async function main() {
  const lgdPath = arg("--lgd"), geoPath = arg("--geonames"), outPath = arg("--out");
  const [lgdText, geoText] = await Promise.all([readFile(lgdPath, "utf8"), readFile(geoPath, "utf8")]);
  const result = buildRajasthanGeoNamesSuggestions(csvObjects(lgdText), geoText);
  await writeFile(outPath, result.csv, "utf8");
  console.log(JSON.stringify({ ...result.summary, output: outPath, mode: "exact-name suggestions only; no crosswalk approval, candidate creation, database connection or writes" }, null, 2));
}

if (process.argv[1]?.endsWith("build-rajasthan-geonames-suggestions.ts")) {
  main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
}
