import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { createInterface } from "node:readline";
import { assertGeoNamesApplySafety, assertGeoNamesStagingDatabaseIdentity } from "./geonames-apply-safety";

type Provider = "lgd" | "survey_of_india";
type EntityLevel = "country" | "state" | "district" | "subdistrict" | "village" | "locality" | "settlement" | "unknown";
type CoordinateRole = "settlement_centre" | "administrative_point" | "polygon_centroid" | "representative_point" | "unknown";
type SourceRecord = {
  sourceProvider: Provider;
  sourceDataset: string;
  sourceVersion: string;
  sourceRecordId: string;
  entityLevel: EntityLevel;
  parentSourceRecordId?: string | null;
  name: string;
  stateCode?: string | null;
  districtCode?: string | null;
  subdistrictCode?: string | null;
  villageCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  coordinateRole?: CoordinateRole | null;
  coordinateCrs?: string | null;
  sourceEvidenceUrl?: string | null;
  rawRecord?: Record<string, unknown>;
};

const levels = new Set<EntityLevel>(["country","state","district","subdistrict","village","locality","settlement","unknown"]);
const roles = new Set<CoordinateRole>(["settlement_centre","administrative_point","polygon_centroid","representative_point","unknown"]);

export function validateSourceRecord(value: unknown): SourceRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Each JSONL line must be an object.");
  const r = value as Record<string, unknown>;
  const required = (key: string, max = 300) => {
    const v = r[key];
    if (typeof v !== "string" || !v.trim() || v.length > max) throw new Error(`${key} must be a non-empty string (max ${max}).`);
    return v.trim();
  };
  const sourceProvider = required("sourceProvider") as Provider;
  if (sourceProvider !== "lgd" && sourceProvider !== "survey_of_india") throw new Error("sourceProvider must be lgd or survey_of_india.");
  const entityLevel = required("entityLevel", 30) as EntityLevel;
  if (!levels.has(entityLevel)) throw new Error("Unsupported entityLevel.");
  const latitude = r.latitude === undefined || r.latitude === null ? null : r.latitude;
  const longitude = r.longitude === undefined || r.longitude === null ? null : r.longitude;
  if ((latitude === null) !== (longitude === null)) throw new Error("latitude and longitude must both be present or both be null.");
  if (latitude !== null && (typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90)) throw new Error("latitude is outside valid bounds.");
  if (longitude !== null && (typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180)) throw new Error("longitude is outside valid bounds.");
  const coordinateRole = r.coordinateRole === undefined || r.coordinateRole === null ? null : r.coordinateRole as CoordinateRole;
  if (coordinateRole !== null && !roles.has(coordinateRole)) throw new Error("Unsupported coordinateRole.");
  if (latitude === null && coordinateRole !== null) throw new Error("coordinateRole cannot be set without coordinates.");
  const optional = (key: string) => {
    const v = r[key];
    if (v === undefined || v === null || v === "") return null;
    if (typeof v !== "string" || v.length > 500) throw new Error(`${key} must be a string no longer than 500 characters.`);
    return v.trim();
  };
  const rawRecord = r.rawRecord === undefined ? r : r.rawRecord;
  if (!rawRecord || typeof rawRecord !== "object" || Array.isArray(rawRecord)) throw new Error("rawRecord must be a JSON object.");
  return {
    sourceProvider, sourceDataset: required("sourceDataset",120), sourceVersion: required("sourceVersion",120),
    sourceRecordId: required("sourceRecordId"), entityLevel, parentSourceRecordId: optional("parentSourceRecordId"),
    name: required("name",300), stateCode: optional("stateCode"), districtCode: optional("districtCode"),
    subdistrictCode: optional("subdistrictCode"), villageCode: optional("villageCode"),
    latitude: latitude as number | null, longitude: longitude as number | null, coordinateRole,
    coordinateCrs: optional("coordinateCrs"), sourceEvidenceUrl: optional("sourceEvidenceUrl"),
    rawRecord: rawRecord as Record<string, unknown>,
  };
}

async function sha256(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

type TransactionClient = { query(sql: string): Promise<unknown> };

export async function withImportTransaction<T>(client: TransactionClient, work: () => Promise<T>): Promise<T> {
  await client.query("BEGIN");
  try {
    const result = await work();
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* preserve the original import error */ }
    throw error;
  }
}

async function main() {
  const input = process.argv.find(a => a.startsWith("--input="))?.slice(8);
  const apply = process.argv.includes("--apply");
  if (!input || input.startsWith("--")) throw new Error("Usage: locations:import:source-records -- --input=/absolute/path/normalized.jsonl [--apply --confirm-staging]");
  if (apply) assertGeoNamesApplySafety({databaseUrl:process.env.DATABASE_URL,expectedStagingDatabaseUrl:process.env.KARMA_PHAL_STAGING_DATABASE_URL,environment:process.env.KARMA_PHAL_ENV,confirmedStaging:process.argv.includes("--confirm-staging")});
  const fileHash = await sha256(input);
  const stats = {rows:0,valid:0,invalid:0,withCoordinates:0,withoutCoordinates:0,inserted:0};
  const errors: Array<{line:number;error:string}> = [];
  const pool = apply ? new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.DATABASE_SSL==="false"?false:{rejectUnauthorized:true},max:1}) : null;
  let client: PoolClient | null = null;
  let importRunId: string | null = null;
  try {
    if (pool) {
      await assertGeoNamesStagingDatabaseIdentity(pool);
      client = await pool.connect();
    }
    const importRows = async () => {
      if (client) {
        const audit = await client.query(
          `INSERT INTO audit_logs (action, entity_type, entity_id, metadata)
           VALUES ($1,$2,$3,$4::jsonb) RETURNING id`,
          ["birth_place_source_records.import", "birth_place_source_import", fileHash,
           JSON.stringify({status:"started",sourceFileSha256:fileHash,sourceDataset:"LGD/SOI source records"})],
        );
        importRunId = audit.rows[0]?.id ?? null;
      }
      const rl=createInterface({input:createReadStream(input,{encoding:"utf8"}),crlfDelay:Infinity});
      let line=0;
      for await (const raw of rl) {
        line++;
        if (!raw.trim()) continue;
        stats.rows++;
        let record:SourceRecord;
        try { record=validateSourceRecord(JSON.parse(raw)); }
        catch(e) { stats.invalid++; if(errors.length<25) errors.push({line,error:e instanceof Error?e.message:String(e)}); continue; }
        stats.valid++;
        if(record.latitude===null) stats.withoutCoordinates++; else stats.withCoordinates++;
        if(client) {
          const q=await client.query(
            `INSERT INTO birth_place_source_records
            (source_provider,source_dataset,source_version,source_record_id,entity_level,parent_source_record_id,name_original,
             state_code,district_code,subdistrict_code,village_code,latitude,longitude,coordinate_role,coordinate_crs,
             source_evidence_url,source_file_sha256,raw_record,verification_status)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,'pending')
            ON CONFLICT (source_provider,source_dataset,source_version,source_record_id) DO NOTHING RETURNING id`,
            [record.sourceProvider,record.sourceDataset,record.sourceVersion,record.sourceRecordId,record.entityLevel,
             record.parentSourceRecordId,record.name,record.stateCode,record.districtCode,record.subdistrictCode,
             record.villageCode,record.latitude,record.longitude,record.coordinateRole,record.coordinateCrs,
             record.sourceEvidenceUrl,fileHash,JSON.stringify(record.rawRecord)]);
          stats.inserted += q.rowCount ?? 0;
        }
      }
      if(stats.invalid>0) throw new Error(`Import rejected: ${stats.invalid} invalid source record(s); first errors: ${JSON.stringify(errors)}`);
      if(client && importRunId) {
        await client.query(
          `UPDATE audit_logs SET metadata=$1::jsonb WHERE id=$2`,
          [JSON.stringify({status:"completed",sourceFileSha256:fileHash,...stats}),importRunId],
        );
      }
      return {mode:apply?"apply":"dry-run",sourceFileSha256:fileHash,...stats,importRunId,errors,
        note:"This imports source evidence only. Coordinates remain pending; records are not exposed to birth-place search or Jyotish calculations."};
    };
    const result = client ? await withImportTransaction(client, importRows) : await importRows();
    process.stdout.write(JSON.stringify(result,null,2)+"\n");
  } catch (error) {
    if (apply && pool) {
      try {
        // Reuse the checked-out client after rollback; pool.max is 1, so pool.query
        // here would wait forever while this client is still checked out.
        const auditClient = client ?? pool;
        await auditClient.query(
          `INSERT INTO audit_logs (action, entity_type, entity_id, metadata)
           VALUES ($1,$2,$3,$4::jsonb)`,
          ["birth_place_source_records.import_failed", "birth_place_source_import", fileHash,
           JSON.stringify({status:"failed",sourceFileSha256:fileHash,error:error instanceof Error?error.message:String(error),rows:stats.rows,valid:stats.valid,invalid:stats.invalid})],
        );
      } catch { /* audit failure must not mask the original import error */ }
    }
    throw error;
  } finally {
    client?.release();
    await pool?.end();
  }
}
if (process.argv[1]?.endsWith("import-location-source-records.ts")) {
  main().catch(e => {
    process.stderr.write((e instanceof Error ? e.message : String(e)) + "\n");
    process.exitCode = 1;
  });
}
