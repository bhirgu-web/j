import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { parseBirthLocationImportRows } from "../src/astrology/birth-location-import";

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const path = args.find((arg) => !arg.startsWith("--"));
  if (!path) throw new Error("Usage: pnpm --filter @karma-phal/api locations:import -- <file.jsonl> [--apply]");
  const rows = parseBirthLocationImportRows(readFileSync(path, "utf8"));
  console.log(`Validated ${rows.length} candidate locations. No record is marked verified.`);
  if (!apply) { console.log("DRY RUN ONLY. Add --apply and set a dedicated DATABASE_URL plus LOCATION_IMPORT_ACTOR_USER_ID to write pending candidates."); return; }
  const databaseUrl = process.env.DATABASE_URL;
  const actorId = process.env.LOCATION_IMPORT_ACTOR_USER_ID;
  if (!databaseUrl || !actorId) throw new Error("DATABASE_URL and LOCATION_IMPORT_ACTOR_USER_ID are required with --apply.");
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
  try {
    const actor = await pool.query("SELECT id FROM users WHERE id = $1 AND status = 'active'", [actorId]);
    if (!actor.rowCount) throw new Error("Import actor must be an existing active user.");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      let inserted = 0;
      for (const item of rows) {
        const p = item.place;
        const result = await client.query(
          `INSERT INTO birth_place_references
            (locality_name,locality_type,subdistrict_name,district_name,state_province_name,country_name,country_code,
             administrative_hierarchy,latitude,longitude,elevation_meters,time_zone,source_provider,source_place_id,
             source_evidence_url,source_dataset_version,source_dataset_license,submitted_by_user_id,verification_status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'pending')
           ON CONFLICT (source_provider,source_place_id) DO NOTHING`,
          [p.localityName,p.localityType,p.subdistrictName,p.districtName,p.stateProvinceName,p.countryName,p.countryCode,
           JSON.stringify(p.administrativeHierarchy),p.latitude,p.longitude,p.elevationMeters,p.timeZone,p.sourceProvider,p.sourcePlaceId,
           item.evidenceUrl,item.datasetVersion,item.datasetLicense,actorId],
        );
        inserted += result.rowCount ?? 0;
      }
      await client.query("INSERT INTO audit_logs (actor_user_id,action,entity_type,metadata) VALUES ($1,'location.reference_dataset_imported','birth_place_reference',$2)",
        [actorId, JSON.stringify({ attempted: rows.length, inserted, duplicatesSkipped: rows.length - inserted, sourceProviders: [...new Set(rows.map((item) => item.place.sourceProvider))] })]);
      await client.query("COMMIT");
      console.log(`Imported ${inserted} pending candidates; skipped ${rows.length - inserted} existing source identities. Audit event written.`);
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  } finally { await pool.end(); }
}

main().catch((error: unknown) => { console.error("Birth location import failed:", error); process.exitCode = 1; });
