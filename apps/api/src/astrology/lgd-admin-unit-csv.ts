import { parseCsvRecords } from "./lgd-village-csv";
export type LgdAdminUnitType = "district" | "subdistrict";
export interface LgdAdminUnitRow {
  unitType: LgdAdminUnitType; stateCode: string; stateName: string;
  districtCode: string; districtName: string; unitCode: string; parentUnitCode: string | null;
  unitName: string; unitNameLocal: string | null; unitVersion: string | null;
}
export function parseLgdAdminUnitCsv(contents:string,unitType:LgdAdminUnitType,options:{stateCode?:string;stateName?:string}={}):LgdAdminUnitRow[] {
  const records=parseCsvRecords(contents);if(records.length<2)throw new Error("LGD admin CSV requires a header and rows.");
  const headers=records[0].map(x=>x.trim());
  if(headers.some((header)=>!header))throw new Error("LGD admin CSV contains an empty header name.");
  const duplicateHeaders=headers.filter((header,index)=>headers.indexOf(header)!==index);
  if(duplicateHeaders.length)throw new Error("LGD admin CSV contains duplicate header(s): "+[...new Set(duplicateHeaders)].join(", "));
  const idx=Object.fromEntries(headers.map((h,i)=>[h,i]));
  const hasStateCode=idx["state_code"]!==undefined,hasStateName=idx["state_name"]!==undefined;
  if(hasStateCode!==hasStateName)throw new Error("LGD admin CSV must include both state_code and state_name, or neither.");
  if(!hasStateCode&&(!options.stateCode?.trim()||!options.stateName?.trim()))throw new Error("Trusted state context is required when state columns are absent.");
  const required=unitType==="district"?["district_code","district_name"]:["district_code","district_name","subdistrict_code","subdistrict_name"];
  for(const key of required)if(idx[key]===undefined)throw new Error("Missing LGD column: "+key);
  const seen=new Set<string>();
  return records.slice(1).map((cells,i)=>{
    const get=(key:string)=>idx[key]===undefined?"":(cells[idx[key]]??"").trim();
    const stateCode=hasStateCode?get("state_code"):(options.stateCode?.trim()||""),stateName=hasStateName?get("state_name"):(options.stateName?.trim()||"");
    if(!stateCode||!stateName)throw new Error("Record "+(i+2)+": state code and name are required.");
    const districtCode=get("district_code"),districtName=get("district_name");
    const unitCode=unitType==="district"?districtCode:get("subdistrict_code");
    const unitName=unitType==="district"?districtName:get("subdistrict_name");
    const unitNameLocal=unitType==="district"?get("district_name_local"):get("subdistrict_name_local");
    const unitVersion=unitType==="district"?get("district_version"):get("subdistrict_version");
    if(!districtCode||!districtName||!unitCode||!unitName)throw new Error("Record "+(i+2)+": required LGD administrative identity/name missing.");
    if(unitName.length<2||unitName.length>160)throw new Error("Record "+(i+2)+": administrative name must be between 2 and 160 characters.");
    if(unitNameLocal.length>160)throw new Error("Record "+(i+2)+": local administrative name exceeds 160 characters.");
    const identity=unitType+":"+stateCode+":"+unitCode;if(seen.has(identity))throw new Error("Duplicate LGD admin identity: "+identity);seen.add(identity);
    return {unitType,stateCode,stateName,districtCode,districtName,unitCode,parentUnitCode:unitType==="subdistrict"?districtCode:null,unitName,unitNameLocal:unitNameLocal||null,unitVersion:unitVersion||null};
  });
}
export function validateLgdAdminHierarchy(districts:LgdAdminUnitRow[],subdistricts:LgdAdminUnitRow[]):void {
  if(districts.some(r=>r.unitType!=="district")||subdistricts.some(r=>r.unitType!=="subdistrict"))throw new Error("LGD administrative hierarchy received mismatched unit types.");
  const districtNames=new Map<string,string>(),stateNames=new Map<string,string>();
  for(const d of districts){const s=d.stateCode,n=d.stateName.trim().toLocaleLowerCase();const old=stateNames.get(s);if(old!==undefined&&old!==n)throw new Error("State "+s+" has conflicting names in district master.");stateNames.set(s,n);const k=s+":"+d.unitCode;if(districtNames.has(k))throw new Error("Duplicate district identity: "+k);districtNames.set(k,d.unitName.trim().toLocaleLowerCase());}
  const seen=new Set<string>();
  for(const u of subdistricts){const state=stateNames.get(u.stateCode);if(state===undefined||state!==u.stateName.trim().toLocaleLowerCase())throw new Error("Subdistrict "+u.unitCode+" state name/code does not match district master.");const k=u.stateCode+":"+u.districtCode;if(!districtNames.has(k))throw new Error("Subdistrict "+u.unitCode+" references missing district "+u.districtCode);if(districtNames.get(k)!==u.districtName.trim().toLocaleLowerCase())throw new Error("Subdistrict "+u.unitCode+" district name does not match district master.");const id=u.stateCode+":"+u.unitCode;if(seen.has(id))throw new Error("Duplicate subdistrict identity: "+id);seen.add(id);}
}
export function assertLgdAdminSingleState(rows:LgdAdminUnitRow[],expectedStateCode:string,expectedStateName:string):void {
 const code=expectedStateCode.trim(),name=expectedStateName.trim().toLocaleLowerCase();if(!code||!name)throw new Error("Expected LGD pilot state code and name are required.");
 if(rows.some(r=>r.stateCode!==code||r.stateName.trim().toLocaleLowerCase()!==name))throw new Error("This pilot importer accepts only the configured single state ("+name+", code "+code+").");
}
