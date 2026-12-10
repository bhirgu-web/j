import { ResolvedBirthLocation, ResolvedBirthLocationInput, validateResolvedBirthLocation } from "./location";
import { ResolvedBirthTime, resolveBirthTimeToUtc } from "./birth-time";

export interface ValidatedBirthDetails {
  localDate: string;
  localTime: string;
  timeZone: string;
  utcInstant: string;
  utcOffsetSeconds: number;
  runtimeVersions: ResolvedBirthTime["runtimeVersions"];
  place: ResolvedBirthLocation;
}

/**
 * Validates birth time only after a complete, disambiguated place has been
 * selected. locationVerificationStatus MUST be loaded by the API from the
 * persisted birth_place_references row; never trust a client-supplied status.
 */
export function validateBirthDetails(input: {
  localDate?: unknown;
  localTime?: unknown;
  resolvedLocation?: ResolvedBirthLocationInput;
  locationVerificationStatus?: unknown;
}): ValidatedBirthDetails {
  if (typeof input.localDate !== "string" || typeof input.localTime !== "string") {
    throw new TypeError("Birth date and local time are required.");
  }
  if (input.locationVerificationStatus !== "verified") {
    throw new TypeError("The selected birth location must be verified before Kundli calculation.");
  }
  if (!input.resolvedLocation || typeof input.resolvedLocation !== "object") {
    throw new TypeError("Select a complete birth location with its full administrative hierarchy.");
  }

  const place = validateResolvedBirthLocation(input.resolvedLocation);
  const time: ResolvedBirthTime = resolveBirthTimeToUtc(input.localDate, input.localTime, place.timeZone);
  return {
    localDate: time.localDate,
    localTime: time.localTime,
    timeZone: time.timeZone,
    utcInstant: time.utcInstant,
    utcOffsetSeconds: time.utcOffsetSeconds,
    runtimeVersions: time.runtimeVersions,
    place
  };
}
