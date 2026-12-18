import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Pool } from "pg";
import { parseGeoNamesIdAllowlist } from "./geonames-id-allowlist";
import { classifyGeoNamesLocalityType } from "./geonames-locality";
import { assertGeoNamesApplySafety, assertGeoNamesStagingDatabaseIdentity } from "./geonames-apply-safety";

type GeoRow = string[];
type AdminRecord = { name: string; geonameId: string };
type AdminMaps = {
  states: Map<string, AdminRecord>;
  districts: Map<string, AdminRecord>;
  subdistricts: Map<string, AdminRecord>;
};

const FEATURE_CODES = new Set(["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC", "PPLG", "PPLL"]);
const COUNTRY_NAME = "India";
const COUNTRY_CODE = "IN";
const BATCH_SIZE = 200;

function key(...parts: string[]): string {
  return parts.join(".");
}

function safeName(row: GeoRow): string {
  return (row[2] || row[1] || "").trim();
}

async function sha256File(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

function finiteNumber(value: string | undefined, fallback?: number): number | undefined {
  if (!value?.trim()) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0);
    return true;
  } catch {
    return false;
  }
}

async function forEachGeoNamesRow(filePath: string, visit: (row: GeoRow) => void | Promise<void>) {
  const input = createInterface({ input: createReadStream(filePath, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const line of input) {
    const row = line.split("\t");
    if (row.length === 19) await visit(row);
  }
}

async function loadAdminMaps(filePath: string): Promise<AdminMaps> {
  const states = new Map<string, AdminRecord>();
  const districts = new Map<string, AdminRecord>();
  const subdistricts = new Map<string, AdminRecord>();
  await forEachGeoNamesRow(filePath, (row) => {
    if (row[8] !== COUNTRY_CODE || row[6] !== "A") return;
    const name = safeName(row);
    if (!name) return;
    const record = { name, geonameId: row[0] };
    if (row[7] === "ADM1" && row[10]) states.set(row[10], record);
    if (row[7] === "ADM2" && row[10] && row[11]) districts.set(key(row[10], row[11]), record);
    if (row[7] === "ADM3" && row[10] && row[11] && row[12]) {
      subdistricts.set(key(row[10], row[11], row[12]), record);
    }
  });
  return { states, districts, subdistricts };
}

function buildCandidate(row: GeoRow, maps: AdminMaps, geoNamesAdmin1Code: string | undefined, featureCodes: Set<string>) {
  const [geonameId, originalName, asciiName, , latText, lonText, featureClass, featureCode,
    countryCode, , admin1, admin2, admin3, , , elevationText, , timeZone] = row;
  if (countryCode !== COUNTRY_CODE || featureClass !== "P" || !featureCodes.has(featureCode)) return null;
  if (geoNamesAdmin1Code && admin1 !== geoNamesAdmin1Code) return null;
  if (!admin1 || !admin2 || !admin3) return null;

  const state = maps.states.get(admin1);
  const district = maps.districts.get(key(admin1, admin2));
  const subdistrict = maps.subdistricts.get(key(admin1, admin2, admin3));
  const localityName = (asciiName || originalName || "").trim();
  const latitude = finiteNumber(latText);
  const longitude = finiteNumber(lonText);
  const elevationMeters = finiteNumber(elevationText, 0);
  if (!state || !district || !subdistrict || !localityName || localityName.length < 2 ||
      localityName.length > 120 || subdistrict.name.length < 2 || subdistrict.name.length > 120 ||
      latitude === undefined || latitude < -90 || latitude > 90 ||
      longitude === undefined || longitude < -180 || longitude > 180 ||
      elevationMeters === undefined || !timeZone?.trim() || !isValidTimeZone(timeZone.trim())) return null;

  const hierarchy = [
    { level: "locality", name: localityName, code: geonameId },
    { level: "subdistrict", name: subdistrict.name, code: subdistrict.geonameId },
    { level: "district", name: district.name, code: district.geonameId },
    { level: "state", name: state.name, code: state.geonameId },
    { level: "country", name: COUNTRY_NAME, code: COUNTRY_CODE },
  ];

  return {
    localityName,
    localityType: classifyGeoNamesLocalityType(featureCode),
    subdistrictName: subdistrict.name,
    districtName: district.name,
    stateProvinceName: state.name,
    countryName: COUNTRY_NAME,
    countryCode: COUNTRY_CODE,
    administrativeHierarchy: JSON.stringify(hierarchy),
    latitude,
    longitude,
    elevationMeters,
    timeZone: timeZone.trim(),
    sourceProvider: "geonames",
    sourcePlaceId: geonameId,
    sourceEvidenceUrl: `https://www.geonames.org/${geonameId}/`,
    verificationStatus: "pending",
  };
}

async function main() {
  const inputArg = process.argv.find((arg) => arg.startsWith("--input="));
  const inputPath = inputArg?.slice("--input=".length) || process.argv[2];
  const apply = process.argv.includes("--apply");
  const stateArg = process.argv.find((arg) => arg.startsWith("--geonames-admin1-code="));
  const geoNamesAdmin1Code = stateArg?.slice("--geonames-admin1-code=".length);
  const featureArg = process.argv.find((arg) => arg.startsWith("--feature-codes="));
  const featureCodeValue = featureArg === undefined ? [...FEATURE_CODES].join(",") : featureArg.slice("--feature-codes=".length);
  const featureCodes = new Set(featureCodeValue.split(",").map((code) => code.trim()).filter(Boolean));
  const allowlistArg = process.argv.find((arg) => arg.startsWith("--geonames-id-allowlist="));
  const allowlistPath = allowlistArg?.slice("--geonames-id-allowlist=".length);
  const allowlistContent = allowlistPath ? await readFile(allowlistPath) : null;
  const allowlistedIds = allowlistContent ? parseGeoNamesIdAllowlist(allowlistContent.toString("utf8")) : null;
  if (geoNamesAdmin1Code && !/^[0-9]{2}$/.test(geoNamesAdmin1Code)) throw new Error("--geonames-admin1-code must be a two-digit GeoNames ADM1 code, not an LGD state code.");
  if (featureCodes.size === 0 || [...featureCodes].some((code) => !FEATURE_CODES.has(code))) {
    throw new Error(`Unsupported feature code. Allowed values: ${[...FEATURE_CODES].join(",")}.`);
  }
  if (!inputPath || inputPath.startsWith("--")) {
    throw new Error("Usage: pnpm --filter @karma-phal/api locations:import:geonames -- --input=/absolute/path/IN.txt [--geonames-admin1-code=NN] [--feature-codes=PPLA,PPLA2,...] [--geonames-id-allowlist=/absolute/path/ids.txt] [--apply]");
  }

  if (apply && (!geoNamesAdmin1Code || !/^[0-9]{2}$/.test(geoNamesAdmin1Code) || !featureArg || !allowlistedIds)) {
    throw new Error("--apply requires --geonames-admin1-code=NN, --feature-codes=..., and --geonames-id-allowlist=/absolute/path/ids.txt.");
  }
  if (apply) {
    assertGeoNamesApplySafety({
      databaseUrl: process.env.DATABASE_URL,
      expectedStagingDatabaseUrl: process.env.KARMA_PHAL_STAGING_DATABASE_URL,
      environment: process.env.KARMA_PHAL_ENV,
      confirmedStaging: process.argv.includes("--confirm-staging"),
    });
  }
  const maps = await loadAdminMaps(inputPath);
  const sourceDumpSha256 = await sha256File(inputPath);
  const allowlistSha256 = allowlistContent ? createHash("sha256").update(allowlistContent).digest("hex") : null;
  const stats = { sourceRows: 0, candidates: 0, skipped: 0, allowlistSize: allowlistedIds?.size ?? null, allowlistMatched: 0 };
  const samples: Array<{ localityName: string; districtName: string; subdistrictName: string; latitude: number; longitude: number; featureCode: string }> = [];
  const pool = apply
    ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: true }, max: 1 })
    : null;


  const batch: NonNullable<ReturnType<typeof buildCandidate>>[] = [];
  const matchedAllowlistIds = new Set<string>();
  const seenAllowlistSourceIds = new Set<string>();
  const insertBatch = async () => {
    if (!pool || batch.length === 0) return;
    const candidates = batch.splice(0, batch.length);
    const values: unknown[] = [];
    const tuples = candidates.map((item, index) => {
      const offset = index * 16;
      values.push(item.localityName, item.localityType, item.subdistrictName, item.districtName,
        item.stateProvinceName, item.countryName, item.countryCode, item.administrativeHierarchy,
        item.latitude, item.longitude, item.elevationMeters, item.timeZone, item.sourceProvider,
        item.sourcePlaceId, item.sourceEvidenceUrl, item.verificationStatus);
      return `(${Array.from({ length: 16 }, (_, column) => `$${offset + column + 1}`).join(",")}, now(), now())`;
    });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const inserted = await client.query(
        `INSERT INTO birth_place_references
          (locality_name, locality_type, subdistrict_name, district_name, state_province_name,
           country_name, country_code, administrative_hierarchy, latitude, longitude, elevation_meters,
           time_zone, source_provider, source_place_id, source_evidence_url, verification_status, created_at, updated_at)
         VALUES ${tuples.join(",")}
         ON CONFLICT (source_provider, source_place_id) DO NOTHING
         RETURNING id`,
        values,
      );
      if (inserted.rowCount && inserted.rowCount > 0) {
        await client.query(
          "INSERT INTO audit_logs (action, entity_type, metadata) VALUES ($1, $2, $3::jsonb)",
          ["location.birth_reference_imported", "birth_place_reference_import_batch",
            JSON.stringify({ sourceProvider: "geonames", insertedCount: inserted.rowCount, geoNamesAdmin1Code,
              featureCodes: [...featureCodes].sort(), sourceDumpSha256, allowlistSha256 })],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  };

  try {
    if (pool) await assertGeoNamesStagingDatabaseIdentity(pool);
    await forEachGeoNamesRow(inputPath, async (row) => {
      stats.sourceRows += 1;
      if (allowlistedIds && !allowlistedIds.has(row[0])) return;
      if (allowlistedIds) {
        if (seenAllowlistSourceIds.has(row[0])) {
          throw new Error(`GeoNames source contains duplicate allowlisted ID ${row[0]}; no allowlisted batch was inserted.`);
        }
        seenAllowlistSourceIds.add(row[0]);
      }
      const candidate = buildCandidate(row, maps, geoNamesAdmin1Code, featureCodes);
      if (!candidate) { stats.skipped += 1; return; }
      stats.candidates += 1;
      if (allowlistedIds) matchedAllowlistIds.add(row[0]);
      if (samples.length < 10) {
        samples.push({ localityName: candidate.localityName, districtName: candidate.districtName,
          subdistrictName: candidate.subdistrictName, latitude: candidate.latitude,
          longitude: candidate.longitude, featureCode: row[7] });
      }
      if (pool) {
        batch.push(candidate);
        if (!allowlistedIds && batch.length >= BATCH_SIZE) await insertBatch();
      }
    });
    if (allowlistedIds) {
      stats.allowlistMatched = matchedAllowlistIds.size;
      const missingIds = [...allowlistedIds].filter((id) => !matchedAllowlistIds.has(id));
      if (missingIds.length > 0) {
        throw new Error(`Allowlist validation failed: ${missingIds.length} IDs were not found as eligible candidates. No allowlisted batch was inserted. First missing IDs: ${missingIds.slice(0, 20).join(",")}`);
      }
    }
    await insertBatch();
    process.stdout.write(JSON.stringify({
      mode: apply ? "apply" : "dry-run",
      ...stats,
      sourceDumpSha256,
      allowlistSha256,
      filters: { geoNamesAdmin1Code: geoNamesAdmin1Code || "all", featureCodes: [...featureCodes].sort() },
      adminRecords: { states: maps.states.size, districts: maps.districts.size, subdistricts: maps.subdistricts.size },
      sampleCandidates: samples,
      note: "All inserted records remain pending and are excluded from public search until independently verified.",
    }, null, 2) + "\n");
  } finally {
    await pool?.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write((error instanceof Error ? error.message : String(error)) + "\n");
  process.exitCode = 1;
});
