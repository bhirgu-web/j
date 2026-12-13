export type LgdAdminUnitType = "district" | "subdistrict";
export interface LgdAdminUnitRow {
  unitType: LgdAdminUnitType; stateCode: string; stateName: string;
  districtCode: string; districtName: string; unitCode: string; parentUnitCode: string | null;
  unitName: string; unitNameLocal: string | null; unitVersion: string | null;
}
function csvRecords(contents:string):string[][] {
  const input=contents.replace(/^\uFEFF/,"");const records:string[][]=[];let fields:string[]=[];let value="";let quoted=false;let closed=false;
  const pushField=()=>{fields.push(value);value="";closed=false;};
  const pushRecord=()=>{pushField();if(fields.some(x=>x.length>0))records.push(fields);fields=[];};
  for(let i=0;i<input.length;i++){const c=input[i];
    if(quoted){if(c==='"'&&input[i+1]==='"'){value+='"';i++;}else if(c==='"'){quoted=false;closed=true;}else value+=c;continue;}
    if(closed&&c!==","&&c!=="\r"&&c!=="\n"&&c!==" "&&c!=="\t")throw new Error("Malformed CSV: unexpected character after closing quote.");
    if(c==='"'){if(value.length||closed)throw new Error("Malformed CSV: quote inside unquoted field.");quoted=true;}
    else if(c===",")pushField();else if(c==="\n")pushRecord();else if(c==="\r"){if(input[i+1]==="\n")i++;pushRecord();}else if(!closed)value+=c;
  }
  if(quoted)throw new Error("Malformed CSV: unterminated quoted field.");if(value.length||fields.length)pushRecord();return records;
}
/** Parse official LGD district or subdistrict extracts. State context must be explicit. */
export function parseLgdAdminUnitCsv(contents:string,unitType:LgdAdminUnitType,options:{stateCode:string;stateName:string}):LgdAdminUnitRow[] {
  if(!options.stateCode.trim()||!options.stateName.trim())throw new Error("Trusted state context is required.");
  const records=csvRecords(contents);if(records.length<2)throw new Error("LGD admin CSV requires a header and rows.");
  const headers=records[0].map(x=>x.trim());const idx=Object.fromEntries(headers.map((h,i)=>[h,i]));
  const required=unitType==="district"?["district_code","district_name"]:["district_code","district_name","subdistrict_code","subdistrict_name"];
  for(const key of required)if(idx[key]===undefined)throw new Error("Missing LGD column: "+key);
  const seen=new Set<string>();
  return records.slice(1).map((cells,i)=>{
    const get=(key:string)=>idx[key]===undefined?"":(cells[idx[key]]??"").trim();
    const districtCode=get("district_code"),districtName=get("district_name");
    const unitCode=unitType==="district"?districtCode:get("subdistrict_code");
    const unitName=unitType==="district"?districtName:get("subdistrict_name");
    const unitNameLocal=unitType==="district"?get("district_name_local"):get("subdistrict_name_local");
    const unitVersion=unitType==="district"?get("district_version"):get("subdistrict_version");
    if(!districtCode||!districtName||!unitCode||!unitName)throw new Error("Record "+(i+2)+": required LGD administrative identity/name missing.");
    if(unitName.length>160||unitNameLocal.length>160)throw new Error("Record "+(i+2)+": administrative name exceeds 160 characters.");
    const identity=unitType+":"+options.stateCode+":"+unitCode;if(seen.has(identity))throw new Error("Duplicate LGD admin identity: "+identity);seen.add(identity);
    return {unitType,stateCode:options.stateCode.trim(),stateName:options.stateName.trim(),districtCode,districtName,unitCode,
      parentUnitCode:unitType==="subdistrict"?districtCode:null,unitName,unitNameLocal:unitNameLocal||null,unitVersion:unitVersion||null};
  });
}
