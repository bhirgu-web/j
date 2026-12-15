import { parseCsvRecords } from "./lgd-village-csv";
export type LgdAdminUnitType = "district" | "subdistrict";
export interface LgdAdminUnitRow {
  unitType: LgdAdminUnitType; stateCode: string; stateName: string;
  districtCode: string; districtName: string; unitCode: string; parentUnitCode: string | null;
  unitName: string; unitNameLocal: string | null; unitVersion: string | null;
}
/** Parse official LGD district or subdistrict extracts. State context must be explicit. */
export function parseLgdAdminUnitCsv(contents:string,unitType:LgdAdminUnitType,options:{stateCode?:string;stateName?:string}={}):LgdAdminUnitRow[] {
  const records=parseCsvRecords(contents);if(records.length<2)throw new Error("LGD admin CSV requires a header and rows.");
  const headers=records[0].map(x=>x.trim());const idx=Object.fromEntries(headers.map((h,i)=>[h,i]));
  const hasStateCode=idx["state_code"]!==undefined,hasStateName=idx["state_name"]!==undefined;
  if(hasStateCode!==hasStateName)throw new Error("LGD admin CSV must include both state_code and state_name, or neither.");
  if(!hasStateCode&&(!options.stateCode?.trim()||!options.stateName?.trim()))throw new Error("Trusted state context is required when state columns are absent.");
  const required=unitType==="district"?["district_code","district_name"]:["district_code","district_name","subdistrict_code","subdistrict_name"];
  for(const key of required)if(idx[key]===undefined)throw new Error("Missing LGD column: "+key);
  const seen=new Set<string>();
  return records.slice(1).map((cells,i)=>{
    const get=(key:string)=>idx[key]===undefined?"":(cells[idx[key]]??"").trim();
    const stateCode=get("state_code")||options.stateCode?.trim()||"";
    const stateName=get("state_name")||options.stateName?.trim()||"";
    if(!stateCode||!stateName)throw new Error("Record "+(i+2)+": state code and name are required.");
    const districtCode=get("district_code"),districtName=get("district_name");
    const unitCode=unitType==="district"?districtCode:get("subdistrict_code");
    const unitName=unitType==="district"?districtName:get("subdistrict_name");
    const unitNameLocal=unitType==="district"?get("district_name_local"):get("subdistrict_name_local");
    const unitVersion=unitType==="district"?get("district_version"):get("subdistrict_version");
    if(!districtCode||!districtName||!unitCode||!unitName)throw new Error("Record "+(i+2)+": required LGD administrative identity/name missing.");
    if(unitName.length>160||unitNameLocal.length>160)throw new Error("Record "+(i+2)+": administrative name exceeds 160 characters.");
    const identity=unitType+":"+stateCode+":"+unitCode;if(seen.has(identity))throw new Error("Duplicate LGD admin identity: "+identity);seen.add(identity);
    return {unitType,stateCode,stateName,districtCode,districtName,unitCode,
      parentUnitCode:unitType==="subdistrict"?districtCode:null,unitName,unitNameLocal:unitNameLocal||null,unitVersion:unitVersion||null};
  });
}

/** Validate district identity/name uniqueness and each subdistrict's district parent. */
export function validateLgdAdminHierarchy(districts: LgdAdminUnitRow[], subdistricts: LgdAdminUnitRow[]): void {
  if (districts.some((row) => row.unitType !== "district") || subdistricts.some((row) => row.unitType !== "subdistrict")) {
    throw new Error("LGD administrative hierarchy received mismatched unit types.");
  }
  const districtNames = new Map<string, string>();
  const stateNames = new Map<string, string>();
  for (const district of districts) {
    const stateKey = district.stateCode;
    const previousStateName = stateNames.get(stateKey);
    if (previousStateName !== undefined && previousStateName !== district.stateName.trim().toLocaleLowerCase()) {
      throw new Error("State " + stateKey + " has conflicting names in the district master.");
    }
    stateNames.set(stateKey, district.stateName.trim().toLocaleLowerCase());
    const key = district.stateCode + ":" + district.unitCode;
    const name = district.unitName.trim().toLocaleLowerCase();
    if (districtNames.has(key)) throw new Error("Duplicate district identity: " + key);
    districtNames.set(key, name);
  }
  const subdistrictIds = new Set<string>();
  for (const subdistrict of subdistricts) {
    const masterStateName = stateNames.get(subdistrict.stateCode);
    if (masterStateName === undefined || masterStateName !== subdistrict.stateName.trim().toLocaleLowerCase()) {
      throw new Error("Subdistrict " + subdistrict.unitCode + " state name/code does not match district master.");
    }
    if (!districtNames.has(subdistrict.stateCode + ":" + subdistrict.districtCode)) {
      throw new Error("Subdistrict " + subdistrict.unitCode + " references missing district " + subdistrict.districtCode);
    }
    if (districtNames.get(subdistrict.stateCode + ":" + subdistrict.districtCode) !== subdistrict.districtName.trim().toLocaleLowerCase()) {
      throw new Error("Subdistrict " + subdistrict.unitCode + " district name does not match district master " + subdistrict.districtCode);
    }
    const key = subdistrict.stateCode + ":" + subdistrict.unitCode;
    if (subdistrictIds.has(key)) throw new Error("Duplicate subdistrict identity: " + key);
    subdistrictIds.add(key);
  }
}

/** Prevent the single-state pilot importer from accidentally applying national extracts. */
export function assertLgdAdminSingleState(rows: LgdAdminUnitRow[], expectedStateCode: string, expectedStateName: string): void {
  const code = expectedStateCode.trim();
  const name = expectedStateName.trim().toLocaleLowerCase();
  if (!code || !name) throw new Error("Expected LGD pilot state code and name are required.");
  if (rows.some((row) => row.stateCode !== code || row.stateName.trim().toLocaleLowerCase() !== name)) {
    throw new Error("This pilot importer accepts only the configured single state (" + name + ", code " + code + "). Use the future national importer for multi-state apply.");
  }
}
