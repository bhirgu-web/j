export interface LgdVillageRow {
  stateCode: string; stateName: string;
  districtCode: string; districtName: string;
  subdistrictCode: string; subdistrictName: string;
  villageCode: string; villageName: string; villageNameLocal: string | null;
  villageStatus: "Inhabitant" | "Un-Inhabitant" | "Forest";
  villageVersion: string | null;
}
export interface LgdCsvOptions { stateCode?: string; stateName?: string; }
const required = ["village_code","village_name","subdistrict_code","subdistrict_name","district_code","district_name","village_status"] as const;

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

/**
 * Accepts both the builder-ready schema (state columns included) and the raw
 * normalized LGD village extract (state supplied by trusted dataset context).
 * State context is mandatory when the CSV does not contain state_code/name.
 */
export function parseLgdVillageCsv(contents: string, options: LgdCsvOptions = {}): LgdVillageRow[] {
  const lines = contents.replace(/^\\uFEFF/, "").split(/\\r?\\n/).filter((line) => line.length > 0);
  if (lines.length < 2) throw new Error("LGD CSV must contain a header and at least one village row.");
  const headers = parseCsvRecord(lines[0], 1).map((h) => h.trim());
  for (const name of required) if (!headers.includes(name)) throw new Error(`LGD CSV is missing required column: ${name}.`);
  const hasStateCode = headers.includes("state_code"), hasStateName = headers.includes("state_name");
  if (hasStateCode !== hasStateName) throw new Error("LGD CSV must include both state_code and state_name, or neither.");
  if (!hasStateCode && (!options.stateCode?.trim() || !options.stateName?.trim())) {
    throw new Error("Raw LGD CSV requires trusted stateCode and stateName options.");
  }
  const index = Object.fromEntries(headers.map((h, i) => [h, i])) as Record<string, number>;
  const getCell = (cells: string[], key: string) => index[key] === undefined ? "" : (cells[index[key]] ?? "").trim();
  const seen = new Set<string>();
  return lines.slice(1).map((line, offset) => {
    const lineNumber = offset + 2; const cells = parseCsvRecord(line, lineNumber);
    const row = {
      stateCode: getCell(cells, "state_code") || options.stateCode?.trim() || "",
      stateName: getCell(cells, "state_name") || options.stateName?.trim() || "",
      districtCode:getCell(cells,"district_code"), districtName:getCell(cells,"district_name"),
      subdistrictCode:getCell(cells,"subdistrict_code"), subdistrictName:getCell(cells,"subdistrict_name"),
      villageCode:getCell(cells,"village_code"), villageName:getCell(cells,"village_name"),
      villageNameLocal:getCell(cells,"village_name_local") || null,
      villageStatus:getCell(cells,"village_status") as LgdVillageRow["villageStatus"],
      villageVersion:getCell(cells,"village_version") || null,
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
