import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

type LgdRow = {
  village_code: string; village_name: string; subdistrict_code: string;
  subdistrict_name: string; district_code: string; district_name: string;
  state_code: string; state_name: string; village_status: string;
};
type CrosswalkRow = {
  geoname_id: string; village_code: string; reviewed_subdistrict_code: string;
  review_reference: string; reviewer_id: string; reviewed_at: string; locality_type: string;
};
type Candidate = {
  localityName: string; localityType: "village" | "town" | "city";
  subdistrictName: string; districtName: string; stateProvinceName: string;
  countryName: "India"; countryCode: "IN"; latitude: number; longitude: number;
  elevationMeters: number; timeZone: string; sourceProvider: "geonames";
  sourcePlaceId: string; sourceEvidenceUrl: string; verificationStatus: "pending";
  administrativeHierarchy: Array<{ level: string; name: string; code?: string }>;
  importReviewReference: string; crosswalkReviewerId: string; crosswalkReviewedAt: string;
};


export type SourceManifest = {
  generatedAt: string;
  attribution: { geonames: string; lgd: string };
  sources: {
    lgd: { sourceUrl: string; releaseDate: string; sha256: string };
    geonames: { sourceUrl: string; releaseDate: string; sha256: string };
    crosswalk: { sha256: string; rowCount: number };
  };
};
function sourceSha256(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}
export function buildSourceManifest(input: {
  lgdText: string; geoText: string; crosswalkText: string; lgdSourceUrl: string; geoSourceUrl: string;
  lgdReleaseDate: string; geoReleaseDate: string; generatedAt?: string;
}): SourceManifest {
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z")) && new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
  const validHttps = (value: string) => { try { return new URL(value).protocol === "https:"; } catch { return false; } };
  if (!validDate(input.lgdReleaseDate) || !validDate(input.geoReleaseDate)) throw new Error("Source release dates must use valid YYYY-MM-DD dates.");
  if (!validHttps(input.lgdSourceUrl) || !validHttps(input.geoSourceUrl)) throw new Error("Source URLs must use HTTPS.");
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const generatedAtMatch = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.exec(generatedAt);
  const generatedAtDate = generatedAtMatch ? new Date(Date.UTC(Number(generatedAtMatch[1]), Number(generatedAtMatch[2]) - 1, Number(generatedAtMatch[3]))) : null;
  if (!generatedAtMatch || !generatedAtDate || generatedAtDate.toISOString().slice(0, 10) !== `${generatedAtMatch[1]}-${generatedAtMatch[2]}-${generatedAtMatch[3]}` || !Number.isFinite(Date.parse(generatedAt))) {
    throw new Error("Manifest generatedAt must be a valid ISO-8601 timestamp with seconds and timezone.");
  }
  return {
    generatedAt,
    attribution: {
      lgd: "Local Government Directory, Ministry of Panchayati Raj, Government of India",
      geonames: "GeoNames geographical database; CC BY 4.0 attribution required (https://www.geonames.org/)",
    },
    sources: {
      lgd: { sourceUrl: input.lgdSourceUrl, releaseDate: input.lgdReleaseDate, sha256: sourceSha256(input.lgdText) },
      geonames: { sourceUrl: input.geoSourceUrl, releaseDate: input.geoReleaseDate, sha256: sourceSha256(input.geoText) },
      crosswalk: { sha256: sourceSha256(input.crosswalkText), rowCount: csvObjects(input.crosswalkText).length },
    },
  };
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.length === 0) quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); if (row.some(v => v.trim())) rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (quoted) throw new Error("CSV contains an unterminated quoted field.");
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); if (row.some(v => v.trim())) rows.push(row); }
  return rows;
}
export function csvObjects(text: string): Array<Record<string, string>> {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error("CSV is empty.");
  const headers = rows[0].map((h, index) => (index === 0 ? h.replace(/^\uFEFF/, "") : h).trim());
  if (headers.some((header) => !header)) throw new Error("CSV contains an empty column header.");
  const seenHeaders = new Set<string>();
  for (const header of headers) {
    const normalized = header.toLowerCase();
    if (seenHeaders.has(normalized)) throw new Error("CSV contains duplicate column headers.");
    seenHeaders.add(normalized);
  }
  return rows.slice(1).map((values, index) => {
    if (values.length !== headers.length) throw new Error(`CSV row ${index + 2} has ${values.length} cells; expected ${headers.length}.`);
    return Object.fromEntries(headers.map((header, i) => [header, values[i].trim()]));
  });
}
function required(row: Record<string, string>, key: string, context: string): string {
  const value = row[key]?.trim();
  if (!value) throw new Error(`${context}: required field "${key}" is empty.`);
  return value;
}
function geonamesRows(text: string): Map<string, Record<string, string>> {
  const result = new Map<string, Record<string, string>>();
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const v = line.split("\t");
    if (v.length !== 19) {
      throw new Error(`GeoNames row ${index + 1} has ${v.length} columns; expected 19.`);
    }
    const id = v[0]?.trim();
    if (!/^\d+$/.test(id)) {
      throw new Error(`GeoNames row ${index + 1} has an invalid numeric place ID.`);
    }
    if (result.has(id)) {
      throw new Error(`GeoNames extract contains duplicate place ID "${id}".`);
    }
    result.set(id, {
      id, name: v[1], latitude: v[4], longitude: v[5],
      featureClass: v[6], featureCode: v[7], countryCode: v[8], admin1: v[10],
      admin2: v[11], elevation: v[15], dem: v[16], timeZone: v[17],
    });
  }
  if (!result.size) throw new Error("GeoNames extract contains no valid rows.");
  return result;
}
export function buildCandidates(lgdRows: Array<Record<string,string>>, geoText: string, crosswalkRows: Array<Record<string,string>>): { candidates: Candidate[]; rejected: Array<{ geonameId: string; reason: string }> } {
  const lgd = new Map<string, LgdRow>();
  for (const row of lgdRows) {
    const villageCode = required(row, "village_code", "LGD");
    if (lgd.has(villageCode)) throw new Error(`LGD contains duplicate village_code "${villageCode}".`);
    lgd.set(villageCode, {
      village_code: villageCode, village_name: required(row,"village_name","LGD"),
      subdistrict_code: required(row,"subdistrict_code","LGD"), subdistrict_name: required(row,"subdistrict_name","LGD"),
      district_code: required(row,"district_code","LGD"), district_name: required(row,"district_name","LGD"),
      state_code: required(row,"state_code","LGD"), state_name: required(row,"state_name","LGD"),
      village_status: required(row,"village_status","LGD"),
    });
  }
  const subdistricts = new Map<string, LgdRow>();
  const districts = new Map<string, { district_name: string; state_code: string; state_name: string }>();
  for (const unit of lgd.values()) {
    const district = districts.get(unit.district_code);
    if (district && (district.district_name !== unit.district_name || district.state_code !== unit.state_code || district.state_name !== unit.state_name)) {
      throw new Error(`LGD district code "${unit.district_code}" has conflicting name or state hierarchy.`);
    }
    if (!district) districts.set(unit.district_code, { district_name: unit.district_name, state_code: unit.state_code, state_name: unit.state_name });
    const prior = subdistricts.get(unit.subdistrict_code);
    if (prior && (prior.subdistrict_name !== unit.subdistrict_name || prior.district_code !== unit.district_code || prior.state_code !== unit.state_code)) {
      throw new Error(`LGD subdistrict code "${unit.subdistrict_code}" has conflicting parent hierarchy.`);
    }
    if (!prior) subdistricts.set(unit.subdistrict_code, unit);
  }
  const geo = geonamesRows(geoText), candidates: Candidate[] = [], rejected: Array<{geonameId:string;reason:string}> = [];
  const seen = new Set<string>();
  const seenVillageCodes = new Set<string>();
  for (const [rowIndex, crosswalk] of crosswalkRows.entries()) {
    const id = crosswalk.geoname_id?.trim() || `(row ${rowIndex + 2})`;
    try {
    if (id.startsWith("(row ")) throw new Error('Crosswalk: required field "geoname_id" is empty.');
    if (seen.has(id)) { rejected.push({geonameId:id,reason:"duplicate GeoNames ID in crosswalk"}); continue; }
    seen.add(id);
    const place = geo.get(id);
    if (!place) { rejected.push({geonameId:id,reason:"GeoNames ID not found in India extract"}); continue; }
    const kind = required(crosswalk,"locality_type","Crosswalk");
    if (!["village", "town", "city"].includes(kind)) { rejected.push({geonameId:id,reason:"locality_type must be village, town or city"}); continue; }
    const reviewedSubdistrictCode = required(crosswalk,"reviewed_subdistrict_code","Crosswalk");
    let unit: LgdRow | undefined;
    let villageCodeForCandidate: string | null = null;
    if (kind === "village") {
      const villageCode = required(crosswalk,"village_code","Crosswalk");
      villageCodeForCandidate = villageCode;
      unit = lgd.get(villageCode);
      if (!unit) { rejected.push({geonameId:id,reason:"LGD village code not found"}); continue; }
      if (unit.village_status.toLowerCase() !== "inhabitant") { rejected.push({geonameId:id,reason:"LGD village is not marked Inhabitant"}); continue; }
      if (unit.subdistrict_code !== reviewedSubdistrictCode) { rejected.push({geonameId:id,reason:"reviewed subdistrict code does not match LGD village hierarchy"}); continue; }
    } else {
      if (crosswalk.village_code?.trim()) { rejected.push({geonameId:id,reason:"urban locality crosswalk must not contain a village_code"}); continue; }
      unit = subdistricts.get(reviewedSubdistrictCode);
      if (!unit) { rejected.push({geonameId:id,reason:"reviewed urban subdistrict code not found in LGD hierarchy"}); continue; }
    }
    if (place.countryCode !== "IN") { rejected.push({geonameId:id,reason:"GeoNames country code is not IN"}); continue; }
    if (place.featureClass !== "P") { rejected.push({geonameId:id,reason:"GeoNames feature is not a populated place"}); continue; }
    const allowedFeatures = kind === "village" ? ["PPL", "PPLL"] : ["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC"];
    if (!allowedFeatures.includes(place.featureCode)) { rejected.push({geonameId:id,reason:`GeoNames feature code is not accepted for locality_type=${kind}`}); continue; }
    if (!place.latitude?.trim() || !place.longitude?.trim()) {
      rejected.push({geonameId:id,reason:"missing latitude or longitude"}); continue;
    }
    const latitude = Number(place.latitude), longitude = Number(place.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      rejected.push({geonameId:id,reason:"invalid WGS84 coordinates"}); continue;
    }
    const validElevation = (value: string | undefined) => {
      if (!value?.trim()) return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) && parsed >= -500 && parsed <= 9000 ? parsed : null;
    };
    // GeoNames field 15 is explicit elevation; field 16 is its DEM elevation.
    // Prefer explicit elevation, then use the source-provided DEM value.
    const elevationMeters = validElevation(place.elevation) ?? validElevation(place.dem);
    if (elevationMeters === null) {
      rejected.push({geonameId:id,reason:"missing or invalid source-backed elevation/DEM"}); continue;
    }
    if (!place.timeZone || !/^[A-Za-z_+-]+\/[A-Za-z0-9_+.-]+(?:\/[A-Za-z0-9_+.-]+)?$/.test(place.timeZone)) {
      rejected.push({geonameId:id,reason:"missing or invalid IANA timezone"}); continue;
    }
    try { new Intl.DateTimeFormat("en-US", { timeZone: place.timeZone }).format(new Date(0)); }
    catch { rejected.push({geonameId:id,reason:"timezone is not supported by the IANA timezone database"}); continue; }
    const name = place.name?.trim();
    if (!name || name.length < 2) { rejected.push({geonameId:id,reason:"missing locality name"}); continue; }
    const reviewReference = required(crosswalk,"review_reference","Crosswalk");
    let evidenceUrl: URL;
    try { evidenceUrl = new URL(reviewReference); } catch { rejected.push({geonameId:id,reason:"review reference must be an HTTPS evidence URL"}); continue; }
    if (evidenceUrl.protocol !== "https:") { rejected.push({geonameId:id,reason:"review reference must be an HTTPS evidence URL"}); continue; }
    const reviewerId = required(crosswalk,"reviewer_id","Crosswalk").trim();
    if (reviewerId.length < 2 || reviewerId.length > 200) { rejected.push({geonameId:id,reason:"reviewer_id must contain 2 to 200 characters"}); continue; }
    const reviewedAt = required(crosswalk,"reviewed_at","Crosswalk");
    const reviewedAtMatch = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.exec(reviewedAt);
    const reviewedAtDate = reviewedAtMatch ? new Date(Date.UTC(Number(reviewedAtMatch[1]), Number(reviewedAtMatch[2]) - 1, Number(reviewedAtMatch[3]))) : null;
    if (!reviewedAtMatch || !reviewedAtDate || reviewedAtDate.toISOString().slice(0, 10) !== `${reviewedAtMatch[1]}-${reviewedAtMatch[2]}-${reviewedAtMatch[3]}` || !Number.isFinite(Date.parse(reviewedAt))) { rejected.push({geonameId:id,reason:"reviewed_at must be a valid ISO-8601 timestamp with seconds and timezone"}); continue; }
    if (villageCodeForCandidate && seenVillageCodes.has(villageCodeForCandidate)) {
      rejected.push({geonameId:id,reason:"duplicate LGD village code in crosswalk"});
      continue;
    }
    candidates.push({
      localityName:name, localityType:kind as Candidate["localityType"], subdistrictName:unit.subdistrict_name,
      districtName:unit.district_name, stateProvinceName:unit.state_name,
      countryName:"India", countryCode:"IN", latitude, longitude,
      elevationMeters,
      timeZone:place.timeZone, sourceProvider:"geonames", sourcePlaceId:`geonames:${id}`,
      sourceEvidenceUrl:`https://www.geonames.org/${id}/`, verificationStatus:"pending",
      administrativeHierarchy:[
        {level:"locality",name,code:id},
        {level:"subdistrict",name:unit.subdistrict_name,code:unit.subdistrict_code},
        {level:"district",name:unit.district_name,code:unit.district_code},
        {level:"state",name:unit.state_name,code:unit.state_code},
        {level:"country",name:"India",code:"IN"},
      ],
      importReviewReference:evidenceUrl.toString(), crosswalkReviewerId:reviewerId, crosswalkReviewedAt:reviewedAt,
    });
    if (villageCodeForCandidate) seenVillageCodes.add(villageCodeForCandidate);
    } catch (error) {
      rejected.push({ geonameId: id, reason: error instanceof Error ? error.message : "invalid crosswalk row" });
    }
  }
  return { candidates, rejected };
}
function arg(name: string): string {
  const index = process.argv.indexOf(name);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing required argument ${name}`);
  return process.argv[index + 1];
}
async function main() {
  const lgdPath=arg("--lgd"), geoPath=arg("--geonames"), crosswalkPath=arg("--crosswalk"), outPath=arg("--out");
  const lgdSourceUrl=arg("--lgd-source-url"), geoSourceUrl=arg("--geonames-source-url");
  const lgdReleaseDate=arg("--lgd-release-date"), geoReleaseDate=arg("--geonames-release-date");
  const [lgdText,geoText,crosswalkText]=await Promise.all([readFile(lgdPath,"utf8"),readFile(geoPath,"utf8"),readFile(crosswalkPath,"utf8")]);
  const result=buildCandidates(csvObjects(lgdText),geoText,csvObjects(crosswalkText));
  const manifest=buildSourceManifest({lgdText,geoText,crosswalkText,lgdSourceUrl,geoSourceUrl,lgdReleaseDate,geoReleaseDate});
  await writeFile(outPath,result.candidates.map(item=>JSON.stringify(item)).join("\n")+(result.candidates.length?"\n":""),"utf8");
  const manifestPath=outPath+".manifest.json";
  await writeFile(manifestPath,JSON.stringify(manifest,null,2)+"\n","utf8");
  const rejectedPath=outPath+".rejected.json";
  await writeFile(rejectedPath,JSON.stringify(result.rejected,null,2)+"\n","utf8");
  console.log(JSON.stringify({candidates:result.candidates.length,rejected:result.rejected.length,output:outPath,rejectedOutput:rejectedPath,manifest:manifestPath,mode:"file-only; no database connection or writes"},null,2));
}
if (process.argv[1]?.endsWith("build-india-birth-place-candidates.ts")) {
  main().catch(error=>{ console.error(error instanceof Error?error.message:error); process.exitCode=1; });
}
