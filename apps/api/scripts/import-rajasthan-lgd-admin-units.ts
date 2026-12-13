import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { parseLgdAdminUnitCsv } from "../src/astrology/lgd-admin-unit-csv";
async function main(){
 const args=process.argv.slice(2);
 const flags=args.filter(x=>x.startsWith("--"));const paths=args.filter(x=>!x.startsWith("--"));
 const unknownFlags=flags.filter(x=>x!=="--apply"&&x!=="--dry-run");
 if(unknownFlags.length)throw new Error("Unknown option(s): "+unknownFlags.join(", "));
 if(flags.includes("--apply")&&flags.includes("--dry-run"))throw new Error("Choose either --apply or --dry-run, not both.");
 if(paths.length!==2)throw new Error("Usage: pnpm --filter @karma-phal/api exec tsx scripts/import-rajasthan-lgd-admin-units.ts <districts.csv> <subdistricts.csv> [--dry-run|--apply]");
 const apply=flags.includes("--apply");const [districtPath,subdistrictPath]=paths;
 const stateCode=process.env.LGD_STATE_CODE||"8",stateName=process.env.LGD_STATE_NAME||"Rajasthan";
 const districts=parseLgdAdminUnitCsv(readFileSync(districtPath,"utf8"),"district",{stateCode,stateName});
 const subdistricts=parseLgdAdminUnitCsv(readFileSync(subdistrictPath,"utf8"),"subdistrict",{stateCode,stateName});
 const districtIds=new Set(districts.map(x=>x.unitCode));
 const districtNames=new Map(districts.map(row=>[row.unitCode,row.unitName.trim().toLocaleLowerCase()]));
 for(const row of subdistricts){
  if(!districtIds.has(row.districtCode))throw new Error("Subdistrict "+row.unitCode+" references missing district "+row.districtCode);
  if(districtNames.get(row.districtCode)!==row.districtName.trim().toLocaleLowerCase())throw new Error("Subdistrict "+row.unitCode+" district name does not match district master "+row.districtCode);
 }
 const datasetVersion=process.env.LGD_DATASET_VERSION||"2026-12-12";
 const sourceReference=process.env.LGD_SOURCE_REFERENCE||"User-provided normalized Rajasthan LGD district/subdistrict extracts";
 const datasetLicense=process.env.LGD_DATASET_LICENSE||null;
 console.log(JSON.stringify({mode:apply?"APPLY":"DRY_RUN",districts:districts.length,subdistricts:subdistricts.length,datasetVersion,sourceReference,datasetLicense,coordinatesImported:0,calculationReady:false},null,2));
 if(!apply){console.log("Dry run only; no database writes.");return;}
 const databaseUrl=process.env.DATABASE_URL,actorId=process.env.LOCATION_IMPORT_ACTOR_USER_ID;
 if(!databaseUrl||!actorId)throw new Error("DATABASE_URL and active LOCATION_IMPORT_ACTOR_USER_ID are required.");
 const pool=new Pool({connectionString:databaseUrl,max:1});
 try{const actor=await pool.query("SELECT id FROM users WHERE id=$1 AND status='active'",[actorId]);if(!actor.rowCount)throw new Error("Import actor must be active.");
 const client=await pool.connect();try{await client.query("BEGIN");let upserted=0;
 for(const batchRows of [districts,subdistricts])for(let offset=0;offset<batchRows.length;offset+=500){
  const batch=batchRows.slice(offset,offset+500);
  const res=await client.query(`INSERT INTO birth_place_admin_units
   (source_provider,unit_type,state_code,state_name,district_code,district_name,unit_code,parent_unit_code,unit_name,unit_name_local,unit_version,dataset_version,dataset_license,source_reference,imported_by_user_id)
   SELECT 'lgd',x.unit_type,x.state_code,x.state_name,x.district_code,x.district_name,x.unit_code,x.parent_unit_code,x.unit_name,x.unit_name_local,x.unit_version,$2,$3,$4,$5
   FROM jsonb_to_recordset($1::jsonb) AS x(unit_type text,state_code text,state_name text,district_code text,district_name text,unit_code text,parent_unit_code text,unit_name text,unit_name_local text,unit_version text)
   ON CONFLICT(source_provider,state_code,unit_type,unit_code) DO UPDATE SET
    state_name=EXCLUDED.state_name,district_code=EXCLUDED.district_code,district_name=EXCLUDED.district_name,
    parent_unit_code=EXCLUDED.parent_unit_code,unit_name=EXCLUDED.unit_name,unit_name_local=EXCLUDED.unit_name_local,
    unit_version=EXCLUDED.unit_version,dataset_version=EXCLUDED.dataset_version,dataset_license=EXCLUDED.dataset_license,
    source_reference=EXCLUDED.source_reference,imported_by_user_id=EXCLUDED.imported_by_user_id,imported_at=now()
   WHERE (birth_place_admin_units.state_name,birth_place_admin_units.district_code,birth_place_admin_units.district_name,
          birth_place_admin_units.parent_unit_code,birth_place_admin_units.unit_name,birth_place_admin_units.unit_name_local,
          birth_place_admin_units.unit_version,birth_place_admin_units.dataset_version,birth_place_admin_units.dataset_license,
          birth_place_admin_units.source_reference)
     IS DISTINCT FROM
         (EXCLUDED.state_name,EXCLUDED.district_code,EXCLUDED.district_name,EXCLUDED.parent_unit_code,EXCLUDED.unit_name,
          EXCLUDED.unit_name_local,EXCLUDED.unit_version,EXCLUDED.dataset_version,EXCLUDED.dataset_license,EXCLUDED.source_reference)`,
   [JSON.stringify(batch.map(x=>({unit_type:x.unitType,state_code:x.stateCode,state_name:x.stateName,district_code:x.districtCode,district_name:x.districtName,unit_code:x.unitCode,parent_unit_code:x.parentUnitCode,unit_name:x.unitName,unit_name_local:x.unitNameLocal,unit_version:x.unitVersion}))),datasetVersion,datasetLicense,sourceReference,actorId]);upserted+=res.rowCount??0;
 }
 await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,metadata) VALUES($1,'location.lgd_admin_units_imported','birth_place_admin_units',$2)",
 [actorId,JSON.stringify({districts:districts.length,subdistricts:subdistricts.length,inserted,datasetVersion,sourceReference,datasetLicense,calculationReady:false})]);
 await client.query("COMMIT");console.log("Upserted "+upserted+" changed/new administrative-only district/subdistrict records; unchanged identities were left untouched. No coordinates or calculation readiness were assigned.");
 }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}}finally{await pool.end();}
}
main().catch(e=>{console.error("LGD admin-unit import failed:",e);process.exitCode=1;});
