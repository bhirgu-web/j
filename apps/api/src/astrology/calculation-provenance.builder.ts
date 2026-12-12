import { ResolvedBirthTime } from "./birth-time";
import { ResolvedBirthLocation } from "./location";
import {
  CalculationProfile,
  CalculationProvenance,
  validateCalculationProvenance,
} from "./calculation-contract";

export interface BuildCalculationProvenanceInput {
  calculationId: string;
  calculationVersion: string;
  profile: CalculationProfile;
  birthTime: ResolvedBirthTime;
  location: ResolvedBirthLocation;
  provider: { name: string; version: string };
  conventions: CalculationProvenance["conventions"];
  warnings: readonly string[];
  limitations: readonly string[];
  generatedAtUtc: string;
}

/**
 * Joins the existing validated birth-time and resolved-place pipelines into the
 * common provenance envelope. It never resolves a place or invents an offset.
 */
export function buildCalculationProvenance(input: BuildCalculationProvenanceInput): CalculationProvenance {
  if (input.birthTime.timeZone !== input.location.timeZone) {
    throw new TypeError("Birth-time timezone must match the resolved birth-location timezone.");
  }
  const provenance: CalculationProvenance = {
    calculationId: input.calculationId,
    schemaVersion: "1.0.0",
    calculationVersion: input.calculationVersion,
    profile: input.profile,
    utcInstant: input.birthTime.utcInstant,
    localInput: {
      date: input.birthTime.localDate,
      time: input.birthTime.localTime,
      timeZone: input.birthTime.timeZone,
      utcOffsetSeconds: input.birthTime.utcOffsetSeconds,
    },
    location: {
      latitude: input.location.latitude,
      longitude: input.location.longitude,
      elevationMeters: input.location.elevationMeters,
      sourceProvider: input.location.sourceProvider,
      sourceReference: input.location.sourcePlaceId,
    },
    provider: input.provider,
    conventions: input.conventions,
    warnings: [...input.warnings],
    limitations: [...input.limitations],
    generatedAtUtc: input.generatedAtUtc,
  };
  return validateCalculationProvenance(provenance);
}
