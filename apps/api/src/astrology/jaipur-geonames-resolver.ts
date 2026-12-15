import type { JaipurGeoNamesCrosswalkResult } from "./jaipur-geonames-crosswalk";
import { resolveGeoNamesRecord, type GeoNamesRecord } from "./geonames-record";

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
  rejectedMappings: number;
}

/**
 * Resolve only explicit, human-reviewed GeoNames IDs.
 * A resolved source record remains a candidate and is never calculation-ready.
 */
export function resolveJaipurGeoNamesCandidates(
  crosswalk: JaipurGeoNamesCrosswalkResult,
  geoNamesContents: string,
): JaipurGeoNamesResolution {
  const resolvedCandidates: JaipurGeoNamesCandidate[] = [];
  let rejectedMappings = 0;
  for (const mapping of crosswalk.reviewedRows) {
    const record = resolveGeoNamesRecord(geoNamesContents, mapping.geonameId!);
    if (record.countryCode !== "IN") {
      rejectedMappings++;
      throw new Error("GeoNames ID " + record.geonameId + " is not an India record; Jaipur mappings must resolve to country IN.");
    }
    if (record.featureClass !== "P" || !/^PPL[A-Z0-9]*$/.test(record.featureCode)) {
      rejectedMappings++;
      throw new Error("GeoNames ID " + record.geonameId + " is not a populated-place feature suitable for the Jaipur village candidate review.");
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
