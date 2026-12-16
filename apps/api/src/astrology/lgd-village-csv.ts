export interface LgdVillageRow {
  stateCode: string; stateName: string;
  districtCode: string; districtName: string;
  subdistrictCode: string; subdistrictName: string;
  villageCode: string; villageName: string; villageNameLocal: string | null;
  villageStatus: "Inhabitant" | "Un-Inhabitant" | "Forest";
  villageVersion: string | null;
}
export interface LgdCsvOptions { stateCode?: string; stateName?: string; }

/** Validate that each LGD district and subdistrict identity has one consistent parent/name. */
export function validateLgdVillageHierarchy(rows: LgdVillageRow[]): void {
  const districts = new Map<string, string>();
  const subdistricts = new Map<string, string>();
  rows.forEach((row, index) => {
    const record = index + 2;
    const districtKey = `${row.stateCode}:${row.districtCode}`;
    const districtValue = row.districtName.trim().toLocaleLowerCase();
    const previousDistrict = districts.get(districtKey);
    if (previousDistrict !== undefined && previousDistrict !== districtValue) {
      throw new Error(`Record ${record}: district ${row.districtCode} has conflicting names.`);
    }
    districts.set(districtKey, districtValue);
    const subdistrictKey = `${row.stateCode}:${row.subdistrictCode}`;
    const subdistrictValue = `${row.districtCode}:${row.subdistrictName.trim().toLocaleLowerCase()}`;
    const previousSubdistrict = subdistricts.get(subdistrictKey);
    if (previousSubdistrict !== undefined && previousSubdistrict !== subdistrictValue) {
      throw new Error(`Record ${record}: subdistrict ${row.subdistrictCode} has conflicting parent or name.`);
    }
    subdistricts.set(subdistrictKey, subdistrictValue);
  });
}

/** RFC-4180-style record parser: commas and line breaks inside quoted fields are preserved. */
export function parseCsvRecords(contents: string): string[][] {
  const input=contents.replace(/^\uFEFF/,"");
  const records:string[][]=[]; let fields:string[]=[]; let value=""; let quoted=false; let closedQuote=false;
  const pushField=()=>{fields.push(value);value="";closedQuote=false;};
  const pushRecord=()=>{pushField();if(fields.some((field)=>field.length>0))records.push(fields);fields=[];};
  for(let i=0;i<input.length;i++){
    const c=input[i];
    if(quoted){
      if(c==='"'&&input[i+1]==='"'){value+='"';i++;}
      else if(c==='"'){quoted=false;closedQuote=true;}
      else value+=c;
      continue;
    }
    if(closedQuote&&c!==","&&c!=="\r"&&c!=="\n"&&c!==" "&&c!=="\t")throw new Error("Malformed CSV: unexpected character after closing quote.");
    if(c==='"'){
      if(value.length>0||closedQuote)throw new Error("Malformed CSV: quote inside unquoted field.");
      quoted=true;
    }else if(c===",")pushField();
    else if(c==="\n")pushRecord();
    else if(c==="\r"){if(input[i+1]==="\n")i++;pushRecord();}
    else if(!closedQuote)value+=c;
  }
  if(quoted)throw new Error("Malformed CSV: unterminated quoted field.");
  if(value.length||fields.length)pushRecord();
  return records;
}

/** Supports builder-ready and raw normalized LGD CSV with trusted state context. */
export function parseLgdVillageCsv(contents: string, options: LgdCsvOptions = {}): LgdVillageRow[] {
  const records=parseCsvRecords(contents);
  if(records.length<2)throw new Error("LGD CSV must contain a header and at least one village row.");
  const headers=records[0].map((h)=>h.trim());
  for(const name of ["village_code","village_name","subdistrict_code","subdistrict_name","district_code","district_name","village_status"]){
    if(!headers.includes(name))throw new Error("LGD CSV is missing required column: "+name+".");
  }
  const hasStateCode=headers.includes("state_code"),hasStateName=headers.includes("state_name");
  if(hasStateCode!==hasStateName)throw new Error("LGD CSV must include both state_code and state_name, or neither.");
  if(!hasStateCode&&(!options.stateCode?.trim()||!options.stateName?.trim()))throw new Error("Raw LGD CSV requires trusted stateCode and stateName options.");
  const index=Object.fromEntries(headers.map((h,i)=>[h,i])) as Record<string,number>;
  const getCell=(cells:string[],key:string)=>(index[key]===undefined?"":(cells[index[key]]??"").trim());
  const seen=new Set<string>();
  return records.slice(1).map((cells,offset)=>{
    const recordNumber=offset+2;
    const row:LgdVillageRow={
      stateCode:getCell(cells,"state_code")||options.stateCode?.trim()||"",
      stateName:getCell(cells,"state_name")||options.stateName?.trim()||"",
      districtCode:getCell(cells,"district_code"),districtName:getCell(cells,"district_name"),
      subdistrictCode:getCell(cells,"subdistrict_code"),subdistrictName:getCell(cells,"subdistrict_name"),
      villageCode:getCell(cells,"village_code"),villageName:getCell(cells,"village_name"),
      villageNameLocal:getCell(cells,"village_name_local")||null,
      villageStatus:getCell(cells,"village_status") as LgdVillageRow["villageStatus"],
      villageVersion:getCell(cells,"village_version")||null,
    };
    for(const [field,value] of Object.entries(row)){
      if(field==="villageNameLocal"||field==="villageVersion")continue;
      if(typeof value!=="string"||value.trim().length<1)throw new Error("Record "+recordNumber+": "+field+" is required.");
    }
    if(row.villageName.length>160||(row.villageNameLocal?.length??0)>160)throw new Error("Record "+recordNumber+": village name exceeds 160 characters.");
    if(!["Inhabitant","Un-Inhabitant","Forest"].includes(row.villageStatus))throw new Error("Record "+recordNumber+": unsupported village status.");
    const identity=row.stateCode+":"+row.villageCode;
    if(seen.has(identity))throw new Error("Record "+recordNumber+": duplicate LGD village identity "+identity+".");
    seen.add(identity);return row;
  });
}

export interface LgdVillageDatasetSummary {
  rows: number;
  districts: number;
  subdistricts: number;
  localNameRows: number;
  localNameCoveragePercent: number;
  counts: Record<LgdVillageRow["villageStatus"], number>;
}

/** Deterministic coverage summary shared by the importer and its unit tests. */
export function summarizeLgdVillageRows(rows: LgdVillageRow[]): LgdVillageDatasetSummary {
  if (rows.length === 0) throw new Error("Cannot summarize an empty LGD village dataset.");
  const counts: LgdVillageDatasetSummary["counts"] = { Inhabitant: 0, "Un-Inhabitant": 0, Forest: 0 };
  const districts = new Set<string>();
  const subdistricts = new Set<string>();
  let localNameRows = 0;
  for (const row of rows) {
    counts[row.villageStatus] += 1;
    districts.add(row.stateCode + ":" + row.districtCode);
    subdistricts.add(row.stateCode + ":" + row.subdistrictCode);
    if (row.villageNameLocal?.trim()) localNameRows += 1;
  }
  return {
    rows: rows.length,
    districts: districts.size,
    subdistricts: subdistricts.size,
    localNameRows,
    localNameCoveragePercent: Number(((localNameRows / rows.length) * 100).toFixed(2)),
    counts,
  };
}
