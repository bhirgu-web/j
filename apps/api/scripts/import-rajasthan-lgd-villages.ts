import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { parseLgdVillageCsv, validateLgdVillageHierarchy } from "../src/astrology/lgd-village-csv";
import { parseLgdImportArguments } from "../src/astrology/lgd-import-args";

async function main() {
  const { paths, apply } = parseLgdImportArguments(
    process.argv.slice(2),
    1,
    "Usage: pnpm --filter @karma-phal/api exec tsx scripts/import-rajasthan-lgd-villages.ts <builder-ready-or-raw-all-statuses.csv> [--dry-run|--apply]",
  );
  const [path] = paths;
  const rows = parseLgdVillageCsv(readFileSync(path, "utf8"), {
    stateCode: process.env.LGD_STATE_CODE || "8",
    stateName: process.env.LGD_STATE_NAME || "Rajasthan",
  });
  if (rows.some((row) => row.stateCode !== "8" || row.stateName.toLowerCase() !== "rajasthan")) throw new Error("This pilot importer accepts Rajasthan LGD state code 8 only.");
  validateLgdVillageHierarchy(rows);
  const datasetVersion = process.env.LGD_DATASET_VERSION || "2026-12-12";
  const sourceReference = process.env.LGD_SOURCE_REFERENCE || "User-provided normalized Rajasthan LGD extract; downloaded 2026-12-12";
  const datasetLicense = process.env.LGD_DATASET_LICENSE || null;
  const counts = rows.reduce<Record<string,number>>((acc,row) => { acc[row.villageStatus]=(acc[row.villageStatus]||0)+1; return acc; },{});
  const districts = new Set(rows.map((row) => row.districtCode));
  const subdistricts = new Set(rows.map((row) => row.subdistrictCode));
  const localNameRows = rows.filter((row) => Boolean(row.villageNameLocal?.trim())).length;
  const summary = {
    mode: apply ? "APPLY" : "DRY_RUN",
    rows: rows.length,
    districts: districts.size,
    subdistricts: subdistricts.size,
    localNameRows,
    localNameCoveragePercent: Number(((localNameRows / rows.length) * 100).toFixed(2)),
    counts,
    datasetVersion,
    sourceReference,
    coordinatesImported: 0,
    timezoneImported: 0,
    calculationReady: false,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (!apply) { console.log("Dry run only. No database writes. Add --apply with a dedicated DATABASE_URL and active LOCATION_IMPORT_ACTOR_USER_ID to import administrative directory records."); return; }
  const databaseUrl=process.env.DATABASE_URL; const actorId=process.env.LOCATION_IMPORT_ACTOR_USER_ID;
  if (!databaseUrl || !actorId) throw new Error("DATABASE_URL and LOCATION_IMPORT_ACTOR_USER_ID are required with --apply.");
  const pool=new Pool({connectionString:databaseUrl,max:1});
  try {
    const actor=await pool.query("SELECT id FROM users WHERE id=$1 AND status='active'",[actorId]);
    if (!actor.rowCount) throw new Error("Import actor must be an existing active user.");
    const client=await pool.connect();
    try {
      await client.query("BEGIN"); let upserted=0;
      // Batch inserts keep the 50k+ village pilot practical and avoid one round-trip per village.
      for (let offset=0; offset<rows.length; offset+=1000) {
        const batch=rows.slice(offset,offset+1000).map((row)=>({
          state_code:row.stateCode,state_name:row.stateName,district_code:row.districtCode,district_name:row.districtName,
          subdistrict_code:row.subdistrictCode,subdistrict_name:row.subdistrictName,village_code:row.villageCode,
          village_name:row.villageName,village_name_local:row.villageNameLocal,village_status:row.villageStatus,
          village_version:row.villageVersion,
        }));
        const result=await client.query(
          `INSERT INTO birth_place_directory
           (source_provider,state_code,state_name,district_code,district_name,subdistrict_code,subdistrict_name,
            village_code,village_name,village_name_local,village_status,village_version,dataset_version,dataset_license,source_reference,imported_by_user_id)
           SELECT 'lgd',x.state_code,x.state_name,x.district_code,x.district_name,x.subdistrict_code,x.subdistrict_name,
                  x.village_code,x.village_name,x.village_name_local,x.village_status,x.village_version,$2,$3,$4,$5
             FROM jsonb_to_recordset($1::jsonb) AS x(
               state_code text,state_name text,district_code text,district_name text,
               subdistrict_code text,subdistrict_name text,village_code text,village_name text,
               village_name_local text,village_status text,village_version text)
           ON CONFLICT (source_provider,state_code,village_code) DO UPDATE SET
             state_name=EXCLUDED.state_name,district_code=EXCLUDED.district_code,district_name=EXCLUDED.district_name,
             subdistrict_code=EXCLUDED.subdistrict_code,subdistrict_name=EXCLUDED.subdistrict_name,
             village_name=EXCLUDED.village_name,village_name_local=EXCLUDED.village_name_local,
             village_status=EXCLUDED.village_status,village_version=EXCLUDED.village_version,
             dataset_version=EXCLUDED.dataset_version,dataset_license=EXCLUDED.dataset_license,
             source_reference=EXCLUDED.source_reference,imported_by_user_id=EXCLUDED.imported_by_user_id,
             imported_at=now()
           WHERE (birth_place_directory.state_name,birth_place_directory.district_code,birth_place_directory.district_name,
                  birth_place_directory.subdistrict_code,birth_place_directory.subdistrict_name,birth_place_directory.village_name,
                  birth_place_directory.village_name_local,birth_place_directory.village_status,birth_place_directory.village_version,
                  birth_place_directory.dataset_version,birth_place_directory.dataset_license,birth_place_directory.source_reference)
             IS DISTINCT FROM
                 (EXCLUDED.state_name,EXCLUDED.district_code,EXCLUDED.district_name,EXCLUDED.subdistrict_code,EXCLUDED.subdistrict_name,
                  EXCLUDED.village_name,EXCLUDED.village_name_local,EXCLUDED.village_status,EXCLUDED.village_version,
                  EXCLUDED.dataset_version,EXCLUDED.dataset_license,EXCLUDED.source_reference)`,
          [JSON.stringify(batch),datasetVersion,datasetLicense,sourceReference,actorId]);
        upserted+=result.rowCount??0;
      }
      await client.query("INSERT INTO audit_logs (actor_user_id,action,entity_type,metadata) VALUES ($1,'location.lgd_directory_imported','birth_place_directory',$2)",
        [actorId,JSON.stringify({attempted:rows.length,upserted,datasetVersion,sourceReference,sourceProvider:"lgd",coordinatesImported:0,calculationReady:false})]);
      await client.query("COMMIT");
      console.log(`Upserted ${upserted} changed/new administrative-only LGD rows; unchanged identities were left untouched. No astronomical location was verified.`);
    } catch(error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  } finally { await pool.end(); }
}
main().catch((error:unknown)=>{console.error("LGD directory import failed:",error);process.exitCode=1;});
