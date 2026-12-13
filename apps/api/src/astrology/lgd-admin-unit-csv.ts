export type LgdAdminUnitType = "district" | "subdistrict";
export interface LgdAdminUnitRow {
  unitType: LgdAdminUnitType; stateCode: string; stateName: string;
  districtCode: string; districtName: string; unitCode: string; parentUnitCode: string | null;
  unitName: string; unitNameLocal: string | null; unitVersion: string | null;
}
function csvCells(line:string,lineNumber:number):string[] {
  const cells:string[]=[]; let value=""; let quoted=false;
  for(let i=0;i<line.length;i++){const c=line[i]; if(quoted){if(c==='"'&&line[i+1]==='"'){value+='"';i++;}else if(c==='"')quoted=false;else value+=c;}
    else if(c==='"'){if(value.length)throw new Error("Line "+lineNumber+": invalid quote.");quoted=true;}
    else if(c===","){cells.push(value);value="";}else value+=c;}
  if(quoted)throw new Error("Line "+lineNumber+": unterminated quoted field.");cells.push(value);return cells;
}
/** Parse official LGD district or subdistrict extracts. State context must be explicit. */
export function parseLgdAdminUnitCsv(contents:string,unitType:LgdAdminUnitType,options:{stateCode:string;stateName:string}):LgdAdminUnitRow[] {
  if(!options.stateCode.trim()||!options.stateName.trim())throw new Error("Trusted state context is required.");
  const lines=contents.replace(/^\uFEFF/,"").split(/\r?\n/).filter(Boolean);
  if(lines.length<2)throw new Error("LGD admin CSV requires a header and rows.");
  const headers=csvCells(lines[0],1).map(x=>x.trim());const idx=Object.fromEntries(headers.map((h,i)=>[h,i]));
  const required=unitType==="district"?["district_code","district_name"]:["district_code","district_name","subdistrict_code","subdistrict_name"];
  for(const key of required)if(idx[key]===undefined)throw new Error("Missing LGD column: "+key);
  const seen=new Set<string>();
  return lines.slice(1).map((line,i)=>{
    const cells=csvCells(line,i+2);const get=(key:string)=>idx[key]===undefined?"":(cells[idx[key]]??"").trim();
    const districtCode=get("district_code"),districtName=get("district_name");
    const unitCode=unitType==="district"?districtCode:get("subdistrict_code");
    const unitName=unitType==="district"?districtName:get("subdistrict_name");
    const unitNameLocal=unitType==="district"?get("district_name_local"):get("subdistrict_name_local");
    const unitVersion=unitType==="district"?get("district_version"):get("subdistrict_version");
    if(!districtCode||!districtName||!unitCode||!unitName)throw new Error("Line "+(i+2)+": required LGD administrative identity/name missing.");
    if(unitName.length>160||unitNameLocal.length>160)throw new Error("Line "+(i+2)+": administrative name exceeds 160 characters.");
    const identity=unitType+":"+options.stateCode+":"+unitCode;if(seen.has(identity))throw new Error("Duplicate LGD admin identity: "+identity);seen.add(identity);
    return {unitType,stateCode:options.stateCode.trim(),stateName:options.stateName.trim(),districtCode,districtName,unitCode,
      parentUnitCode:unitType==="subdistrict"?districtCode:null,unitName,unitNameLocal:unitNameLocal||null,unitVersion:unitVersion||null};
  });
}
