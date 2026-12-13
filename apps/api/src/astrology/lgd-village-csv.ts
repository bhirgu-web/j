export interface LgdVillageRow {
  stateCode: string; stateName: string;
  districtCode: string; districtName: string;
  subdistrictCode: string; subdistrictName: string;
  villageCode: string; villageName: string; villageNameLocal: string | null;
  villageStatus: "Inhabitant" | "Un-Inhabitant" | "Forest";
  villageVersion: string | null;
}
const required = ["village_code","village_name","subdistrict_code","subdistrict_name","district_code","district_name","state_code","state_name","village_name_local","village_status","village_version"] as const;

/** RFC-4180 compatible single-record CSV parser, including quoted commas and escaped quotes. */
function parseCsvRecord(line: string, lineNumber: number): string[] {
  const fields: string[] = []; let value = ""; let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"') {
      if (value.length) throw new Error(`Line ${lineNumber}: quote inside unquoted CSV field.`);
      quoted = true;
    } else if (char === ",") { fields.push(value); value = ""; }
    else value += char;
  }
  if (quoted) throw new Error(`Line ${lineNumber}: unterminated quoted CSV field.`);
  fields.push(value);
  return fields;
}

export function parseLgdVillageCsv(contents: string): LgdVillageRow[] {
  const lines = contents.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.length > 0);
  if (lines.length < 2) throw new Error("LGD CSV must contain a header and at least one village row.");
  const headers = parseCsvRecord(lines[0], 1).map((h) => h.trim());
  for (const name of required) if (!headers.includes(name)) throw new Error(`LGD CSV is missing required column: ${name}.`);
  const index = Object.fromEntries(headers.map((h, i) => [h, i])) as Record<string, number>;
  const seen = new Set<string>();
  return lines.slice(1).map((line, offset) => {
    const lineNumber = offset + 2; const cells = parseCsvRecord(line, lineNumber);
    const get = (key: typeof required[number]) => (cells[index[key]] ?? "").trim();
    const row = {
      stateCode:get("state_code"), stateName:get("state_name"), districtCode:get("district_code"),
      districtName:get("district_name"), subdistrictCode:get("subdistrict_code"), subdistrictName:get("subdistrict_name"),
      villageCode:get("village_code"), villageName:get("village_name"), villageNameLocal:get("village_name_local") || null,
      villageStatus:get("village_status") as LgdVillageRow["villageStatus"], villageVersion:get("village_version") || null,
    };
    for (const [field, value] of Object.entries(row)) {
      if (field === "villageNameLocal" || field === "villageVersion") continue;
      if (typeof value !== "string" || value.trim().length < 1) throw new Error(`Line ${lineNumber}: ${field} is required.`);
    }
    if (row.villageName.length > 160 || (row.villageNameLocal?.length ?? 0) > 160) throw new Error(`Line ${lineNumber}: village name exceeds 160 characters.`);
    if (!["Inhabitant","Un-Inhabitant","Forest"].includes(row.villageStatus)) throw new Error(`Line ${lineNumber}: unsupported village status.`);
    const identity = `${row.stateCode}:${row.villageCode}`;
    if (seen.has(identity)) throw new Error(`Line ${lineNumber}: duplicate LGD village identity ${identity}.`);
    seen.add(identity);
    return row;
  });
}
