import type { JaipurGeoNamesCrosswalkResult } from "./jaipur-geonames-crosswalk";
import { resolveGeoNamesRecords, resolveGeoNamesRecordsFromLines, resolveGeoNamesRecordsFromAsyncLines, type GeoNamesRecord } from "./geonames-record";

export interface JaipurGeoNamesCandidate {
  villageCode: string;
  subdistrictCode: string;
  geonameId: string;
  lgdVillageName: string;
  geoNamesName: string;
  geoNamesAsciiName: string;
  alternateNames: string[];
  nameEvidenceMatch: boolean;
  latitude: number;
  longitude: number;
  geoNamesElevationMeters: number | null;
  geoNamesDemMeters: number | null;
  geoNamesTimezone: string | null;
  featureCode: string;
  countryCode: "IN";
  reviewReference: string;
  reviewerId: string;
  reviewedAt: string;
  lifecycle: "candidate_needs_independent_review";
  calculationReady: false;
}

export interface JaipurGeoNamesResolution {
  reviewedMappings: number;
  resolvedCandidates: JaipurGeoNamesCandidate[];
  unresolvedMappings: number;
  rejectedMappings: { geonameId: string; reason: string }[];
}

/**
 * Resolve only explicit, human-reviewed GeoNames IDs.
 * A resolved source record remains a candidate and is never calculation-ready.
 */
export function resolveJaipurGeoNamesCandidates(
  crosswalk: JaipurGeoNamesCrosswalkResult,
  geoNamesSource: string | Iterable<string>,
): JaipurGeoNamesResolution {
  const resolvedCandidates: JaipurGeoNamesCandidate[] = [];
  const rejectedMappings: { geonameId: string; reason: string }[] = [];
  const ids = crosswalk.reviewedRows.map((row) => row.geonameId!);
  const records = typeof geoNamesSource === "string"
    ? resolveGeoNamesRecords(geoNamesSource, ids)
    : resolveGeoNamesRecordsFromLines(geoNamesSource, ids);
  for (const mapping of crosswalk.reviewedRows) {
    const record: GeoNamesRecord | undefined = records.get(mapping.geonameId!);
    if (!record) {
      rejectedMappings.push({ geonameId: mapping.geonameId!, reason: "GeoNames ID was not found in the supplied dataset." });
      continue;
    }
    if (record.countryCode !== "IN") {
      rejectedMappings.push({ geonameId: record.geonameId, reason: "Record country is not India (IN)." });
      continue;
    }
    if (record.featureClass !== "P" || !/^PPL[A-Z0-9]*$/.test(record.featureCode)) {
      rejectedMappings.push({ geonameId: record.geonameId, reason: "Record is not a populated-place feature suitable for the Jaipur village candidate review." });
      continue;
    }
    const normalize = (value: string) => value.normalize("NFKC").trim().toLocaleLowerCase("en-IN").replace(/[\s.,'’()-]+/g, "");
    const acceptedNames = new Set([record.name, record.asciiName, ...record.alternateNames].map(normalize));
    const nameEvidenceMatch = acceptedNames.has(normalize(mapping.lgdVillageName));
    resolvedCandidates.push({
      villageCode: mapping.villageCode,
      subdistrictCode: mapping.subdistrictCode,
      geonameId: record.geonameId,
      lgdVillageName: mapping.lgdVillageName,
      geoNamesName: record.name,
      geoNamesAsciiName: record.asciiName,
      alternateNames: record.alternateNames,
      nameEvidenceMatch,
      latitude: record.latitude,
      longitude: record.longitude,
      geoNamesElevationMeters: record.elevationMeters,
      geoNamesDemMeters: record.demMeters,
      geoNamesTimezone: record.timezone || null,
      featureCode: record.featureCode,
      countryCode: "IN",
      reviewReference: mapping.reviewReference!,
      reviewerId: mapping.reviewerId!,
      reviewedAt: mapping.reviewedAt!,
      lifecycle: "candidate_needs_independent_review",
      calculationReady: false,
    });
  }
  return {
    reviewedMappings: crosswalk.reviewedRows.length,
    resolvedCandidates,
    unresolvedMappings: crosswalk.unresolvedRows.length,
    rejectedMappings,
  };
}

export async function resolveJaipurGeoNamesCandidatesFromAsyncLines(
  crosswalk: JaipurGeoNamesCrosswalkResult,
  geoNamesSource: AsyncIterable<string>,
): Promise<JaipurGeoNamesResolution> {
  const resolvedCandidates: JaipurGeoNamesCandidate[] = [];
  const rejectedMappings: { geonameId: string; reason: string }[] = [];
  const ids = crosswalk.reviewedRows.map((row) => row.geonameId!);
  const records = await resolveGeoNamesRecordsFromAsyncLines(geoNamesSource, ids);
  for (const mapping of crosswalk.reviewedRows) {
    const record: GeoNamesRecord | undefined = records.get(mapping.geonameId!);
    if (!record) {
      rejectedMappings.push({ geonameId: mapping.geonameId!, reason: "GeoNames ID was not found in the supplied dataset." });
      continue;
    }
    if (record.countryCode !== "IN") {
      rejectedMappings.push({ geonameId: record.geonameId, reason: "Record country is not India (IN)." });
      continue;
    }
    if (record.featureClass !== "P" || !/^PPL[A-Z0-9]*$/.test(record.featureCode)) {
      rejectedMappings.push({ geonameId: record.geonameId, reason: "Record is not a populated-place feature suitable for the Jaipur village candidate review." });
      continue;
    }
    const normalize = (value: string) => value.normalize("NFKC").trim().toLocaleLowerCase("en-IN").replace(/[\s.,'’()-]+/g, "");
    const acceptedNames = new Set([record.name, record.asciiName, ...record.alternateNames].map(normalize));
    const nameEvidenceMatch = acceptedNames.has(normalize(mapping.lgdVillageName));
    resolvedCandidates.push({
      villageCode: mapping.villageCode,
      subdistrictCode: mapping.subdistrictCode,
      geonameId: record.geonameId,
      lgdVillageName: mapping.lgdVillageName,
      geoNamesName: record.name,
      geoNamesAsciiName: record.asciiName,
      alternateNames: record.alternateNames,
      nameEvidenceMatch,
      latitude: record.latitude,
      longitude: record.longitude,
      geoNamesElevationMeters: record.elevationMeters,
      geoNamesDemMeters: record.demMeters,
      geoNamesTimezone: record.timezone || null,
      featureCode: record.featureCode,
      countryCode: "IN",
      reviewReference: mapping.reviewReference!,
      reviewerId: mapping.reviewerId!,
      reviewedAt: mapping.reviewedAt!,
      lifecycle: "candidate_needs_independent_review",
      calculationReady: false,
    });
  }
  return {
    reviewedMappings: crosswalk.reviewedRows.length,
    resolvedCandidates,
    unresolvedMappings: crosswalk.unresolvedRows.length,
    rejectedMappings,
  };
}
