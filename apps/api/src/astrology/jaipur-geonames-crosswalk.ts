import { parseCsvRecords, type LgdVillageRow } from "./lgd-village-csv";

export interface JaipurGeoNamesCrosswalkRow {
  villageCode: string;
  subdistrictCode: string;
  geonameId: string | null;
  reviewReference: string | null;
  reviewerId: string | null;
  reviewedAt: string | null;
  localityType: "village";
  lgdVillageName: string;
  subdistrictName: string;
  districtName: string;
}
export interface JaipurGeoNamesCrosswalkResult {
  totalRows: number;
  reviewedRows: JaipurGeoNamesCrosswalkRow[];
  unresolvedRows: JaipurGeoNamesCrosswalkRow[];
}

/**
 * Validates the human-reviewed Jaipur LGD→GeoNames worksheet.
 * It deliberately returns mappings only: coordinates, elevation and timezone
 * must still be resolved from the cited GeoNames record and independently checked.
 */
export function parseJaipurGeoNamesCrosswalkCsv(
  contents: string,
  lgdVillageRows: LgdVillageRow[],
): JaipurGeoNamesCrosswalkResult {
  const records = parseCsvRecords(contents);
  if (records.length < 2) throw new Error("Jaipur crosswalk must contain a header and village rows.");
  const headers = records[0].map((value) => value.trim());
  const required = [
    "geoname_id", "village_code", "reviewed_subdistrict_code", "review_reference",
    "reviewer_id", "reviewed_at", "locality_type", "lgd_village_name",
    "lgd_subdistrict_name", "lgd_district_name", "lgd_village_status",
  ];
  for (const name of required) if (!headers.includes(name)) throw new Error("Jaipur crosswalk is missing required column: " + name + ".");
  const index = Object.fromEntries(headers.map((name, i) => [name, i])) as Record<string, number>;
  const get = (cells: string[], name: string) => (cells[index[name]] ?? "").trim();
  const expected = new Map<string, LgdVillageRow>();
  for (const row of lgdVillageRows) {
    if (row.villageStatus !== "Inhabitant") continue;
    const key = row.villageCode;
    if (expected.has(key)) throw new Error("LGD input contains duplicate Jaipur village code " + key + ".");
    expected.set(key, row);
  }
  if (!expected.size) throw new Error("No inhabited Jaipur LGD villages were supplied for crosswalk validation.");
  const seenVillages = new Set<string>();
  const seenGeoNames = new Set<string>();
  const reviewedRows: JaipurGeoNamesCrosswalkRow[] = [];
  const unresolvedRows: JaipurGeoNamesCrosswalkRow[] = [];

  for (const [offset, cells] of records.slice(1).entries()) {
    const line = offset + 2;
    const villageCode = get(cells, "village_code");
    const source = expected.get(villageCode);
    if (!source) throw new Error("Line " + line + ": village_code is not an inhabited village in the supplied Jaipur LGD dataset.");
    if (seenVillages.has(villageCode)) throw new Error("Line " + line + ": duplicate LGD village code " + villageCode + ".");
    seenVillages.add(villageCode);
    const subdistrictCode = get(cells, "reviewed_subdistrict_code");
    if (subdistrictCode !== source.subdistrictCode) throw new Error("Line " + line + ": reviewed subdistrict code does not match LGD hierarchy.");
    if (get(cells, "lgd_village_name") !== source.villageName ||
        get(cells, "lgd_subdistrict_name") !== source.subdistrictName ||
        get(cells, "lgd_district_name") !== source.districtName ||
        get(cells, "lgd_village_status") !== source.villageStatus) {
      throw new Error("Line " + line + ": worksheet LGD names/status do not match the source dataset.");
    }
    if (get(cells, "locality_type") !== "village") throw new Error("Line " + line + ": Jaipur pilot locality_type must be village.");

    const raw = {
      geonameId: get(cells, "geoname_id"),
      reviewReference: get(cells, "review_reference"),
      reviewerId: get(cells, "reviewer_id"),
      reviewedAt: get(cells, "reviewed_at"),
    };
    const present = Object.values(raw).filter(Boolean).length;
    if (present !== 0 && present !== 4) throw new Error("Line " + line + ": a reviewed mapping must include GeoNames ID, HTTPS evidence, reviewer ID and review timestamp together.");
    let geonameId: string | null = null;
    let reviewReference: string | null = null;
    let reviewerId: string | null = null;
    let reviewedAt: string | null = null;
    if (present === 4) {
      if (!/^\\d{1,20}$/.test(raw.geonameId) || /^0+$/.test(raw.geonameId)) throw new Error("Line " + line + ": GeoNames ID must be a positive numeric identifier.");
      if (seenGeoNames.has(raw.geonameId)) throw new Error("Line " + line + ": GeoNames ID is already mapped to another LGD village.");
      let evidence: URL;
      try { evidence = new URL(raw.reviewReference); } catch { throw new Error("Line " + line + ": review_reference must be a valid HTTPS URL."); }
      if (evidence.protocol !== "https:" || !evidence.hostname || evidence.username || evidence.password) throw new Error("Line " + line + ": review_reference must be a credential-free HTTPS URL.");
      if (raw.reviewerId.length < 2 || raw.reviewerId.length > 128) throw new Error("Line " + line + ": reviewer_id is required.");
      const timestamp = Date.parse(raw.reviewedAt);
      if (!Number.isFinite(timestamp) || !/^\\d{4}-\\d{2}-\\d{2}T/.test(raw.reviewedAt)) throw new Error("Line " + line + ": reviewed_at must be an ISO-8601 timestamp.");
      geonameId = raw.geonameId;
      reviewReference = evidence.toString();
      reviewerId = raw.reviewerId;
      reviewedAt = new Date(timestamp).toISOString();
      seenGeoNames.add(geonameId);
    }
    const result: JaipurGeoNamesCrosswalkRow = {
      villageCode, subdistrictCode, geonameId, reviewReference, reviewerId, reviewedAt,
      localityType: "village", lgdVillageName: source.villageName,
      subdistrictName: source.subdistrictName, districtName: source.districtName,
    };
    (present === 4 ? reviewedRows : unresolvedRows).push(result);
  }
  if (seenVillages.size !== expected.size) {
    const missing = [...expected.keys()].filter((code) => !seenVillages.has(code));
    throw new Error("Jaipur crosswalk is missing " + missing.length + " inhabited LGD village rows.");
  }
  return { totalRows: seenVillages.size, reviewedRows, unresolvedRows };
}
