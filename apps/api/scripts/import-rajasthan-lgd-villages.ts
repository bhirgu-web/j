import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { parseLgdVillageCsv } from "../src/astrology/lgd-village-csv";

async function main() {
  const args = process.argv.slice(2); const apply = args.includes("--apply");
  const path = args.find((arg) => !arg.startsWith("--"));
  if (!path) throw new Error("Usage: pnpm --filter @karma-phal/api exec tsx scripts/import-rajasthan-lgd-villages.ts <builder-ready-or-raw-all-statuses.csv> [--apply]");
  const rows = parseLgdVillageCsv(readFileSync(path, "utf8"), {
    stateCode: process.env.LGD_STATE_CODE || "8",
    stateName: process.env.LGD_STATE_NAME || "Rajasthan",
  });
  if (rows.some((row) => row.stateCode !== "8" || row.stateName.toLowerCase() !== "rajasthan")) throw new Error("This pilot importer accepts Rajasthan LGD state code 8 only.");
  const datasetVersion = process.env.LGD_DATASET_VERSION || "2026-12-12";
  const sourceReference = process.env.LGD_SOURCE_REFERENCE || "User-provided normalized Rajasthan LGD extract; downloaded 2026-12-12";
  const datasetLicense = process.env.LGD_DATASET_LICENSE || null;
  const counts = rows.reduce<Record<string,number>>((acc,row) => { acc[row.villageStatus]=(acc[row.villageStatus]||0)+1; return acc; },{});
  console.log(JSON.stringify({mode:apply?"APPLY":"DRY_RUN",rows:rows.length,counts,datasetVersion,sourceReference,coordinatesImported:0,timezoneImported:0,calculationReady:false},null,2));
  if (!apply) { console.log("Dry run only. No database writes. Add --apply with a dedicated DATABASE_URL and active LOCATION_IMPORT_ACTOR_USER_ID to import administrative directory records."); return; }
  const databaseUrl=process.env.DATABASE_URL; const actorId=process.env.LOCATION_IMPORT_ACTOR_USER_ID;
  if (!databaseUrl || !actorId) throw new Error("DATABASE_URL and LOCATION_IMPORT_ACTOR_USER_ID are required with --apply.");
  const pool=new Pool({connectionString:databaseUrl,max:1});
  try {
    const actor=await pool.query("SELECT id FROM users WHERE id=$1 AND status='active'",[actorId]);
    if (!actor.rowCount) throw new Error("Import actor must be an existing active user.");
    const client=await pool.connect();
    try {
      await client.query("BEGIN"); let inserted=0;
      for (const row of rows) {
        const result=await client.query(
          `INSERT INTO birth_place_directory
           (source_provider,state_code,state_name,district_code,district_name,subdistrict_code,subdistrict_name,
            village_code,village_name,village_name_local,village_status,village_version,dataset_version,dataset_license,source_reference,imported_by_user_id)
           VALUES ('lgd',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
           ON CONFLICT (source_provider,state_code,village_code) DO NOTHING`,
          [row.stateCode,row.stateName,row.districtCode,row.districtName,row.subdistrictCode,row.subdistrictName,
           row.villageCode,row.villageName,row.villageNameLocal,row.villageStatus,row.villageVersion,datasetVersion,datasetLicense,sourceReference,actorId]);
        inserted+=result.rowCount??0;
      }
      await client.query("INSERT INTO audit_logs (actor_user_id,action,entity_type,metadata) VALUES ($1,'location.lgd_directory_imported','birth_place_directory',$2)",
        [actorId,JSON.stringify({attempted:rows.length,inserted,duplicatesSkipped:rows.length-inserted,datasetVersion,sourceReference,sourceProvider:"lgd",coordinatesImported:0,calculationReady:false})]);
      await client.query("COMMIT");
      console.log(`Imported ${inserted} administrative-only LGD rows; skipped ${rows.length-inserted} existing identities. No astronomical location was verified.`);
    } catch(error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  } finally { await pool.end(); }
}
main().catch((error:unknown)=>{console.error("LGD directory import failed:",error);process.exitCode=1;});
